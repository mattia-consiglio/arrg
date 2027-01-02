using System;
using System.Linq;
using Arrg.Regole;

/// <summary>Il giro dello stress test: due volte, a fotogrammi diversi, deve andare nello stesso identico modo.</summary>
static class GiroProva
{
    public static void Run()
    {
        void Dice(string cosa, bool bene) { Console.WriteLine($"{(bene ? "bene" : "MALE")}  {cosa}"); if (!bene) Environment.ExitCode = 1; }
        string Va(Voyage.Plan plan, Func<int, double> dt, bool racconta)
        {
            var v = new Voyage(plan);
            var tutto = 0.0;
            int colpi = 0, affondate = 0, n = 0, era = -1;
            while (!v.Done)
            {
                if (racconta && v.scene != era)
                {
                    var p = v.game.Player;
                    Console.WriteLine($"  {v.time,6:0.0}  {v.scenes[v.scene].name,-36} nave {(p == null ? "affondata" : $"{p.x:0},{p.z:0} a {Geo.ShoreDistance(v.game.world.islands, p.At):0} m dalla riva, vita {p.hp / Data.StatsFor(p).maxHp * 100:0}%")}  {v.game.world.ships.Count} navi, {colpi} colpi, {affondate} affondate");
                    era = v.scene;
                }
                v.Advance(dt(n++), e => { if (e.type == EventType.Hit) colpi++; if (e.type == EventType.Sunk) affondate++; });
                v.Between(); v.Settle();
            }
            foreach (var s in v.game.world.ships) tutto = tutto * 1.0001 + s.x * 3 + s.z * 7 + s.hp;
            return $"{v.game.world.ships.Count} navi, {colpi} colpi, {affondate} affondate, {tutto:R}";
        }
        foreach (Voyage.Plan plan in Enum.GetValues(typeof(Voyage.Plan)))
        {
            var a = Va(plan, _ => 1 / 60.0, true);
            var b = Va(plan, n => n % 7 == 0 ? .04 : 1 / 118.0, false);
            Console.WriteLine($"{plan}: {a}, {new Voyage(plan).seconds} s");
            Dice("identico anche con altri fotogrammi", a == b);
        }
    }
}
