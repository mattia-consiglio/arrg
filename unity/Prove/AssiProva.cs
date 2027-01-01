using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Arrg.Regole;

/// <summary>Ogni materiale chiesto nel primo mare si può fare nel primo mare, e le missioni dicono dove. Con un file prova una partita già iniziata.</summary>
static class AssiProva
{
    static int male;
    static void Dice(string cosa, bool bene, string nota = "") { if (!bene) male++; Console.WriteLine($"{(bene ? "bene " : "MALE ")} {cosa} {nota}"); }
    static void Passa(Game g, double s) { for (; s > 0; s -= 1 / 15.0) { g.Step(1 / 15.0); g.world.events.Clear(); } }

    public static void Run(string file)
    {
        var g = new Game(7, null, () => 0);
        var porti = g.world.ports.Where(p => p.sea == 1).ToList();
        bool SiFa(Good id) => Data.IsSold(id) && porti.Any(p => Progress.SellsHere(p, id)) || porti.Any(p => p.makes?.good == id || p.turns?.to == id && SiFa(p.turns.from) || p.crafts.Any(c => c.to == id && c.from.All(f => SiFa(f.good)))) || Data.Beasts.Any(b => Data.Of(b).beast.good == id);
        var chiesti = new HashSet<Good>();
        void Chiede(Need[] needs) { foreach (var m in Materials.For(needs, 50)) chiesti.Add(m.good); }
        foreach (var n in Data.GearNeeds) Chiede(n);
        foreach (var c in new[] { Category.Cargo, Category.Ward, Category.Bomb }) { Chiede(Data.NewShipNeeds(c)); Chiede(Data.ShipNeeds(c)); }
        Chiede(Data.StoreNeeds); Chiede(Data.TowerNeeds);
        foreach (var p in porti) foreach (var b in Materials.BuildsWith(p)) chiesti.Add(b);
        foreach (var id in chiesti) Dice($"{Data.Of(id).name}: si fa nel primo mare", SiFa(id));
        foreach (var p in porti.Where(Seas.Ready))
        {
            Dice($"{p.specialty}: nemica, lavorazione ancora chiusa", p.Level(WorksId.Step) == 0);
            p.owner = Owner.Player;
        }
        var poi = new Game(1, SaveText.Read(SaveText.Write(g.Save(), 0), out _).game, () => 0);
        foreach (var p in poi.world.ports.Where(p => p.sea == 1 && Seas.Ready(p))) Dice($"{p.specialty}: in una partita già iniziata si apre da sola", p.Level(WorksId.Step) == 1);
        var saw = poi.world.ports.First(p => p.sea == 1 && p.native?.to == Good.Plank);
        saw.stock[Good.Wood] = Production.StoreSize(saw);
        Passa(poi, 120);
        Dice("con il magazzino pieno di legname le assi si fanno", saw.stock[Good.Plank] >= 3, $"{saw.stock[Good.Plank]:0.0} in due minuti");
        // Ricominciare la prova: mondo nuovo, missioni fatte ancora fatte.
        g.missions.log.met.AddRange(new[] { "salpa", "affonda", "bottino" }); g.missions.log.claimed.Add("salpa");
        var nuova = new Game(1, g.Afresh(99), () => 0);
        Dice("ricominciando le missioni fatte restano fatte", nuova.missions.log.met.Contains("bottino") && nuova.missions.log.claimed.Contains("salpa") && nuova.missions.Current.id == "porto" && nuova.Player.level == 1 && nuova.OwnPorts.Count == 1, nuova.missions.Current.id);
        if (file != null)
        {
            var letta = SaveText.Read(File.ReadAllText(file), out var problema);
            var sua = new Game(1, letta.game, () => letta.at);
            foreach (var p in sua.OwnPorts) Console.WriteLine($"   {p.name}, {p.specialty}: lavorazione {p.step?.to} livello {p.Level(WorksId.Step)}, assi {p.stock[Good.Plank]:0.0}");
            Console.WriteLine($"   missione: {sua.missions.Current?.title}: {sua.missions.Current?.text(sua)}; a scelta: {string.Join("; ", sua.missions.Sides.Select(m => m.title + ": " + m.text(sua)))}");
            Passa(sua, 180);
            foreach (var p in sua.OwnPorts.Where(Seas.Ready)) Console.WriteLine($"   dopo tre minuti {p.name}: assi {p.stock[Good.Plank]:0.0}, legname {p.stock[Good.Wood]:0}");
        }
        Console.WriteLine(male == 0 ? "TUTTO BENE" : male + " COSE NON VANNO");
    }
}
