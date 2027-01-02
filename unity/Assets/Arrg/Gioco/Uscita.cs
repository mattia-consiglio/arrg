using System;
using System.Runtime.InteropServices;
using System.Threading;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>
    /// L'uscita audio verso Windows o Android. Esiste solo finché c'è qualcosa da sentire: con tutto spento il sistema e le cuffie non vedono nessuna riproduzione, nemmeno di silenzio.
    /// Un filo di lavoro chiede i pezzi all'orchestra e li consegna; quando non serve, chiude l'uscita e dorme.
    /// </summary>
    public sealed class Uscita
    {
        /// <summary>Una parte di suono alla volta: 20 millesimi di secondo.</summary>
        const int Pezzo = 960;

        interface IAltoparlante { bool Apri(); /// <summary>Aspetta il suo turno e consegna. Falso se l'uscita non c'è più.</summary>
            bool Dai(short[] d); void Chiudi(); /// <summary>Quante volte l'uscita è rimasta senza niente da suonare: ognuna è un piccolo salto.</summary>
            int Vuoti { get; } }

        readonly Orchestra orchestra;
        readonly IAltoparlante cassa;
        readonly AutoResetEvent sveglia = new AutoResetEvent(false);
        readonly Thread filo;
        volatile bool voluta, aperta, finita;
        /// <summary>Le prove non aprono nessuna uscita: l'orchestra va avanti lo stesso, a vuoto.</summary>
        readonly bool vuoto;
        /// <summary>Solo per provare l'uscita: si apre, ma non si sente niente.</summary>
        readonly bool zitta;

        public bool Aperta => aperta;
        public int Vuoti => cassa?.Vuoti ?? 0;
        public volatile string guaio;

        public Uscita(Orchestra o)
        {
            orchestra = o;
            zitta = Opzioni.DiProva;
            vuoto = Opzioni.DiProva && !Opzioni.Ha("uscita");
#if UNITY_ANDROID && !UNITY_EDITOR
            cassa = new CassaAndroid();
#elif UNITY_STANDALONE_WIN || UNITY_EDITOR_WIN
            cassa = new CassaWindows();
#endif
            filo = new Thread(Lavora) { IsBackground = true, Name = "Suoni", Priority = System.Threading.ThreadPriority.AboveNormal };
            filo.Start();
        }

        public void Serve(bool x) { if (voluta == x) return; voluta = x; sveglia.Set(); }
        public void Finisci() { finita = true; voluta = false; sveglia.Set(); filo.Join(500); }

        void Lavora()
        {
            var misto = new float[Pezzo * 2];
            var pronto = new short[Pezzo * 2];
            var orologio = System.Diagnostics.Stopwatch.StartNew();
            double riprova = 0, turno = 0;
            float forza = 0;
            while (!finita)
            {
                try
                {
                    if (!voluta && forza <= 0)
                    {
                        if (aperta) { cassa.Chiudi(); aperta = false; }
                        sveglia.WaitOne();
                        riprova = 0;
                        continue;
                    }
                    if (!aperta && !vuoto && cassa != null && orologio.Elapsed.TotalSeconds >= riprova)
                    {
                        aperta = cassa.Apri();
                        riprova = orologio.Elapsed.TotalSeconds + 2;
                    }
                    orchestra.Avanti(misto);
                    // Si entra e si esce in un pezzo solo, senza lo schiocco di un suono troncato.
                    var poi = voluta ? 1f : 0f;
                    for (var i = 0; i < misto.Length; i++) pronto[i] = zitta ? (short)0 : (short)(Math.Max(-1, Math.Min(1, misto[i] * (forza + (poi - forza) * i / misto.Length))) * 32767);
                    forza = poi;
                    if (aperta) { if (!cassa.Dai(pronto)) { cassa.Chiudi(); aperta = false; riprova = orologio.Elapsed.TotalSeconds + .3; } }
                    else
                    {
                        // Senza uscita (nessuna cuffia, nessuna cassa) il tempo passa lo stesso.
                        var adesso = orologio.Elapsed.TotalSeconds;
                        turno = Math.Max(turno, adesso - .1) + Pezzo / (double)Orchestra.Ritmo;
                        if (turno > adesso) Thread.Sleep((int)((turno - adesso) * 1000));
                    }
                }
                catch (Exception e)
                {
                    guaio = e.Message;
                    aperta = false;
                    riprova = double.MaxValue;
                    Thread.Sleep(20);
                }
            }
            if (aperta) { cassa.Chiudi(); aperta = false; }
        }

#if UNITY_STANDALONE_WIN || UNITY_EDITOR_WIN
        sealed class CassaWindows : IAltoparlante
        {
            [StructLayout(LayoutKind.Sequential)] struct Formato { public short tipo, canali; public int ritmo, alSecondo; public short blocco, bit, altro; }
            [StructLayout(LayoutKind.Sequential)] struct Testa { public IntPtr dati; public int lunga, registrati; public IntPtr utente; public int stato, giri; public IntPtr poi, riservato; }
            [DllImport("winmm.dll")] static extern int waveOutOpen(out IntPtr cassa, IntPtr quale, ref Formato f, IntPtr avviso, IntPtr utente, int modo);
            [DllImport("winmm.dll")] static extern int waveOutPrepareHeader(IntPtr cassa, IntPtr testa, int lunga);
            [DllImport("winmm.dll")] static extern int waveOutUnprepareHeader(IntPtr cassa, IntPtr testa, int lunga);
            [DllImport("winmm.dll")] static extern int waveOutWrite(IntPtr cassa, IntPtr testa, int lunga);
            [DllImport("winmm.dll")] static extern int waveOutReset(IntPtr cassa);
            [DllImport("winmm.dll")] static extern int waveOutClose(IntPtr cassa);

            const int Scorta = 4, Fatto = 1, ConEvento = 0x50000;
            static readonly int Lunga = Marshal.SizeOf<Testa>();
            static readonly int Stato = (int)Marshal.OffsetOf<Testa>("stato");
            readonly IntPtr[] teste = new IntPtr[Scorta];
            readonly AutoResetEvent consegnato = new AutoResetEvent(false);
            IntPtr cassa;
            int prossima, dati;
            public int Vuoti { get; private set; }

            public bool Apri()
            {
                var f = new Formato { tipo = 1, canali = 2, ritmo = Orchestra.Ritmo, alSecondo = Orchestra.Ritmo * 4, blocco = 4, bit = 16 };
                if (waveOutOpen(out cassa, new IntPtr(-1), ref f, consegnato.SafeWaitHandle.DangerousGetHandle(), IntPtr.Zero, ConEvento) != 0) { cassa = IntPtr.Zero; return false; }
                for (var i = 0; i < Scorta; i++)
                {
                    var t = Marshal.AllocHGlobal(Lunga + Pezzo * 4);
                    Marshal.StructureToPtr(new Testa { dati = t + Lunga, lunga = Pezzo * 4 }, t, false);
                    waveOutPrepareHeader(cassa, t, Lunga);
                    Marshal.WriteInt32(t, Stato, Marshal.ReadInt32(t, Stato) | Fatto);
                    teste[i] = t;
                }
                prossima = dati = 0;
                return true;
            }

            public bool Dai(short[] d)
            {
                var t = teste[prossima];
                // Se dopo un secondo il pezzo non è uscito, le cuffie o le casse non ci sono più.
                for (var volte = 0; (Marshal.ReadInt32(t, Stato) & Fatto) == 0; volte++) { if (volte > 20) return false; consegnato.WaitOne(50); }
                if (++dati > Scorta) { var tutte = true; foreach (var x in teste) tutte &= (Marshal.ReadInt32(x, Stato) & Fatto) != 0; if (tutte) Vuoti++; }
                Marshal.Copy(d, 0, t + Lunga, d.Length);
                prossima = (prossima + 1) % Scorta;
                return waveOutWrite(cassa, t, Lunga) == 0;
            }

            public void Chiudi()
            {
                if (cassa == IntPtr.Zero) return;
                // Si lascia uscire ciò che è già stato consegnato, poi si chiude.
                for (var volte = 0; volte < 10; volte++) { var tutte = true; foreach (var t in teste) tutte &= (Marshal.ReadInt32(t, Stato) & Fatto) != 0; if (tutte) break; consegnato.WaitOne(20); }
                waveOutReset(cassa);
                foreach (var t in teste) { waveOutUnprepareHeader(cassa, t, Lunga); Marshal.FreeHGlobal(t); }
                waveOutClose(cassa);
                cassa = IntPtr.Zero;
            }
        }
#endif

#if UNITY_ANDROID && !UNITY_EDITOR
        sealed class CassaAndroid : IAltoparlante
        {
            const string Libreria = "aaudio";
            [DllImport(Libreria)] static extern int AAudio_createStreamBuilder(out IntPtr b);
            [DllImport(Libreria)] static extern void AAudioStreamBuilder_setSampleRate(IntPtr b, int x);
            [DllImport(Libreria)] static extern void AAudioStreamBuilder_setChannelCount(IntPtr b, int x);
            [DllImport(Libreria)] static extern void AAudioStreamBuilder_setFormat(IntPtr b, int x);
            [DllImport(Libreria)] static extern void AAudioStreamBuilder_setBufferCapacityInFrames(IntPtr b, int x);
            [DllImport(Libreria)] static extern void AAudioStreamBuilder_setUsage(IntPtr b, int x);
            [DllImport(Libreria)] static extern int AAudioStreamBuilder_openStream(IntPtr b, out IntPtr s);
            [DllImport(Libreria)] static extern int AAudioStreamBuilder_delete(IntPtr b);
            [DllImport(Libreria)] static extern int AAudioStream_setBufferSizeInFrames(IntPtr s, int x);
            [DllImport(Libreria)] static extern int AAudioStream_requestStart(IntPtr s);
            [DllImport(Libreria)] static extern int AAudioStream_requestStop(IntPtr s);
            [DllImport(Libreria)] static extern int AAudioStream_getXRunCount(IntPtr s);
            [DllImport(Libreria)] static extern int AAudioStream_close(IntPtr s);
            [DllImport(Libreria)] static extern int AAudioStream_write(IntPtr s, [In] short[] d, int quanti, long attesa);
            const int Interi16 = 1, Gioco = 14;
            IntPtr flusso;
            public int Vuoti { get; private set; }

            public bool Apri()
            {
                if (AAudio_createStreamBuilder(out var b) != 0) return false;
                AAudioStreamBuilder_setSampleRate(b, Orchestra.Ritmo);
                AAudioStreamBuilder_setChannelCount(b, 2);
                AAudioStreamBuilder_setFormat(b, Interi16);
                AAudioStreamBuilder_setBufferCapacityInFrames(b, Pezzo * 4);
                // Da Android 9 in su.
                try { AAudioStreamBuilder_setUsage(b, Gioco); } catch (EntryPointNotFoundException) { }
                var riuscito = AAudioStreamBuilder_openStream(b, out flusso) == 0;
                AAudioStreamBuilder_delete(b);
                if (!riuscito) { flusso = IntPtr.Zero; return false; }
                AAudioStream_setBufferSizeInFrames(flusso, Pezzo * 4);
                if (AAudioStream_requestStart(flusso) == 0) return true;
                Chiudi();
                return false;
            }

            readonly short[] resto = new short[Pezzo * 2];
            public bool Dai(short[] d)
            {
                // Di solito entra tutto insieme; se no si riprova con ciò che manca. Un numero negativo: cuffie staccate o collegate, l'uscita va riaperta.
                var dati = d;
                var mancano = Pezzo;
                for (var volte = 0; volte < 5; volte++)
                {
                    var n = AAudioStream_write(flusso, dati, mancano, 200_000_000);
                    if (n < 0) return false;
                    if (n >= mancano) { Vuoti = AAudioStream_getXRunCount(flusso); return true; }
                    Array.Copy(dati, n * 2, resto, 0, (mancano - n) * 2);
                    dati = resto;
                    mancano -= n;
                }
                return false;
            }

            public void Chiudi()
            {
                if (flusso == IntPtr.Zero) return;
                AAudioStream_requestStop(flusso);
                AAudioStream_close(flusso);
                flusso = IntPtr.Zero;
            }
        }
#endif
    }
}
