using System;
using System.Collections.Generic;
using System.Globalization;

namespace Arrg.Regole.Isole
{
    /// <summary>
    /// Le piante degli edifici, per decidere dove metterli e dove far passare i sentieri. Sono scritte qui, e non lette dai modelli,
    /// perché un'isola già nata non deve cambiare quando un modello viene ritoccato: per piante nuove servono regole nuove.
    /// </summary>
    public sealed class Plan
    {
        public const double Step = 0.5;
        const int Half = 24, Around = Half + 12;

        /// <summary>Da quale fila si comincia, poi una fila di caselle alla volta: ogni bit è una casella piena.</summary>
        static readonly Dictionary<string, string> drawn = new Dictionary<string, string>
        {
            ["edifici/affumicatoio1"] = "11:7FFE0000 7FFE0000 7FFE0000 E7FFE0000 E7FFE0000 E7FFE0000 E7FFE0000 E7FFE0000 67FFE0000 7FFE0000 7FFE0000 0 0 F0000F000 1F6FF8000 37FC0000 7F00000",
            ["edifici/arsenale1"] = "12:1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FBC0000 0 88E022000 1CCE073000 1CC0C73000 1CC0C73000 1CC0C73000 8C0023000",
            ["edifici/casa"] = "13:FF00000 1FF80000 1FF80000 1FF80000 1FF80000 1FF80000 1FF80000 1FF80000 1FF80000 1FE00000 1C000000",
            ["edifici/distilleria1"] = "12:1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FFFF8000 1FF7F0000 1FF070000 3FF060000 3FF000000 E6000000",
            ["edifici/faro1"] = "12:1800000 FF00000 1FF80000 1C3FE000 181B6000 381C6000 381C6000 18186000 1C3E4000 1FFFE000 FF00000 3C00000",
            ["edifici/fonderia1"] = "11:180000 FF0000 C02E70000 1818000 381C000 300C000 300C000 3300C000 39818000 1C38000 C02FF0000 C027E0000 7E6000 187000 181800 0 780000",
            ["edifici/fonte1"] = "D:640000 2760000 17240000 1B230000 1803E000 E000 1E000 1A000 F000 E0000F000 E00008000 C000C0000 4000C0000 1800000000 3C00000000 7F84038000 7F8E038000 7FC00C0000 3DE00E0000 606E0000 F60300000 F0D200000 3000000",
            ["edifici/forno1"] = "12:7FFC000 F7FFC000 1FFFFC000 39FFFC000 70FFFC000 607FFC000 607FFC000 70FFFC000 39FFFC000 1FFFFC000 F07C8000 38000 1FE3C000 1FE0C000 1FE00000 1FE00000",
            ["edifici/fortino1"] = "E:2000000 7380000 1FF80000 1FFE0000 7FFF0000 FFFF0000 FFFF0000 FFFF8000 FFFF8000 FFFF8000 1FFFF8000 FFFFC000 FFFFC000 FFFFC000 FFFF8000 FFFF0000 7FF80000 7FF00000 7F00000 3C00000",
            ["edifici/gioielleria1"] = "11:7FFE0000 7FFE0000 7FFE0000 7FFE0000 7FFE0000 7FFE0000 7FFE0000 7FFE0000 7FFE0000 7FFE0000 7FFE0000 3FFC0000 3F800000 10000 3F000000 3F000000 3F000000",
            ["edifici/legname1"] = "E:606000000 606000000 3F8000000 3F8000000 3F8000000 0 60E000000 60E084000 3FF000 3FF000 3FF000 3FF000 1E03FF000 1FF3FF000 3FF000000 3FF000000 1FF000000 FF000000 43FC000 1BFC000 1C90000 C00000",
            ["edifici/magazzino1"] = "11:1FFFF8000 100008000 131C08000 177F08000 17FF08000 176608000 100008000 100008000 100008000 100008000 100008000 1FC3FE000 7C3E6000 3E007E000 3E00FE000 3600F0000 40000",
            ["edifici/magazzino2"] = "10:7FFFFE000 407CD2000 407FFE000 4077FE000 40733E000 404002000 404002000 404002000 404002000 404002000 404002000 404002000 404002000 404002000 60C406000 60FC06000 7800000 1800000",
            ["edifici/miniera1"] = "0:E0000000 7FF000000 FFFFFC000 1FDFFFE000 3F07F8F000 3E00003800 3C00003800 3E00001800 3C00001800 7FC00001C00 1FF800000F00 7FF003800FF8 7FC007E001FC 7E000EF001FC 7E000FF000FE 3E000FF0007E 3E000FF0007E E001FF0007C 6001FF000FC 7001FF000F0 3001FF801C0 1C01FF80380 F01FF00700 7E1FF01E00 3E1BD07800 F18107000 FBC30F000 FFC3CF000 7E01FF000 1E000 10000 10000 0 0 0 3000000E00 3C00000F80 FC00001F80 FE00001F00 7E00000F00 3803C00000 3C00000",
            ["edifici/miniera_oro1"] = "0:E0000000 7FF000000 FFFFFC000 1FDFFFE000 3F07F8F000 3E00003800 3C00003800 3E00001800 3C00001800 7FC00001C00 1FF800000F00 7FF003800FF8 7FC007E001FC 7E000EF001FC 7E000FF000FE 3E000FF0007E 3E000FF0007E E001FF0007C 6001FF000FC 7001FF000F0 3001FF801C0 1C01FF80380 F01FF00700 7E1FF01E00 3E1BD07800 F18107000 FBC30F000 FFC3CF000 7E01FF000 1E000 10000 10000 0 0 0 3000000E00 3C00000F80 FC00001F80 FE00001F00 7E00000F00 3803C00000 3C00000",
            ["edifici/mulino1"] = "13:7E00000 EF00000 1C380000 18180000 38080000 701E0000 781C0000 3C3C0000 FF00000 7E00000 3C00000",
            ["edifici/scalo1"] = "B:4200000 5A00000 5A00000 7E78000 707E70000 78FF00000 FFFFF0000 F8FF00000 1F1DB80000 1F1FF80000 1FFDBF0000 61FF8C000 1DB8E000 1FF80000 1FF80000 1FFFFE000 11FF8E000 1DB8E000 1FF8E000 7FFEE000 3FFCE000 FF0E000 7E00000 3C00000 1800000 1800000",
            ["edifici/segheria1"] = "13:81810000 FF0000 FF0000 FF0000 1FF0000 1FF0000 440000 0 0 181810000 180000000 3000000 3F20000 3FFFF0000 3FBFF0000 3F8020000",
            ["edifici/tessitoria1"] = "10:FFFF0000 FFFF0000 FFFF0000 FFFF0000 FFFF0000 FFFF0000 FFFF0000 FFFF0000 FFFF0000 FFFF0000 FFFF0000 3D20000 1FF0000 1FF0000 1FF0000 81810000 FFFF0000 0 0 FFFF0000",
            ["edifici/torre1"] = "14:3C00000 7E00000 E700000 E700000 E700000 E700000 7E00000 7C00000 3C00000",
            ["edifici/zecca1"] = "11:FFFF0000 FFFF0000 FFFF0000 FFFF0000 FFFF0000 FFFF0000 FFFF0000 FFFF0000 FFFF0000 FFFF0000 FFFF0000 3FF00000 33FF00000 33FF00000 33FF00000",
        };
        static readonly Dictionary<string, Plan> plans = new Dictionary<string, Plan>();

        /// <summary>Quanto è lontano dal centro il suo punto più esposto, e quanto sporge davanti.</summary>
        public double reach, front;
        /// <summary>I centri delle caselle piene.</summary>
        public Pt[] cells;
        /// <summary>Quanto manca all'edificio da ogni casella attorno.</summary>
        float[] far;

        public static Plan Of(string model)
        {
            if (model.StartsWith("edifici/casa")) model = "edifici/casa";
            lock (plans)
            {
                if (plans.TryGetValue(model, out var plan)) return plan;
                var parts = drawn[model].Split(':');
                var row = int.Parse(parts[0], NumberStyles.HexNumber, CultureInfo.InvariantCulture) - Half;
                var cells = new List<Pt>();
                foreach (var line in parts[1].Split(' '))
                {
                    var bits = long.Parse(line, NumberStyles.HexNumber, CultureInfo.InvariantCulture);
                    for (var i = 0; i < 2 * Half; i++) if ((bits >> i & 1) != 0) cells.Add(new Pt((i - Half + 0.5) * Step, (row + 0.5) * Step));
                    row++;
                }
                plan = new Plan { cells = cells.ToArray(), far = new float[4 * Around * Around] };
                foreach (var c in cells) { plan.reach = Math.Max(plan.reach, M.Hypot(c.x, c.z) + Step * 0.7); plan.front = Math.Max(plan.front, c.z + Step / 2); }
                for (var j = 0; j < 2 * Around; j++)
                    for (var i = 0; i < 2 * Around; i++)
                    {
                        double x = (i - Around + 0.5) * Step, z = (j - Around + 0.5) * Step, least = 1e9;
                        foreach (var c in cells) least = Math.Min(least, M.Hypot(Math.Max(0, Math.Abs(c.x - x) - Step / 2), Math.Max(0, Math.Abs(c.z - z) - Step / 2)));
                        plan.far[j * 2 * Around + i] = (float)least;
                    }
                return plans[model] = plan;
            }
        }

        internal double Far(double x, double z)
        {
            int i = (int)Math.Floor(x / Step) + Around, j = (int)Math.Floor(z / Step) + Around;
            return i < 0 || j < 0 || i >= 2 * Around || j >= 2 * Around ? 99 : far[j * 2 * Around + i];
        }
    }

    /// <summary>Un edificio al suo posto.</summary>
    /// <summary>Le pale di un mulino girano davanti alla facciata, più larghe della torre: di fianco non ci sta un tetto.</summary>
    public static class Mill
    {
        /// <summary>Quanto sono lunghe, e a che distanza dal centro del mulino girano.</summary>
        const double Blade = 4.7, Ahead = 2.35;
        public static bool Sweeps(Block mill, Block other, double room = 0.5)
        {
            if (!mill.model.Contains("mulino") || Sight.Tall(other.model) <= 1 || M.Distance(mill.at, other.at) > other.plan.reach + Blade + Ahead + room) return false;
            double sin = Math.Sin(mill.yaw), cos = Math.Cos(mill.yaw);
            foreach (var cell in other.plan.cells)
            {
                var p = other.World(cell);
                double dx = p.x - mill.at.x, dz = p.z - mill.at.z;
                if (Math.Abs(dx * cos - dz * sin) < Blade + room && Math.Abs(dx * sin + dz * cos - Ahead) < 0.35 + room) return true;
            }
            return false;
        }
    }

    public sealed class Block
    {
        public readonly Plan plan;
        public readonly Pt at;
        public readonly string model;
        public readonly double yaw;
        readonly double sin, cos;
        public Block(string model, Pt at, double yaw) { plan = Plan.Of(model); this.model = model; this.yaw = yaw; this.at = at; sin = Math.Sin(yaw); cos = Math.Cos(yaw); }

        /// <summary>Un punto della pianta nel mondo.</summary>
        public Pt World(Pt c) => new Pt(at.x + cos * c.x + sin * c.z, at.z - sin * c.x + cos * c.z);
        /// <summary>Quanto manca da un punto all'edificio. Da lontano è solo una stima per difetto.</summary>
        public double Gap(Pt p)
        {
            double dx = p.x - at.x, dz = p.z - at.z, away = M.Hypot(dx, dz) - plan.reach;
            return away > 4 ? away : plan.Far(dx * cos - dz * sin, dx * sin + dz * cos);
        }
    }
}
