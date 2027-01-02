using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.UIElements;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>Tutto ciò che sta sopra al mare: stato della nave, comandi, schede e messaggi. Vale in verticale e in orizzontale.</summary>
    public sealed partial class Schermo : MonoBehaviour
    {
        /// <summary>Ogni quanti secondi si aggiorna ciò che è scritto.</summary>
        const float Ogni = .12f;
        enum Pannello { Niente, Nave, Porto, Flotta, Impostazioni, Porti, Missioni, Munizioni, Debug, Risultati, Ricerca }
        enum Sezione { Porto, Navi, Negozio, Magazzino, Cantiere }
        enum Reparto { Mercantili, Risorse, Guerra, Porti, Mari }

        public Partita partita;
        Sessione s;
        UIDocument documento;
        VisualElement radice, sotto;
        Cartelli cartelli;
        float resta;
        bool aiuto;
        Pannello aperto;
        Sezione sezione;
        Reparto reparto;
        int? luogo;
        Good? merce;
        /// <summary>La tendina aperta, se ce n'è una, e gli elenchi mostrati per intero.</summary>
        string tendina;
        readonly HashSet<string> interi = new HashSet<string>();

        Arrg.Regole.Game gioco => s.gioco;
        World mondo => s.mondo;
        Ship Nave => s.Nave;
        bool Affondata => gioco.Player == null;
        /// <summary>Il porto in cui si è ormeggiati, anche nemico.</summary>
        Port Qui => gioco.Player?.docked == true ? mondo.PortBy(gioco.Player.dockPort) : null;

        void Start()
        {
            s = partita.sessione;
            documento = gameObject.AddComponent<UIDocument>();
            documento.panelSettings = Catalogo.Unico.pannelli;
            if (Opzioni.Testo("schermo") == "finestra") partita.scelte.finestra = true;
            Finestra.Metti(partita.scelte);
            radice = documento.rootVisualElement;
            radice.pickingMode = PickingMode.Ignore;
            radice.style.flexGrow = 1;
            // Sotto la schermata di caricamento non si tocca niente.
            radice.RegisterCallback<PointerDownEvent>(e => { if (Carica.Copre) e.StopImmediatePropagation(); }, TrickleDown.TrickleDown);
            radice.RegisterCallback<PointerUpEvent>(e => { if (Carica.Copre) e.StopImmediatePropagation(); }, TrickleDown.TrickleDown);
            var strato = new VisualElement { pickingMode = PickingMode.Ignore };
            strato.AddToClassList("strato");
            sotto = new VisualElement { pickingMode = PickingMode.Ignore };
            sotto.AddToClassList("strato");
            radice.Add(cornice);
            radice.Add(strato);
            indietro.AddToClassList("strato");
            radice.Add(indietro);
            PreparaMenu();
            radice.Add(sotto);
            PreparaBruma();
            sipario.AddToClassList("strato");
            sipario.style.backgroundColor = new Color(.02f, .05f, .08f);
            sipario.pickingMode = PickingMode.Ignore;
            radice.Add(sipario);
            cartelli = new Cartelli(partita, strato);
            dito = new Dito(this, radice);
            s.schedaAperta = () => aperto != Pannello.Niente;
            toccato = () => { resta = 0; partita.suoni.Tocco(); };
            partita.comandi.occupato = Occupato;
            premuto = Premuto;
            banco.scosso = Scosso;
            s.vista.volo.occupato = Occupato;
            s.vista.volo.verticale = Verticale;
            s.vista.volo.sullaLeva = SullaLeva;
            stratoCartelli = strato;
            partita.primaDelTocco = PrimaDelTocco;
            // Chi comincia trova la storia, e la guida gli insegna un gesto alla volta.
            aiuto = PlayerPrefs.GetInt("aiuto", 0) == 0 && !Opzioni.Ha("foto") && Trama.Scena("salpa", 0) == null;
            if (partita.giro != null || Banco.isola != null) aiuto = false; else Raccogli();
            var apri = Opzioni.Testo("scheda");
            if (apri != null) Prova(apri);
        }

        /// <summary>Apre una scheda per le foto di prova.</summary>
        public void Prova(string nome)
        {
            Chiudi();
            s.Riponi();
            var p = nome.Split('.');
            if (Enum.TryParse<Pannello>(p[0], true, out var quale)) aperto = quale;
            if (p.Length > 1 && Enum.TryParse<Sezione>(p[1], true, out var se) && aperto == Pannello.Porto) sezione = se;
            if (p.Length > 1 && Enum.TryParse<Reparto>(p[1], true, out var re) && aperto == Pannello.Flotta) reparto = re;
            if (p.Length > 1 && aperto == Pannello.Ricerca) { if (Enum.TryParse<Ramo>(p[1], true, out var ra)) (ramo, studiata) = (ra, null); else if (Research.Of(p[1]) != null) MostraRicerca(p[1]); }
            if (aperto == Pannello.Porto) luogo = gioco.NearestPort().id;
            if (p[0] == "rotta" && mondo.routes.Count > 0) { ApriRotta(mondo.routes[0].id); if (p.Length > 1) s.Prendi(s.Fonti(Good.Wood).Count > 0 ? Good.Wood : Itinerary.LoadsAt(gioco.Port)[0]); }
            if (p[0] == "affare" && mondo.routes.Count > 0)
            {
                ApriRotta(mondo.routes[0].id);
                var trovato = mondo.ports.Where(x => gioco.Smuggles(x.id)).SelectMany(x => Smuggling.OffersOf(x).Select(g => (g, x))).FirstOrDefault(x => gioco.OwnPorts.Any(m => m.Buys(x.g)));
                if (trovato.x != null) s.Porta(trovato.g, trovato.x.id, gioco.OwnPorts.First(m => m.Buys(trovato.g)).id);
            }
            if (p[0] == "aiuto") aiuto = true;
            if (p[0] == "nuovo") (s.livelloNuovo, s.livelloResta) = (p.Length > 1 ? int.Parse(p[1]) : 4, 8);
            if (p[0] == "vittoria") s.vittoria = (1, p.Length > 1, new Tally { seconds = 5400, sunk = 34, beasts = 2, conquered = 9, lost = 3 });
            if (p[0] == "manca") s.manca = new Bill { cost = 1e7, materials = { (Good.Plank, 12, 3), (Good.Ingot, 8, 0), (Good.Rum, 2, 0), (Good.Cannon, 4, 1) } };
            if (p[0] == "via") s.lontano = (new Absence { seconds = 187500, worked = 187500, sold = 12480, lost = 2, rebuilt = 1, spent = 900, reached = gioco.NearestPort().id }, 640);
            if (p[0] == "pausa") pausa = true;
            spese = p[0] == "spese";
            if (p[0] == "festa") s.ProvaFesta(Missions.All[p.Length > 1 ? int.Parse(p[1]) : 0].id);
            if (p[0] == "impostazioni") avanzate = p.Length > 1;
            if (p[0] == "debug") { partita.scelte.debug = Banco.inProva = true; sezioneDebug = p.Length > 1 ? p[1] : null; }
            if (p[0] == "lunga")
            {
                gioco.missions.log.met.Add("affonda");
                s.Accetta("cinque-1");
                // "si" chiede la guida, "attacca" parte all'attacco, "dopo" lo interrompe senza chiederla di nuovo.
                var passo = p.Length > 1 ? p[1] : "";
                if (passo == "dopo") gioco.Disengage();
                else if (passo != "") s.MostraMissione("cinque-1");
                else s.mostrata = "cinque-1";
                if (passo == "attacca") s.Attacca();
            }
            if (p[0] == "modelli") { ApriModelli(); if (p.Length > 1) { if (p.Length > 2) partita.mostra.Scegli(Catalogo.Unico.Cerca(p[1] + "/" + p[2])); else partita.mostra.Gruppo(p[1]); } elenco = p.Length > 3 && p[3] == "elenco"; if (p.Length > 3 && int.TryParse(p[3].TrimEnd('i'), out var fino)) { if (partita.mostra.fisso != fino) partita.mostra.Dettaglio(fino); if (p[3].EndsWith("i")) partita.mostra.Ingrandisci(); } if (p.Length > 4) partita.cielo.finta = int.Parse(p[4]); if (p.Length > 6) (s.vista.volo.giro, s.vista.volo.alza) = (int.Parse(p[5]), -int.Parse(p[6])); }
            if (p[0] == "foto") { ApriFoto(true); if (p.Length > 1) s.vista.volo.Ascolta(); }
            if (p[0] == "lezione") s.dialogo = new Dialogo(Lezione);
            if (p[0] == "premio") gioco.missions.log.met.Add(Missions.All[0].id);
            if (p[0] == "cerca") s.Cerca(new Ricerca { cosa = p.Length > 1 ? Ricerca.Cosa.Navi : Ricerca.Cosa.Merci });
        }

        bool Occupato(Vector2 p)
        {
            var pannello = radice?.panel;
            if (pannello == null) return false;
            return pannello.Pick(RuntimePanelUtils.ScreenToPanel(pannello, new Vector2(p.x, Screen.height - p.y))) != null;
        }

        void LateUpdate()
        {
            if (s == null) return;
            SeguiFinestra();
            SeguiPausa();
            TastiIsola();
            // Un punto dell'interfaccia vale quanto un punto dei telefoni; sul computer cresce con la finestra.
            var scala = Application.isMobilePlatform ? Mathf.Max(1, Screen.dpi / 160) : Mathf.Max(.8f, Screen.height / 1080f * 1.15f);
            var corto = Mathf.Min(Screen.width, Screen.height) / scala;
            if (corto < 360) scala *= corto / 360;
            // Nelle prove sul computer: quanti punti ha il lato corto, come su un telefono.
            if (Opzioni.Ha("punti")) scala = Mathf.Min(Screen.width, Screen.height) / (float)Opzioni.Numero("punti", 437);
            var tavola = documento.panelSettings;
            if (Mathf.Abs(tavola.scale - scala) > .001f) tavola.scale = scala;
            var libero = Screen.safeArea;
            // Nelle prove sul computer: quanti punti occupano, in alto o a sinistra, la barra di sistema e la fotocamera.
            if (Opzioni.Ha("barra")) { var b = Opzioni.Numero("barra", 40) * scala; libero = Screen.height > Screen.width ? new Rect(0, 0, Screen.width, Screen.height - b) : new Rect(b, 0, Screen.width - b, Screen.height); }
            bordi = new Vector4(libero.x, Screen.width - libero.xMax, Screen.height - libero.yMax, libero.yMin) / scala;
            foreach (var strato in new[] { sotto, indietro })
            {
                strato.style.left = libero.x / scala;
                strato.style.right = (Screen.width - libero.xMax) / scala;
                strato.style.top = (Screen.height - libero.yMax) / scala;
                strato.style.bottom = libero.yMin / scala;
            }
            radice.EnableInClassList("verticale", Screen.height > Screen.width);
            Basso = Screen.height / scala < 480;
            radice.EnableInClassList("basso", Basso);
            stratoCartelli.style.display = s.vista.libera || partita.giro != null || Banco.isola != null || gioco.ambush != null && gioco.ambush.part != Ambush.Part.Battle && gioco.ambush.part != Ambush.Part.Last ? DisplayStyle.None : DisplayStyle.Flex;
            cartelli.segnalatore = indietro.Q(className: "arco")?.worldBound ?? default;
            if (!s.vista.libera) cartelli.Disponi(1 / scala);
            Indica(Time.unscaledDeltaTime);
            FaiVolare(Time.unscaledDeltaTime);
            Ui.Anima();
            Racconta(Time.unscaledDeltaTime);
            MuoviBruma(scala);
            MuoviMenu(scala);
            var scuro = (float)(gioco.ambush?.Shade ?? 0);
            sipario.style.opacity = scuro;
            sipario.style.display = scuro > .002f ? DisplayStyle.Flex : DisplayStyle.None;
            if (gioco.ambush != null && aperto != Pannello.Niente) Chiudi();
            cornice.Aggiorna(gioco, s.vista.libera || partita.giro != null || Banco.isola != null || Carica.Copre || gioco.ambush != null, Time.unscaledDeltaTime);
            resta -= Time.unscaledDeltaTime;
            if (resta > 0) return;
            resta = Ogni;
            Riquadri(scala);
            chiesta = null;
            dietro = null;
            Ui.Applica(sotto, Tutto());
            Ui.Applica(indietro, dietro ?? new Nodo[0]);
            CercaMenu();
            ScriviBruma();
        }

        /// <summary>Dove ci sono riquadri e pulsanti: lì sotto una scritta del mare non si leggerebbe, e un segno non si vedrebbe.</summary>
        void Riquadri(float scala)
        {
            cartelli.occupati.Clear();
            s.vista.occupati.Clear();
            s.vista.pixelPerPunto = scala;
            float larga = Screen.width / scala, alta = Screen.height / scala;
            void Cerca(VisualElement dentro)
            {
                foreach (var e in dentro.Children())
                {
                    if (e.resolvedStyle.display == DisplayStyle.None || e.ClassListContains("messaggi")) continue;
                    var r = e.worldBound;
                    if (!(r.width > 0) || !(r.height > 0)) continue;
                    if (r.width > larga * .9f && r.height > alta * .9f || e.resolvedStyle.backgroundColor.a < .15f && !e.ClassListContains("arco") && !e.ClassListContains("pergamena")) { Cerca(e); continue; }
                    cartelli.occupati.Add(r);
                    if (!e.ClassListContains("scheda")) s.vista.occupati.Add(new Rect(r.x * scala, r.y * scala, r.width * scala, r.height * scala));
                }
            }
            Cerca(sotto);
            Cerca(indietro);
            // Quando si guarda una rotta, la mappa deve sapere quanto ne copre la scheda.
            var foglio = s.vista.mappa && s.InMostra != null ? sotto.Q(className: "fianco")?.worldBound ?? default : default;
            var prima = s.vista.coperto;
            s.vista.sopra = foglio.width > larga * .8f ? (indietro.Q(className: "stato")?.worldBound.yMax ?? 0) * scala : 0;
            s.vista.coperto = !(foglio.width > 0) || !(foglio.height > 0) ? default : foglio.width > larga * .8f ? new Vector2(0, (alta - foglio.yMin + 30) * scala - s.vista.sopra) : new Vector2((larga - foglio.xMin) * scala, 0);
            // La scheda trova la sua altezza dopo qualche fotogramma, e cambia con la rotta: allora si inquadra di nuovo.
            if (Mathf.Abs(prima.x - s.vista.coperto.x) + Mathf.Abs(prima.y - s.vista.coperto.y) > 20 && s.vista.coperto != default) s.Inquadra(true);
            if (Basso && Scontro) s.vista.occupati.Add(new Rect(344 * scala, 0, (larga - 344 - 62) * scala, 46 * scala));
            // "Cerca" compare solo quando la mappa è già aperta: il suo posto si tiene da prima.
            if (s.vista.mappa) return;
            var fondo = sotto.Q(className: "fondo")?.worldBound ?? default;
            var su = fondo.height > 0 ? fondo.yMin : sotto.worldBound.yMax - 8;
            s.vista.occupati.Add(new Rect((larga / 2 - 62) * scala, (su - 56) * scala, 124 * scala, 56 * scala));
        }

        void Chiudi() { aperto = Pannello.Niente; tendina = null; sceltaNave = null; scambio = null; bozza = null; inMagazzino = false; }
        void Apri(Pannello p) { var era = aperto; Chiudi(); if (era != p) aperto = p; }
        void ApriPorto(int id, Sezione parte = Sezione.Porto) { Chiudi(); (aperto, luogo, sezione) = (Pannello.Porto, id, parte); }
        void ApriMerce(Good g) { Chiudi(); (aperto, reparto, merce) = (Pannello.Flotta, Reparto.Risorse, g); }
        void ApriRotta(int id) { Chiudi(); s.Modifica(id); }

        VisualElement stratoCartelli;
        /// <summary>Lo stato della nave e il cielo: stanno dietro la nebbia dei menu e dietro ogni scheda.</summary>
        readonly VisualElement indietro = new VisualElement { pickingMode = PickingMode.Ignore };
        /// <summary>Su questo dispositivo l'incontro al largo è già cominciato una volta, prima di aprire il gioco adesso o in un'altra partita.</summary>
        bool giaVista = PlayerPrefs.GetInt("incontro", 0) > 0;
        readonly Bordi cornice = new Bordi();
        /// <summary>Scurisce tutto lo schermo quando la scena cambia posto.</summary>
        readonly VisualElement sipario = new VisualElement();

        /// <summary>Ciò che va nello strato di dietro, scritto insieme al resto.</summary>
        Nodo[] dietro;
        Nodo[] Tutto()
        {
            if (partita.giro != null) return PannelloGiro();
            if (s.vista.libera) return PannelloFoto();
            if (Banco.isola != null) return pausa ? PannelloIsola().Append(MenuPausa()).ToArray() : PannelloIsola();
            // Durante una scena si guarda soltanto: restano le battute e, per chi l'ha già vista, il modo di saltarla.
            if (gioco.ambush != null)
            {
                var salta = gioco.ambush.CanSkip && giaVista ? D("salta", Bottone(null, "Salta", () => { s.dialogo = null; gioco.SkipAmbush(); })) : null;
                // Le battute coprono tutto lo schermo e prendono ogni tocco: "Salta" deve stare sopra di loro.
                if (s.dialogo != null) Conversazione(salta?.Stile(e => e.top = 8 + bordi.z / brumaK));
                return new[] { s.dialogo == null ? salta : null, pausa ? MenuPausa() : null };
            }
            var io = gioco.Player;
            var mio = gioco.Port;
            if (aperto == Pannello.Porto && (luogo == null || mondo.PortBy(luogo)?.owner != Owner.Player && gioco.Den?.id != luogo) || (aperto == Pannello.Nave || aperto == Pannello.Munizioni) && io == null) Chiudi();
            var libero = aperto == Pannello.Niente && s.InModifica == null;
            var scelta = mondo.ShipBy(partita.scelta);
            var festa = s.Festa;
            dietro = new[]
            {
                Stato().Classe("via", aperto != Pannello.Niente && Basso).Classe("in-secondo-piano", aperto != Pannello.Niente),
                D("ora", Cielo_(), Banco.inProva ? T("Prova", "di-prova") : null).Chiave("ora").Classe("via", aperto != Pannello.Niente && Basso).Classe("in-secondo-piano", aperto != Pannello.Niente),
            };
            return new[]
            {
                libero && s.ricerca == null && io != null && !(Basso && Scontro) ? CartaMissione() : null,
                // Un menu grande copre la barra dei pulsanti: toglierla evita che ne spunti qualche pezzo.
                Attrezzi().Classe("via", aperto != Pannello.Niente),
                s.bottino.Count > 0 && aperto == Pannello.Niente ? D("bottino", s.bottino.Select(r => D("riga stretta", T($"+{(r.icona == "gold" ? Soldi(r.quanto) : $"{r.quanto:0}")} {r.nome}"), I(r.icona, 26), r.piena ? T("stiva piena", "piccolo male") : null).Chiave("b" + r.id)).ToArray()) : null,
                libero && !s.vista.mappa && io != null && gioco.Prize != null ? D("conquista", B("fuoco", s.Conquista, I("land", 40), Nome("Conquista", gioco.Prize.name)).Guida("conquista")) : null,
                InSospeso ? Suggerisci() : null,
                libero ? D("fondo", InBasso(scelta), s.ricerca == null && s.vista.mappa ? Bottone("search", "Cerca", () => s.Cerca(new Ricerca())).Classe("vetro").Guida("cerca") : null) : null,
                // In verticale "torna alla nave" sta sopra le palle di cannone, sotto il pollice; in mappa resta da solo allo stesso posto.
                InPiedi && libero && Lontana && s.dialogo == null ? D("torna", Quadro("menu_center", s.Centra, grande: 36)).Vivo(SopraLaScheda) : null,
                libero && !s.vista.mappa && io != null && s.dialogo == null ? D("scatto", gioco.study.Level("rifornimento") > 0 ? Rifornimento() : null, gioco.study.Level("invisibile") > 0 ? Invisibile() : null, gioco.Knows(AbilityId.Dash) ? Scatto(io) : null, TastoPalle(io)) : null,
                mondo.siege != null && libero ? Assedio() : libero ? DaRiportare() : null,
                // Durante un dialogo un avviso finirebbe dietro i ritratti. Con un menu aperto sta in fondo, davanti al foglio.
                festa == null && s.dialogo == null && aperto == Pannello.Niente ? D((libero && (mondo.siege != null || DaRiportare() != null) ? "messaggi sotto" : "messaggi") + (Scontro ? Basso ? " in-cima" : InPiedi && !s.vista.mappa ? " in-basso" : "" : ""), Messaggi()) : null,
                s.InModifica != null ? Editore() : s.ricerca != null ? Cerca() : null,
                aperto == Pannello.Nave ? SchedaNave() : null,
                aperto == Pannello.Porto ? SchedaPorto(mondo.PortBy(luogo)) : null,
                aperto == Pannello.Porti ? SchedaPorti() : null,
                aperto == Pannello.Impostazioni ? SchedaImpostazioni() : null,
                aperto == Pannello.Impostazioni && Mancano() is string dice ? D("tocchi", T(dice, "messaggio")) : null,
                aperto == Pannello.Debug ? SchedaDebug() : null,
                aperto == Pannello.Risultati && esito != null ? SchedaRisultati() : null,
                Banco.inProva && banco.rapidi && libero ? Rapidi() : null,
                aperto == Pannello.Flotta ? SchedaFlotta() : null,
                aperto == Pannello.Ricerca ? SchedaRicerca() : null,
                aperto == Pannello.Missioni ? SchedaMissioni() : null,
                aperto == Pannello.Munizioni ? SchedaMunizioni() : null,
                festa == null && s.dialogo == null && aperto != Pannello.Niente && s.messaggio != null && !s.messaggioMinore ? D("messaggi sul-menu", T(s.messaggio, "messaggio")) : null,
                // Un porto assalito si deve sapere anche con un menu aperto: sta dove il menu non copre niente da leggere.
                mondo.siege != null && aperto != Pannello.Niente ? Assedio().Chiave("assedio") : null,
                s.manca != null ? Manca() : spese ? Spese() : null,
                s.livelloNuovo != null && aperto == Pannello.Niente && !gioco.InBattle ? NuovoLivello(s.livelloNuovo.Value) : null,
                festa != null ? Festa(festa) : null,
                s.vittoria != null ? Vittoria() : null,
                s.lontano != null ? Lontano() : null,
                Conto(),
                s.dialogo != null ? Conversazione() : null,
                aiuto ? Aiuto() : null,
                pausa ? MenuPausa() : null,
            };
        }

        // --- In alto ---

        Nodo Stato()
        {
            var n = Nave;
            var st = Data.StatsFor(n);
            var vita = Math.Max(0, Math.Ceiling(gioco.Player?.hp ?? 0));
            var carico = Progress.CargoUsed(n.cargo);
            Nodo viaggio = null;
            if (s.Viaggia && !(InPiedi && aperto != Pannello.Niente)) viaggio = D("riga", Dato("clock", "Arrivo tra " + Orologio(gioco.Arrival)), Dato("sails", Fisso(gioco.Player.speed)));
            return D("stato", B("blocca foglio", () => Apri(Pannello.Nave),
                D("riga", T("Liv " + n.level, "livello"), D("cresce", Barra(vita / st.maxHp, $"{vita:0}/{st.maxHp:0}", "", "life"), Barra(n.xp / Progress.XpToNext(n.level), $"XP {Math.Floor(n.xp):0}/{Progress.XpToNext(n.level):0}", "esperienza"))),
                D("riga numeri", B("tocca-oro", () => spese = true, I("gold", 20), T(Soldi(n.gold))).Guida("conto oro"), Dato("attack", $"{Data.AttackOf(st):0}").Guida("conto attacco"), Dato("mood", $"{Math.Round(n.mood):0}%", n.mood < 50 ? "male" : "")),
                D("riga numeri", Tutti(Data.Supplies.Select(id => Dato(Ic(id), $"{Progress.UnitsOf(n.cargo, id):0}", n.cargo[id] <= 2 ? "male" : ""))), Dato("hold", $"{Carico(carico, st.hold)}/{Capienza(st.hold)}").Guida("conto stiva")),
                Stiva(n.cargo, st.hold), viaggio),
                aperto == Pannello.Niente ? D("riga presto", Presto()) : null);
        }

        /// <summary>Ciò che si può fare subito: riparare in mare e assegnare i punti.</summary>
        Nodo Presto()
        {
            var n = Nave;
            var costo = Progress.RepairCost(n, gioco.RepairPrice);
            var punti = Progress.FreePoints(n);
            return Tutti(
                !Affondata && gioco.Port == null && gioco.RepairsHere && costo > 0 ? B("", s.Ripara, I("repair"), Costa(costo)).Spento(n.gold < costo) : null,
                punti > 0 ? Bottone("star", $"+{punti}", () => Apri(Pannello.Nave), true).Guida("punti presto") : null);
        }

        /// <summary>
        /// Il cielo in un mezzo cerchio, senza riquadro né orario: la linea si riempie da sinistra a destra dall'alba al tramonto con il sole, e dal tramonto all'alba con la luna.
        /// </summary>
        Nodo Cielo_()
        {
            var mare = Seas.In(mondo, gioco.Player?.At ?? s.vista.centro);
            var o = Monsters.DayTimeAt(Seas.SkyTime(mondo.time, mare.Rule), mare.Rule == SeaRule.Night);
            double alba = Monsters.DawnHour, sera = Monsters.DuskHour;
            // Dove la notte non finisce mai la lancetta resta in cima.
            var quota = o.endless ? .5 : o.hour >= alba && o.hour < sera ? (o.hour - alba) / (sera - alba) : (o.hour - sera + 24) % 24 / (24 - sera + alba);
            var notte = o.endless || o.hour < alba || o.hour >= sera;
            return Disegno("arco", x => Arco(x, (float)quota, notte, o.endless ? 0 : (float)o.hour));
        }

        static readonly (float ora, Color alto, Color basso)[] Cieli =
        {
            (0, Tinta(0x0d1740), Tinta(0x263a7a)), (5, Tinta(0x0d1740), Tinta(0x263a7a)), (6.2f, Tinta(0x5a5fa8), Tinta(0xf2a66a)), (8, Tinta(0x2b87cc), Tinta(0x8fd0ee)),
            (18, Tinta(0x2b87cc), Tinta(0x8fd0ee)), (20.2f, Tinta(0x5b4a94), Tinta(0xf0915a)), (21.6f, Tinta(0x0d1740), Tinta(0x263a7a)), (24, Tinta(0x0d1740), Tinta(0x263a7a)),
        };
        static Color Tinta(int c, float quanta = 1) => new Color((c >> 16 & 255) / 255f, (c >> 8 & 255) / 255f, (c & 255) / 255f, quanta);

        const float RaggioCielo = 54, RaggioLinea = 60;
        const int Spicchi = 72;

        /// <summary>Un pezzo di anello con un colore per ogni punto. L'angolo parte da sinistra e va verso destra, in gradi.</summary>
        static void Anello(MeshGenerationContext x, Vector2 c, float misura, float da, float a, float[] raggi, Func<float, float, Color> tinta)
        {
            if (a - da < .05f) return;
            int n = Mathf.Max(1, Mathf.CeilToInt((a - da) / 180 * Spicchi)), k = raggi.Length;
            var m = x.Allocate((n + 1) * k, n * (k - 1) * 6);
            for (var i = 0; i <= n; i++)
            {
                var g = Mathf.Lerp(da, a, (float)i / n) * Mathf.Deg2Rad;
                float cos = Mathf.Cos(g), sin = Mathf.Sin(g);
                foreach (var r in raggi) m.SetNextVertex(new Vertex { position = new Vector3(c.x - cos * r * misura, c.y - sin * r * misura, Vertex.nearZ), tint = tinta(r, sin * r) });
            }
            for (var i = 0; i < n; i++) for (var j = 0; j < k - 1; j++)
            {
                int v = i * k + j, w = v + k;
                foreach (var q in new[] { v, v + 1, w + 1, v, w + 1, w }) m.SetNextIndex((ushort)q);
            }
        }

        static void Arco(MeshGenerationContext x, float quota, bool notte, float ora)
        {
            // Le misure sono pensate per un disegno largo 132: qui si adattano a quanto è largo davvero.
            var k = x.visualElement.contentRect.width / 132;
            var c = new Vector2(x.visualElement.contentRect.width / 2, x.visualElement.contentRect.height - 3 * k);
            var angolo = 3.4f + Mathf.Clamp01(quota) * (180 - 6.8f);
            // Cielo e linea svaniscono verso la base; sole, luna e lancetta restano pieni.
            float Svanisce(float alto) { var t = Mathf.Clamp01(alto / 36); return 1 - .95f * (1 - t * t * (3 - 2 * t)); }
            // La scheda grafica mescola le trasparenze in luce vera: lo stesso 5% lì si vede molto di più sul buio. Qui si torna a come il disegno è stato scelto, sul mare di quell'ora.
            var sotto = Mathf.Lerp(.08f, .5f, Mathf.Clamp01(Mathf.Min(ora - 5, 21.6f - ora) / 2));
            Color Con(Color t, float quanta)
            {
                var a = t.a * quanta;
                float chiaro = t.grayscale, luce = Mathf.GammaToLinearSpace(sotto), salto = Mathf.GammaToLinearSpace(chiaro) - luce;
                if (Mathf.Abs(chiaro - sotto) > .02f) a = (Mathf.GammaToLinearSpace(Mathf.Lerp(sotto, chiaro, a)) - luce) / salto;
                t.a = Mathf.Clamp01(a);
                return t;
            }

            var i = 0;
            while (i < Cieli.Length - 2 && Cieli[i + 1].ora <= ora) i++;
            var f = Mathf.InverseLerp(Cieli[i].ora, Cieli[i + 1].ora, ora);
            Color cima = Color.Lerp(Cieli[i].alto, Cieli[i + 1].alto, f), fondo = Color.Lerp(Cieli[i].basso, Cieli[i + 1].basso, f);
            var raggi = new float[10];
            for (var j = 0; j < raggi.Length; j++) raggi[j] = RaggioCielo * j / (raggi.Length - 1);
            Anello(x, c, k, 0, 180, raggi, (_, alto) => Con(Color.Lerp(fondo, cima, alto / RaggioCielo), .4f * Svanisce(alto)));

            // I due orli sfumano in un punto, così non si vedono i gradini.
            Color fatta = notte ? Tinta(0xcfdcff) : Tinta(0xffcc3f), resta = notte ? Tinta(0xcfdcff, .28f) : Tinta(0x0c141c, .45f);
            var linea = new[] { RaggioCielo - .45f, RaggioCielo + .45f, RaggioLinea - .45f, RaggioLinea + .45f };
            Anello(x, c, k, 0, angolo, linea, (r, alto) => Con(fatta, r > RaggioLinea || r < RaggioCielo ? 0 : Svanisce(alto)));
            Anello(x, c, k, angolo, 180, linea, (r, alto) => Con(resta, r > RaggioLinea || r < RaggioCielo ? 0 : Svanisce(alto)));

            var p = x.painter2D;
            p.lineCap = LineCap.Round;
            p.lineJoin = LineJoin.Round;
            var m = c - new Vector2(0, 24 * k);
            if (notte)
            {
                // Il bordo fuori è un cerchio, quello dentro un arco più stretto che torna alla prima punta.
                const float gira = -24.5f;
                p.BeginPath();
                p.Arc(m, 14 * k, 52 + gira, 308 + gira);
                p.Arc(m + 13.6f * k * new Vector2(Mathf.Cos(gira * Mathf.Deg2Rad), Mathf.Sin(gira * Mathf.Deg2Rad)), 12.1f * k, 245.7f + gira, 114.3f + gira, ArcDirection.CounterClockwise);
                p.ClosePath();
                p.strokeColor = Tinta(0x16224f); p.lineWidth = 1.6f * k; p.Stroke();
                p.fillColor = Tinta(0xeef3ff); p.Fill();
            }
            else
            {
                void Sole(Color tinta, float bordo)
                {
                    p.fillColor = p.strokeColor = tinta;
                    p.BeginPath(); p.Arc(m, (8.5f + bordo) * k, 0, 360); p.Fill();
                    p.lineWidth = (3 + bordo * 2) * k;
                    for (var q = 0; q < 8; q++)
                    {
                        var via = new Vector2(Mathf.Cos(q * Mathf.PI / 4), Mathf.Sin(q * Mathf.PI / 4));
                        p.BeginPath(); p.MoveTo(m + via * 13.5f * k); p.LineTo(m + via * 16.5f * k); p.Stroke();
                    }
                }
                Sole(Tinta(0xa8590a), .8f);
                Sole(Tinta(0xffd24a), 0);
            }

            // La lancetta, sempre puntata al centro.
            var verso = new Vector2(-Mathf.Cos(angolo * Mathf.Deg2Rad), -Mathf.Sin(angolo * Mathf.Deg2Rad));
            var lato = new Vector2(-verso.y, verso.x);
            void Lancetta(Color tinta, float bordo)
            {
                p.fillColor = p.strokeColor = tinta;
                p.lineWidth = (1.6f + bordo * 2) * k;
                p.BeginPath();
                p.MoveTo(c + verso * 47.8f * k + lato * 1.2f * k); p.LineTo(c + verso * 63.2f * k + lato * 1.2f * k); p.LineTo(c + verso * 63.2f * k - lato * 1.2f * k); p.LineTo(c + verso * 47.8f * k - lato * 1.2f * k);
                p.ClosePath(); p.Fill(); p.Stroke();
            }
            Lancetta(Tinta(0x3a1d0e), .65f);
            Lancetta(Tinta(0xfff6df), 0);
        }

        static Nodo Attrezzo(string icona, Action act, bool acceso = false, bool avviso = false) => Quadro(icona, act, acceso, avviso, false, InPiedi ? 47 : 36);
        Nodo Attrezzi()
        {
            var allarme = mondo.routes.Any(r => gioco.fleet.ShipOf(r) == null || r.fleeing || Inutile(r)) || gioco.OwnPorts.Any(p => Pieno(p) || Fermo(p) != null);
            return D("attrezzi blocca", // un dito tra due pulsanti non deve far salpare la nave
                Attrezzo("menu_map", () => { if (!s.vista.mappa) Chiudi(); s.ApriMappa(); }, s.vista.mappa).Guida("strumento map", !s.vista.mappa),
                Attrezzo("menu_ship", () => Apri(Pannello.Nave), aperto == Pannello.Nave, Progress.FreePoints(Nave) > 0).Guida("strumento ship", aperto != Pannello.Nave),
                Attrezzo("menu_route", () => Apri(Pannello.Flotta), aperto == Pannello.Flotta, allarme),
                Attrezzo("menu_port", () => { if (gioco.OwnPorts.Count > 1) { strade = gioco.Harbours(); Apri(Pannello.Porti); } else s.ACasa(); }, aperto == Pannello.Porti),
                Attrezzo(RicercaAperta ? "menu_research" : "menu_research_off", ApriRicerca, aperto == Pannello.Ricerca, RicercaAperta && Research.All.Any(DaStudiare)).Guida("strumento research", aperto != Pannello.Ricerca),
                Attrezzo("menu_settings", () => Apri(Pannello.Impostazioni), aperto == Pannello.Impostazioni),
                partita.scelte.debug || Banco.inProva ? Attrezzo("bench", () => Apri(Pannello.Debug), aperto == Pannello.Debug).Guida("strumento debug") : null,
                InPiedi ? null : Lontana ? Attrezzo("menu_center", s.Centra) : D("quadro posto")).Stile(e => // il posto resta: comparendo sposterebbe gli altri sotto le dita
            {
                // In verticale la barra arriva fino al bordo vero dello schermo, ma le icone restano sopra la striscia dei gesti.
                if (InPiedi) { e.bottom = -bordi.w; e.paddingBottom = bordi.w; e.height = 67 + bordi.w; }
                else { e.bottom = StyleKeyword.Null; e.paddingBottom = StyleKeyword.Null; e.height = StyleKeyword.Null; }
            });
        }

        static bool InPiedi => Screen.height > Screen.width;
        /// <summary>Un telefono di lato: poca altezza, e il menu prende quasi tutto.</summary>
        internal static bool Basso { get; private set; }

        /// <summary>Con il telefono di lato, mentre si combatte, la missione lascia il suo posto in cima ai messaggi: più in basso coprirebbero le navi.</summary>
        bool Scontro => gioco.Player is Ship io && (io.chasing || mondo.ships.Exists(n => n.owner == Owner.Enemy && n.targetId == io.id && M.Distance(n, io) < 120));

        /// <summary>La vista non è più sulla propria nave: serve il pulsante per tornarci.</summary>
        bool Lontana => !s.vista.segue || s.vista.guardata != null || s.vista.mappa;

        Nodo[] Messaggi() => new[]
        {
            s.messaggio != null && (s.livelloNuovo == null || gioco.InBattle) ? T(s.messaggio, "messaggio") : null,
            gioco.shelter > 0 && !Affondata ? T(gioco.Player != null && gioco.Player.path.Count == 0 && gioco.IsSafe(gioco.Player) ? $"<b>Qui sei al sicuro. Dopo la partenza nessun danno per {Mathf.Ceil((float)gioco.shelter):0} secondi</b>" : $"<b>Non subisci danni per {Mathf.Ceil((float)gioco.shelter):0} second{(gioco.shelter > 1 ? "i" : "o")}</b>", "messaggio riparo") : null,
            gioco.Spared > 0 && !Affondata ? T($"Nessun danno per {Math.Ceiling(gioco.Spared):0} s", "messaggio riparo") : null,
            Affondata ? T("La tua nave è affondata", "messaggio perso") : null,
        };

        // --- In basso: chi si è scelto, o il porto in cui si è ---

        Nodo InBasso(Ship scelta)
        {
            // Mentre si cerca c'è solo la ricerca: chi era scelto torna quando la si chiude.
            if (s.ricerca != null) return null;
            if (scelta != null && scelta.owner == Owner.Enemy) return Bersaglio(scelta);
            var rotta = scelta == null ? null : mondo.RouteOf(scelta.id);
            if (rotta != null) return CartaMercantile(rotta, scelta);
            if (scelta != null && scelta.IsWarship) return CartaGuerra(scelta);
            if (gioco.quarry != null) return Caccia();
            return Qui != null ? CartaPorto(Qui) : null;
        }

        /// <summary>Il pulsante per tornare alla nave non copre mai ciò che è aperto in basso: se serve sale, fino a stare sopra il foglio o la carta.</summary>
        void SopraLaScheda(VisualElement e)
        {
            var su = 0f;
            foreach (var nome in new[] { "fianco", "fondo" })
                sotto.Query<VisualElement>(null, nome).ForEach(q => { if (q.worldBound.height > 1) su = Mathf.Max(su, radice.worldBound.yMax - q.worldBound.yMin + 8); });
            var basso = su > 289 ? new StyleLength(su) : new StyleLength(StyleKeyword.Null);
            if (!float.IsNaN(su) && e.style.bottom != basso) e.style.bottom = basso;
        }

        static string Bandiera(Faction? f) => f is Faction q ? Factions.NameOf(q) + " · " : "";
        string NomeNemico(Ship n) => n.category == Category.Boss ? Grande(Seas.In(mondo, n.home).info.admiral) : n.category == Category.Flagship && n.owner == Owner.Enemy ? "Nave nemica" : Data.Of(n.category).name;

        /// <summary>I punti messi in una caratteristica: se non ce ne sono non si scrive niente.</summary>
        static Nodo InPiu(string icona, double punti) => punti > 0 ? Dato(icona, $"+{punti:0}") : null;

        Nodo Bersaglio(Ship n)
        {
            var io = gioco.Player;
            var st = Data.StatsFor(n);
            var preso = io?.targetId == n.id && (io.chasing || !Data.Gentle);
            var scappa = gioco.IsFleeing(n);
            var rincorre = preso && io.pursuit;
            var come = scappa ? rincorre ? " · Lo insegui" : " · Scappa" : !preso ? "" : " · " + (gioco.Sheltered ? "Sei in zona sicura" : gioco.Dry ? "Palle finite" : M.Distance(io.At, n.At) > Data.StatsFor(io).range ? "Fuori tiro" : gioco.Bears(io, n.At) ? "A tiro" : "Si mette di fianco");
            var carico = gioco.Knows(AbilityId.Freight) && !n.IsBeast && n.category != Category.Tower && (n.gold > 0 || Data.AllGoods.Any(id => n.cargo[id] > 0));
            return D("carta pergamena blocca", Pergamena.Foglietto(),
                D("cresce", Nome($"{NomeNemico(n)}  <size=80%>{Bandiera(n.faction)}Liv {n.level}</size>"), Barra(n.hp / st.maxHp, $"{Math.Ceiling(n.hp):0}/{st.maxHp:0}{come}", "nemica"),
                    gioco.Knows(AbilityId.Arms) ? D("riga numeri", Dato("attack", $"{Data.AttackOf(st):0}"), InPiu("life", n.points.life), InPiu("attack", n.points.attack), InPiu("hold", n.points.hold)) : null,
                    carico ? D("riga numeri", Dato("gold", Soldi(n.gold)), Tutti(Data.AllGoods.Where(id => n.cargo[id] > 0).Select(id => Dato(Ic(id), $"{Math.Ceiling(n.cargo[id]):0}")))) : null),
                scappa ? rincorre ? null : Bottone("attack", "Rincorri", () => gioco.RunDown(n.id), true).Guida("rincorri") : preso ? null : Bottone("attack", n.targetId == io?.id ? "Rispondi" : "Attacca", s.Attacca, true).Guida("attacca"),
                preso && !scappa ? Bottone("retreat", "Lascia", s.Lascia) : Quadro(preso ? "retreat" : "close", s.Lascia));
        }

        Nodo Caccia()
        {
            var q = gioco.quarry;
            var n = s.Preda;
            var covo = mondo.lairs.Find(l => l.id == q.lairId);
            var dove = n != null ? gioco.Whereabouts(n) : covo != null ? new Circle(covo.x, covo.z, 0) : default;
            var lontano = gioco.Player == null ? 0 : M.Distance(gioco.Player.At, dove);
            var torna = n == null && covo != null ? covo.left : 0;
            return D("carta pergamena blocca", Pergamena.Foglietto(),
                D("cresce", Nome(n != null ? $"{NomeNemico(n)}  <size=80%>Liv {n.level}</size>" : $"Covo  <size=80%>Liv {covo?.level}</size>",
                    torna > 0 && lontano <= 5 ? $"Torna tra {Orologio(torna)}: si aspetta qui" : $"{(n != null && gioco.Sees(n) || torna > 0 ? "Mancano" : "Nella nebbia, mancano circa")} {lontano:0} m{(q.calm ? "" : ", poi si attacca")}")),
                Quadro("close", s.Lascia));
        }

        Nodo CartaPorto(Port p)
        {
            var mio = p.owner == Owner.Player;
            var isola = mondo.islands.Find(i => i.id == p.islandId).name;
            var difesa = gioco.GuardsOf(p.id).Count;
            var costo = Progress.RepairCost(Nave, gioco.RepairPrice);
            var fatte = mio ? Production.BalanceOf(p).Where(b => b.made > 0).ToList() : new List<Balance>();
            return D("carta pergamena blocca", Pergamena.Foglietto(),
                D("cresce", Pergamena.Insegna(p.name, $"{(mio ? $"Liv {Production.PortLevel(p)} · " : "")}{isola}"), T(
                        mio ? costo > 0 ? "Riparazione in corso" : "Equipaggio a terra, provviste ferme" : difesa > 0 ? gioco.Welcomes(p) ? $"Porto nemico, difensori: {difesa}. Ti fanno entrare di nascosto" : $"Porto nemico, difensori: {difesa}. Lo hai attaccato: per commerciare aspetta {Orologio(Math.Max(p.stall.anger, gioco.WholeIn(p)))}" : "Senza difensori: puoi conquistarlo"),
                    fatte.Count > 0 ? D("fatte", fatte.Select(b => Dato(Ic(b.good), $"{Data.Of(b.good).name}{(p.owner == Owner.Player && Ferma_(p, b.good) ? p.halted > 0 ? $": saccheggiato, riprende tra {Orologio(p.halted)}" : ": produzione ferma" : $" {Decimale(b.made)} al min")}")).ToArray()) : null),
                mio && costo > 0 ? B("", s.Ripara, I("repair"), Costa(costo)).Spento(Nave.gold < costo) : null,
                mio ? Bottone("shop", "Entra", () => ApriPorto(p.id, Sezione.Negozio), true).Guida("entra") : gioco.Den == p ? Bottone("shop", "Entra", () => ApriPorto(p.id), true) : null);
        }

        Nodo Scatto(Ship io)
        {
            var va = Arrg.Regole.Game.Dashing(io);
            return Bottone("sails", va ? "Via!" : io.dash > 0 ? $"{Math.Ceiling(io.dash):0} s" : "Scatto", s.Scatta, false, io.dash > 0, va);
        }

        /// <summary>Il pulsante dell'"Invisibilità": acceso finché dura, poi quanto manca alla prossima volta. In porto non serve.</summary>
        /// <summary>Quanto manca: "1:05", o "40 s" sotto il minuto.</summary>
        static string FraQuanto(double secondi) { var s = (int)Math.Ceiling(secondi); return s < 60 ? $"{s} s" : $"{s / 60}:{s % 60:00}"; }

        Nodo Invisibile()
        {
            var (ora, resta) = (gioco.study.hidden, gioco.study.vanish);
            return Bottone("invisibile", ora > 0 ? $"{Math.Ceiling(ora):0} s" : resta > 0 ? FraQuanto(resta) : "Sparisci", s.Sparisci, false, ora <= 0 && (resta > 0 || gioco.Player.docked), ora > 0);
        }

        /// <summary>Il pulsante del "Rifornimento dal nulla": quanto manca, o spento se dal porto non arriverebbe niente.</summary>
        Nodo Rifornimento()
        {
            var resta = gioco.study.restock;
            var vuoto = resta <= 0 && !Data.AllGoods.Any(g => gioco.Restocking().goods[g] > 0);
            return Bottone("rifornimento", resta > 0 ? FraQuanto(resta) : "Rifornisci", s.Rifornisci, false, resta > 0 || vuoto);
        }

        Nodo Assedio()
        {
            var a = mondo.siege;
            var p = mondo.PortBy(a.portId);
            return D(aperto == Pannello.Niente ? "assedio" : "assedio sopra-menu", B(a.arrived ? "fuoco" : "", () => { Chiudi(); s.Difendi(p.id); }, I("danger", 26), Nome(
                a.seizing > 0 ? $"Stanno saccheggiando {p.name}: {a.seizing / Sieges.SeizeSeconds * 100:0}%" : a.arrived ? $"{p.name} sotto attacco" : $"Nemici verso {p.name}",
                $"Navi {mondo.ships.Count(n => n.raids == p.id)}, torri {gioco.sieges.TowersOf(p).Count}. Tocca per andarci")));
        }

        // --- Avvisi grandi ---


        /// <summary>Un velo copre lo schermo intero, anche sotto la barra di sistema e la fotocamera. Ciò che ci sta dentro resta dove si può toccare.</summary>
        Nodo TuttoSchermo(Nodo n) => n.Stile(e =>
        {
            (e.left, e.right, e.top, e.bottom) = (-bordi.x, -bordi.y, -bordi.z, -bordi.w);
            (e.paddingLeft, e.paddingRight, e.paddingTop, e.paddingBottom) = (bordi.x, bordi.y, bordi.z, bordi.w);
        });
        /// <summary>Quanto manca, a sinistra, a destra, in alto e in basso, tra la parte libera e il bordo dello schermo.</summary>
        Vector4 bordi;

        /// <summary>Vero se la finestra apre una partita nuova, falso se la si rilegge dalle impostazioni.</summary>
        static bool Comincia => Trama.Scena("salpa", 0) == null && PlayerPrefs.GetInt("aiuto", 0) == 0;
        Nodo Aiuto() => Bruma("aiuto", new[] { T(Comincia ? "Arrg" : "Comandi", "bruma-titolo"), Filo() }, new[] {
            T("Tocca il mare per navigare, un porto per attraccare."),
            T("Tocca una nave per sceglierla. Doppio tocco: attacca un nemico, segue un tuo mercantile."),
            T("Affonda navi per salire di livello. Spendi l'oro nel negozio del tuo porto."),
            T("Per conquistare un porto batti torri e difensori, poi tocca Conquista."),
            T("Trascina per spostare la vista, due dita per lo zoom.") },
            Tasto(Comincia ? "Salpa" : "Ho capito", () => { aiuto = false; if (!Opzioni.Ha("robot")) PlayerPrefs.SetInt("aiuto", 1); }).Guida("salpa"));

        Nodo NuovoLivello(int livello) => Bruma("livello" + livello,
            new[] { T("Sei salito al livello", "bruma-riga"), T(livello.ToString(), "bruma-titolo enorme"), Filo() },
            new[] { livello < Research.OpensAt ? null : T(livello == Research.OpensAt ? $"Si apre la Ricerca: hai {gioco.study.points:0} punti ricerca da spendere" : $"+{Study.Reward(livello):0} punti ricerca", "centrato"), DaLivello(livello) }
                .Append(livello == Data.LearningLevel + 1 && Trama.Scena("finestra-livello-4", 0) == null ? T("Da ora, quando recuperi il tuo carico, sale a bordo solo ciò che entra nella stiva", "centrato") : null).ToArray(),
            Tasto(Progress.FreePoints(Nave) == 1 ? "Assegna il punto" : $"Assegna {Progress.FreePoints(Nave)} punti", () => { s.livelloNuovo = null; Apri(Pannello.Nave); }).Guida("punti nuovi"), velo: false);

        /// <summary>Le ricerche che si possono studiare da questo livello della nave.</summary>
        static Nodo DaLivello(int livello)
        {
            var nuove = Research.All.Where(r => Study.Works(r.id) && r.ShipLevel(1) == livello).Select(r => r.name).ToList();
            return nuove.Count == 0 || livello <= Research.OpensAt ? null : T($"Da studiare: {Elencati(nuove)}", "centrato");
        }

        Nodo Vittoria()
        {
            var (numero, finale, conto) = s.vittoria.Value;
            var mare = Seas.Of(numero);
            var minuti = conto.seconds / 60;
            return Bruma("vittoria", new[] { D("riga centro", I("crown", 44)), T(finale ? "I sette mari sono tuoi" : $"{Grande(mare.name)} è tuo", "bruma-titolo"), Filo() }, new[] {
                finale && Trama.Scena("finestra-vittoria-finale", 1) != null ? null : T($"{Grande(mare.admiral)} è in fondo al mare. " + (finale
                    ? "La campagna finisce qui, il tuo impero no: oltre le mura ci sono i mari ignoti, ognuno con una regola diversa e una merce che altrove non esiste."
                    : $"I varchi verso il {Seas.Of(numero + 1).name} si stanno aprendo, e di là un porto amico ti aspetta.")),
                finale ? D("fatti", Fatto_("map", "In mare per", minuti < 90 ? $"{minuti:0} minuti" : $"{Math.Floor(minuti / 60):0} ore e {minuti % 60:0} minuti"), Fatto_("attack", "Navi affondate", conto.sunk.ToString()),
                    Fatto_("danger", "Mostri battuti", conto.beasts.ToString()), Fatto_("port", "Porti conquistati", conto.conquered.ToString()), Fatto_("ship", "Volte che ti hanno affondato", conto.lost.ToString())) : null },
                Tasto("Continua", () => s.vittoria = null));
        }

        /// <summary>Quanto tempo è passato, con il verbo che si accorda alla prima parola.</summary>
        static (string verbo, string tempo) Passato(double secondi)
        {
            var minuti = (int)Math.Round(secondi / 60);
            if (minuti < 2) return ("sono passati", "meno di 2 minuti");
            string Minuti(int n) => n == 1 ? "un minuto" : $"{n} minuti";
            string Ore(int n) => n == 1 ? "un'ora" : $"{n} ore";
            if (minuti < 60) return ("sono passati", Minuti(minuti));
            int ore = minuti / 60, resto = minuti % 60;
            if (ore < 24) return (ore == 1 ? "è passata" : "sono passate", Ore(ore) + (resto > 0 ? " e " + Minuti(resto) : ""));
            ore = (int)Math.Round(secondi / 3600);
            int giorni = ore / 24;
            return (giorni == 1 ? "è passato" : "sono passati", (giorni == 1 ? "un giorno" : $"{giorni} giorni") + (ore % 24 > 0 ? " e " + Ore(ore % 24) : ""));
        }

        Nodo Lontano()
        {
            var (via, casse) = s.lontano.Value;
            var (verbo, tempo) = Passato(via.seconds);
            return Bruma("lontano", new[] { T($"Mentre eri via {verbo}", "bruma-riga"), T(tempo, "bruma-titolo tempo"), Filo() }, new[] {
                via.sold >= 1 ? Moneta("+" + Prezzo(via.sold)) : null,
                via.sold >= 1 ? T("portato dalle rotte, già tuo", "centrato") : null,
                casse >= 1 ? D("bruma-merci", D("bruma-merce", I("port", 32), T($"<b>{Prezzo(Math.Floor(casse))}</b> d'oro da ritirare nei porti"))) : null,
                via.seconds > via.worked ? T($"I porti hanno lavorato per {Math.Round(via.worked / 86400):0} giorni.", "centrato") : null,
                via.battle ? T("Chi ti stava attaccando è rimasto fermo: si riparte da dove eri.", "centrato") : via.reached is int p ? T($"La tua nave è arrivata a {s.NomePorto(p)}.", "centrato") : via.sailed ? T("La tua nave è andata avanti sulla sua rotta.", "centrato") : null,
                via.lost > 0 ? Notizia("sails", (via.lost == 1 ? "Un mercantile è stato abbattuto" : $"Mercantili abbattuti: {via.lost:0}") + (via.rebuilt > 0 ? $". Navi riparate o costruite: {via.rebuilt}, per {Prezzo(via.spent)} d'oro." : ".") + (mondo.laid.Count > 0 ? $" Ancora da riparare: {mondo.laid.Count}." : "")) : null },
                Tasto(via.battle ? "Riprendi la battaglia" : "Continua", Tornato).Guida("tornato"));
        }

        static Nodo Fatto_(string icona, string nome, string valore) => D("riga fatto", I(icona, 24), T(nome, "cresce"), T(valore, "forte"));

        // --- Pezzi usati in più schede ---

        /// <summary>Una scelta tra molte voci: toccandola si apre l'elenco lì sotto.</summary>
        Nodo Tendina<V>(string id, V quale, Action<V> cambia, IEnumerable<(V valore, string nome)> voci)
        {
            var tutte = voci.ToList();
            var ora = tutte.FirstOrDefault(v => Equals(v.valore, quale)).nome ?? tutte.FirstOrDefault().nome ?? "";
            return D("tendina",
                B(tendina == id ? "acceso" : "", () => tendina = tendina == id ? null : id, T(ora, "cresce"), T(tendina == id ? "▲" : "▼", "piccolo")),
                tendina == id ? D("tendina-voci", tutte.Select(v => B(Equals(v.valore, quale) ? "acceso" : "", () => { tendina = null; if (!Equals(v.valore, quale)) cambia(v.valore); }, T(v.nome))).ToArray()) : null);
        }

        /// <summary>I primi di un elenco, e il resto con un tocco.</summary>
        Nodo Primi<V>(string id, IReadOnlyList<V> elenco, Func<V, Nodo> riga, int quanti = 3) =>
            Tutti(elenco.Take(interi.Contains(id) ? int.MaxValue : quanti).Select(riga).Append(elenco.Count > quanti && !interi.Contains(id) ? B("", () => interi.Add(id), T($"Altri {elenco.Count - quanti}")) : null));

        /// <summary>Il nome di un porto, che apre la sua scheda se è del giocatore.</summary>
        Nodo Legame(Port p) => p.owner == Owner.Player ? B("legame", () => ApriPorto(p.id), T(p.name)) : T(p.name);

        /// <summary>Un prezzo, una riga per ogni cosa che serve: in cima ciò che manca.</summary>
        Nodo Conto(Bill conto)
        {
            var righe = conto.materials.Select(m => (icona: Ic(m.good), m.need, m.have, serve: $"{m.need:0}", ho: $"{m.have:0}")).ToList();
            if (conto.cost > 0) righe.Add(("gold", conto.cost, Math.Floor(Nave.gold), Prezzo(conto.cost), Soldi(Nave.gold)));
            return D("conto", righe.OrderBy(r => r.have < r.need ? 0 : 1).Select(r => Dato(r.icona, r.have < r.need ? $"{r.ho} di {r.serve}" : r.serve, r.have < r.need ? "male" : "bene", 22)).ToArray());
        }

        Nodo Offerta(string icona, string nome, string dettaglio, Bill conto, bool bloccata, Action act, string verbo = "Migliora") =>
            D("voce offerta", I(icona, 36), D("cresce", Nome(nome, dettaglio), Conto(conto)), Bottone(null, verbo, () => s.Paga(conto, act), false, bloccata).Guida("offerta " + icona));

        bool Inutile(Route r) => r.stops.Count > 1 && !r.stops.Any(t => t.collect) && Itinerary.TripsOf(r.stops, id => mondo.PortBy(id)).Count == 0;
        /// <summary>Una merce che questo porto sa fare ma adesso non fa: manca un ingrediente, o il magazzino è pieno.</summary>
        static bool Ferma_(Port p, Good g) => p.halted > 0 || (p.step?.to == g && p.Level(WorksId.Step) > 0 ? Production.MissingFor(p, Production.StepOf(p)) != null : Production.OutputOf(p)?.good == g && !Production.IsWorking(p));
        static bool Pieno(Port p) { var o = Production.OutputOf(p); return o != null && o.from.Length == 0 && p.halted <= 0 && !Production.IsWorking(p); }
        static Good? Fermo(Port p)
        {
            var o = Production.OutputOf(p);
            var manca = o == null ? null : Production.MissingFor(p, o);
            if (manca != null) return manca;
            var altra = Production.StepOf(p);
            return altra != null && altra.perMinute > 0 ? Production.MissingFor(p, altra) : null;
        }

        /// <summary>Ciò che manca per costruire, con il modo di trovarlo.</summary>
        Nodo Manca()
        {
            var conto = s.manca;
            var mancano = conto.materials.Where(m => m.have < m.need).ToList();
            return Bruma("manca", new[] { T(mancano.Count > 0 ? "Ti mancano dei materiali" : "Non hai abbastanza oro", "bruma-titolo"), Filo() },
                mancano.Select(m => MancaMerce(m.good, m.have, m.need, () => s.manca = null)).Append(Nave.gold < conto.cost ? MancaOro(conto.cost) : null).ToArray(),
                Tasto("Ho capito", () => s.manca = null).Guida("chiudi"));
        }

        Nodo MancaMerce(Good g, double ho, double serve, Action via)
        {
            var (testo, ricerca) = Dove(g);
            var livello = Data.Of(g).level;
            return D("bruma-voce", I(Ic(g), 40), Nome($"{Data.Of(g).name}  <color=#ffb08f>{ho:0} di {serve:0}</color>", testo + "." + (livello > Nave.level ? $" La lavorazione si costruisce dal livello {livello}." : "")),
                ricerca == null ? null : B("bruma-piano", () => { via(); Chiudi(); s.Cerca(ricerca); s.mancante = g; }, T("Trova")).Guida("manca trova")).Chiave("manca" + g);
        }
        Nodo MancaOro(double serve) => D("bruma-voce", I("gold", 40), Nome($"Oro  <color=#ffb08f>{Soldi(Nave.gold)} di {Prezzo(serve)}</color>", "Lo portano le rotte, le merci vendute e le navi affondate."));

        (string testo, Ricerca ricerca) Dove(Good g)
        {
            foreach (var mostro in Data.Beasts)
                if (Data.Of(mostro).beast.good == g) return ($"La lascia un mostro: {Data.Of(mostro).name.ToLower()}. Va affondato", new Ricerca { cosa = Ricerca.Cosa.Mostri });
            var tutti = Finder.Dealers(gioco, g);
            var cerca = new Ricerca { merce = g };
            var pronti = tutti.Where(d => d.stock > 0 && d.port.id != gioco.Port?.id).ToList();
            if (pronti.Count > 0) return ("In magazzino: " + Elencati(pronti.Select(d => $"{d.stock:0} a {d.port.name}").ToList()), cerca);
            var vende = tutti.Where(d => d.port.id != gioco.Counter?.id && Market.ByLot(d.port, g) && Market.RoomToBuy(d.port) >= Data.Of(g).size).Select(d => d.port).OrderBy(p => Market.CostAt(p, g, p.stall.bought)).Take(3).ToList();
            if (vende.Count > 0) return ("Si compra a: " + Elencati(vende.Select(p => $"{p.name}{(p.owner == Owner.Enemy ? ", nemico," : "")} per {Decimale(Market.CostAt(p, g, p.stall.bought))} oro l'una").ToList()), cerca);
            if (gioco.Counter is Port banco && Market.ByLot(banco, g)) return ($"La vendono anche qui, nel Negozio, per {Decimale(Market.CostAt(banco, g, banco.stall.bought))} oro l'una", cerca);
            var chi = tutti.Where(d => d.makes).Select(d => d.port).ToList();
            var miei = chi.Where(p => p.owner == Owner.Player).ToList();
            if (miei.Count > 0) return ($"Porti tuoi che ne fanno o possono farne: {Elencati(miei.Select(p => p.name).ToList())}{(miei.Any(p => !DaCostruire(p, g)) ? "" : ". La lavorazione va ancora acquistata: tocca Trova e ti ci porto")}", cerca);
            if (chi.Count > 0) return ($"Porti nemici che possono farne: {Elencati(chi.Select(p => p.name).ToList())}. Vanno conquistati, oppure un mercantile compra lì di contrabbando", cerca);
            var da = Finder.RecipeOf(gioco, g);
            return ($"Nessun porto conosciuto ne ha. {(da.Count > 0 ? $"Si fa lavorando {Elencati(da.Select(Piccolo).ToList())}: esplora" : "Esplora")} per trovare chi lo produce", null);
        }
    }
}
