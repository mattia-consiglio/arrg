using System;
using System.Collections.Generic;

namespace Arrg.Regole.Isole
{
    /// <summary>Un campo vero: le piante si tagliano una a una e poi ricrescono.</summary>
    public sealed class Crop
    {
        /// <summary>Secondi perché una fila falciata torni alta, e ogni quanto si aggiorna ciò che ricresce.</summary>
        const double Regrow = 240, Every = 1.5;

        public sealed class Plant
        {
            /// <summary>Lungo il solco.</summary>
            public double x;
            public Pt at;
            public double y, yaw, size, light;
            public int variant;
            /// <summary>Il suo numero nell'ordine in cui il campo è stato seminato.</summary>
            public int slot;
            /// <summary>Quando è stata tagliata. NaN se è alta.</summary>
            public double cut = double.NaN;
            /// <summary>Quanto è alta, da 0 a 1.</summary>
            public double grown = 1;
        }

        public readonly Work kind;
        public readonly Area area;
        public readonly Pt middle;
        /// <summary>Le piante di ogni solco.</summary>
        public readonly List<Plant>[] rows;
        /// <summary>Le piante cambiate dall'ultima volta che si è disegnato.</summary>
        public readonly HashSet<Plant> changed = new HashSet<Plant>();
        readonly List<Plant> growing = new List<Plant>();
        readonly double stubble, sin, cos;
        double wait;

        public Crop(Plot plot)
        {
            kind = plot.kind; area = plot.area; middle = plot.middle;
            // Quanto resta in piedi dopo il taglio: la stoppia.
            stubble = kind == Work.Cane ? 0.12 : kind == Work.Grain ? 0.18 : 0.72;
            sin = Math.Sin(plot.yaw); cos = Math.Cos(plot.yaw);
            rows = new List<Plant>[(int)Math.Floor(Land.FieldZ * 2 / Land.Furrow)];
            for (var i = 0; i < rows.Length; i++) rows[i] = new List<Plant>();
            var slots = 0;
            foreach (var s in Land.Sow(plot))
                rows[s.row].Add(new Plant { x = s.x, at = World(s.x, s.z), y = plot.ground + s.y, yaw = plot.yaw + s.yaw, size = s.size, light = s.light, variant = s.variant, slot = slots++ });
        }

        /// <summary>La striscia libera tra il campo e la recinzione: `side` è -1 o 1, `z` la profondità, che se manca è fuori dal lato aperto.</summary>
        public Pt Margin(int side, double? z = null) => new Pt(side < 0 ? area.x0 - 0.15 : area.x1 + 0.15, z ?? area.z1 + 1.4);
        /// <summary>Dal campo al mondo: `x` lungo il solco, `z` tra un solco e l'altro.</summary>
        public Pt World(double x, double z) => new Pt(middle.x + x * cos + z * sin, middle.z + z * cos - x * sin);
        public Pt World(Pt p) => World(p.x, p.z);
        public static double RowAt(double row) => -Land.FieldZ + (row + 0.5) * Land.Furrow;

        List<Plant> Row(int row) => row >= 0 && row < rows.Length ? rows[row] : null;
        /// <summary>Vero se la fila è alta abbastanza da mietere. Nell'ultimo solco può non esserci niente.</summary>
        public bool Ripe(int row)
        {
            var r = Row(row);
            if (r != null) foreach (var p in r) if (!double.IsNaN(p.cut)) return false;
            return true;
        }

        void Cut(Plant p, double time, double grown)
        {
            if (double.IsNaN(p.cut)) growing.Add(p);
            p.cut = time;
            Set(p, grown);
        }
        void Set(Plant p, double grown) { p.grown = grown; changed.Add(p); }

        /// <summary>Taglia ciò che sta tra due punti di un solco.</summary>
        public void Reap(int row, double from, double to, double time)
        {
            var r = Row(row);
            if (r == null) return;
            if (from > to) (from, to) = (to, from);
            foreach (var p in r) if (double.IsNaN(p.cut) && p.x >= from && p.x <= to) Cut(p, time, stubble);
        }

        /// <summary>Un campo già lavorato a metà: chi arriva non deve trovarlo sempre intatto.</summary>
        public void Started(int row, double time, double ago)
        {
            foreach (var p in rows[row]) Cut(p, time - ago, Math.Max(stubble, ago / Regrow));
        }

        public void Update(double time, double dt)
        {
            if ((wait -= dt) > 0) return;
            wait = Every;
            for (var i = growing.Count - 1; i >= 0; i--)
            {
                var p = growing[i];
                var grown = (time - p.cut) / Regrow;
                Set(p, Math.Max(stubble, Math.Min(1, grown)));
                if (grown < 1) continue;
                p.cut = double.NaN;
                growing.RemoveAt(i);
            }
        }
    }

    /// <summary>Il carrello della miniera: lo spingono i minatori, lui sa solo dov'è e quanto è pieno.</summary>
    public sealed class Minecart
    {
        /// <summary>Fin dove arrivano i binari, fuori e nella galleria.</summary>
        public const double Out = 8, In = -5.8;
        /// <summary>Quanto dura il ribaltamento, e dove si ferma: con lo spazio per girarci attorno prima del fermo dei binari.</summary>
        public const double Tipping = 3.4, Halt = Out - 2.7;
        /// <summary>Il mucchio accanto ai binari, dove il minerale rotola giù.</summary>
        public static readonly Pt Spill = new Pt(-2.2, Halt);
        /// <summary>Carichi in un carrello, e quanti al massimo aspettano a terra.</summary>
        const int Loads = 4, Most = 10;
        /// <summary>La galleria sale appena, come il terreno.</summary>
        public static double Climb(double z) => Math.Max(0, 2.3 - z) * 0.09;

        public double z = In, full;
        /// <summary>Carichi a terra, in attesa di chi li porta via.</summary>
        public int heap = 5;
        /// <summary>A che punto è il ribaltamento. Negativo se sta dritto.</summary>
        public double tipping = -1;
        /// <summary>Chi lo sta spingendo: il carrello allora sta davanti a lui.</summary>
        public Person pusher;
        /// <summary>È in giro sui binari: accanto, nella galleria, non si passa finché non è rientrato.</summary>
        internal bool abroad;
        public bool Room => heap < Most;

        public void Tip() { if (tipping < 0) tipping = 0; }
        public void Tick(double dt)
        {
            if (tipping < 0) return;
            var was = tipping;
            tipping += dt / Tipping;
            full = 1 - Noise.Smooth(0.2, 0.5, tipping);
            if (was < 0.4 && tipping >= 0.4) heap += Loads;
            if (tipping >= 1) tipping = -1;
        }
    }

    /// <summary>La colata di una fonderia: le forme si riempiono una alla volta, si raffreddano e aspettano chi le svuoti.</summary>
    public sealed class Forge
    {
        /// <summary>Secondi per riempire una forma, e perché il metallo diventi abbastanza freddo da prenderlo.</summary>
        public const double Fill = 16, Cool = 28;
        public static readonly double[] Molds = { -2.96, -2.32, -1.68, -1.04 };
        /// <summary>Quanti lingotti stanno sotto la tettoia, quanti per strato, e dove si accatastano rispetto alla fonderia.</summary>
        public const int Stack = 16, Layer = 4;
        public static readonly Pt Pile = new Pt(4.3, 0.1);

        public readonly Pt spot;
        public readonly double yaw;
        /// <summary>Da quanti secondi c'è metallo in ogni forma. NaN se è vuota.</summary>
        public readonly double[] molds = new double[Molds.Length];
        /// <summary>La forma che si sta riempiendo, o -1.</summary>
        public int filling = -1;
        /// <summary>Lingotti già sotto la tettoia.</summary>
        public int pile = 7;
        public bool lit;

        public Forge(Pt spot, double yaw)
        {
            this.spot = spot; this.yaw = yaw;
            for (var i = 0; i < molds.Length; i++) molds[i] = Cool - i * 6;
        }

        /// <summary>`lit` è falso quando il forno è spento: il metallo già colato si raffredda lo stesso.</summary>
        public void Tick(double dt, bool lit)
        {
            this.lit = lit;
            for (var i = 0; i < molds.Length; i++) molds[i] += dt;
            if (filling >= 0 && !(molds[filling] < Fill)) filling = -1;
            if (filling >= 0 || !lit) return;
            filling = Array.FindIndex(molds, double.IsNaN);
            if (filling >= 0) molds[filling] = 0;
        }

        /// <summary>La forma con il lingotto più freddo, -1 se scottano tutti.</summary>
        public int Ready()
        {
            var best = -1;
            for (var i = 0; i < molds.Length; i++) if (molds[i] >= Cool && (best < 0 || molds[i] > molds[best])) best = i;
            return best;
        }
        public void Take(int mold) => molds[mold] = double.NaN;
        public bool Full => pile >= Stack;
        /// <summary>Un punto della fonderia nel mondo.</summary>
        public Pt Place(double x, double z) => Land.Facing(spot, yaw, x, z);
    }
}
