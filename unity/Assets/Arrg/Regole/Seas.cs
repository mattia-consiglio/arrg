using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    public static class Seas
    {
        /// <summary>I mari della campagna: battuto l'ultimo ammiraglio la storia finisce, e si aprono i mari ignoti.</summary>
        public const int Campaign = 3;
        const int Rise = 5;
        /// <summary>Oltre la campagna si sale più piano.</summary>
        const int RiseBeyond = 3;
        /// <summary>Porti da possedere perché l'ammiraglio si faccia vedere.</summary>
        public const int BossPorts = 8;

        static readonly (string name, string about, string admiral)[] story =
        {
            ("Mare di Casa", "Da qui comincia tutto", "Capitan Malora"),
            ("Mare dei Corsari", "Nemici più forti. Qui crescono il cotone e si scava oro grezzo", "la Vedova Scarlatta"),
            ("Mare dell'Ammiraglio", "L'ultimo della campagna: chi lo prende comanda i sette mari", "l'Ammiraglio Teschio d'Oro"),
        };
        /// <summary>Nell'ordine in cui si alternano.</summary>
        static readonly (string[] names, string about, Good rare)[] rules =
        {
            (new[] { "Mare senza Alba", "Mare della Luna Ferma", "Acque Nere" }, "È sempre notte: i mostri più forti non dormono mai", Good.Moon),
            (new[] { "Mare di Sale", "Mare della Sete", "Acque Amare" }, "L'acqua dolce è rara e cara: parti con la stiva piena", Good.Salt),
            (new[] { "Mare dei Leviatani", "Fossa dei Mostri", "Acque Affamate" }, "Covi di mostri ovunque: le rotte vanno scortate", Good.Bone),
        };
        static readonly string[] admirals = { "Ossa di Corallo", "la Dama di Nebbia", "Capitan Senzavento", "il Gemello Affogato", "Madre Tempesta", "Barba di Sale" };

        public static SeaInfo Of(int number)
        {
            if (number <= story.Length)
            {
                var (title, tale, chief) = story[number - 1];
                return new SeaInfo { number = number, name = title, about = tale, admiral = chief, rise = (number - 1) * Rise };
            }
            var beyond = number - Campaign - 1;
            var (names, about, rare) = rules[beyond % rules.Length];
            var lap = beyond / rules.Length;
            return new SeaInfo
            {
                number = number,
                name = lap < names.Length ? names[lap] : $"{names[lap % names.Length]} {lap + 1}",
                rise = (Campaign - 1) * Rise + (beyond + 1) * RiseBeyond,
                rule = (SeaRule)(beyond % rules.Length),
                about = about,
                rare = rare,
                admiral = admirals[beyond % admirals.Length],
            };
        }

        /// <summary>La mappa di un mare nasce da quella del primo.</summary>
        public static long MapOf(long from, int number)
        {
            var seed = from * 31 + number * 7919;
            return (long)Math.Floor(M.NextRandom(ref seed) * 2147483648.0);
        }

        /// <summary>L'ora che si vede in cielo: dove è sempre notte il tempo passa ma il sole non sorge.</summary>
        public static double SkyTime(double time, SeaRule? rule) => rule == SeaRule.Night ? Monsters.Day * 0.82 : time;
        public static bool NightIn(double time, SeaRule? rule) => Monsters.IsNight(SkyTime(time, rule));

        /// <summary>Il mare in cui sta un punto. Oltre i confini del mondo vale il primo.</summary>
        public static Sea In(World world, Pt p)
        {
            var at = Chart.SeaAt(p) - 1;
            return at < world.seas.Count ? world.seas[at] : world.seas[0];
        }

        /// <summary>Quanto si lavora a una certa ora. Dove il sole non sorge mai si fanno i turni, e il ritmo non cala.</summary>
        public static double PaceIn(double time, SeaRule? rule) => rule != SeaRule.Night && NightIn(time, rule) ? Production.NightPace : 1;

        /// <summary>Dal secondo mare in poi alcuni porti lavorano cotone e oro invece della canna da zucchero.</summary>
        static void Farther(Port port)
        {
            if (port.id == 10)
            {
                port.specialty = "Cotonificio"; port.effect = "Campi di cotone, da tessere in tela sul posto";
                port.prices = new Discounts();
                port.makes = new Makes(Good.Cotton, 14);
                port.step = new Step(Good.Cloth, 3.5, (Good.Cotton, 2));
            }
            else if (port.id == 4)
            {
                port.specialty = "Faro e miniera d'oro"; port.effect = "Zona sicura più grande, e un filone d'oro grezzo";
                port.makes = new Makes(Good.Nugget, 4);
                port.turns = null;
                port.step = new Step(Good.Bullion, 1.6, (Good.Nugget, 2));
                port.storeSize = 120;
            }
            else if (port.id == 9)
            {
                port.specialty = "Gioielleria"; port.effect = "I lingotti d'oro diventano gioielli, che valgono una fortuna";
                port.prices = new Discounts();
                port.turns = new Turns(Good.Bullion, Good.Jewel, 2, 1.2);
            }
        }

        /// <summary>
        /// Cosa compra e cosa vende un porto. Le provviste girano ovunque, e i trofei dei mostri trovano sempre un
        /// collezionista. Per il resto compra ciò che lavora, i materiali per crescere e ciò che la sua gente chiede, e vende ciò che produce.
        /// </summary>
        static void OpenMarket(Port port)
        {
            var own = new[] { port.makes?.good, port.turns?.to, port.step?.to };
            var building = Materials.BuildsWith(port);
            port.buys = Data.AllGoods.Select(id =>
                Data.Supplies.Contains(id) || Ammo.Is(id) || Data.Of(id).rare || port.turns?.from == id || port.step != null && port.step.from.Any(f => f.good == id) ||
                building.Contains(id) && !own.Contains(id) || port.demand.Contains(id)).ToArray();
            port.sells = Data.AllGoods.Select(id => Data.Supplies.Contains(id) || id == Good.Ball || Data.IsSold(id) && (port.makes?.good == id || port.turns?.to == id)).ToArray();
        }

        /// <summary>Ciò che un porto può imparare a fare come seconda lavorazione, oltre a quella con cui nasce.</summary>
        static readonly Step balls = new Step(Good.Ball, 48, (Good.Ingot, 1.0 / Ammo.BallsPerIngot)), guns = new Step(Good.Cannon, 0.5, (Good.Ingot, 4)), biscuits = new Step(Good.Biscuit, 3, (Good.Flour, 1));

        /// <summary>Le palle di cannone si possono fare ovunque arrivino lingotti, i cannoni solo dove c'è un cantiere, le gallette dove nasce la farina.</summary>
        static Step[] CraftsOf(Port port)
        {
            var list = new List<Step>();
            if (port.step != null) list.Add(port.step);
            list.Add(balls);
            if (port.shipyard && port.turns?.to != Good.Cannon) list.Add(guns);
            if (port.turns?.to == Good.Flour) list.Add(biscuits);
            return list.ToArray();
        }

        /// <summary>Cambia la seconda lavorazione di un porto, e con lei ciò che compra.</summary>
        internal static void Learn(Port port, Step step)
        {
            port.step = step;
            OpenMarket(port);
        }

        /// <summary>Segherie e miniere: assi e lingotti servono a tutti i miglioramenti, quindi la loro lavorazione è già aperta appena il porto è del giocatore.</summary>
        public static bool Ready(Port port) => port.native?.to is Good.Plank or Good.Ingot;
        internal static void Start(Port port)
        {
            if (port.owner == Owner.Player && Ready(port) && port.step?.to == port.native.to) port.levels[(int)WorksId.Step] = Math.Max(1, port.Level(WorksId.Step));
        }

        /// <summary>Un porto come si presenta in un certo mare.</summary>
        public static Port PortIn(Port model, SeaInfo sea)
        {
            var port = model.Copy();
            port.far = sea.number > 1;
            if (port.far) Farther(port);
            if (sea.rule == SeaRule.Dry)
            {
                var spring = port.makes?.good == Good.Water;
                port.prices.goods[Good.Water] = Data.WaterPrice * (spring ? 3 : 6);
                if (spring)
                {
                    port.makes = new Makes(Good.Water, 3);
                    port.specialty = "Ultima sorgente"; port.effect = "L'unica acqua dolce di questo mare, e ne esce poca";
                }
            }
            OpenMarket(port);
            port.crafts = CraftsOf(port);
            port.native = port.step;
            port.defence = new Defence(port.defence.level + sea.rise, port.defence.towers, port.defence.ships);
            port.shelf = Ammo.ShelfSize(port);
            port.income = M.Round(port.income * (1 + sea.rise / 10.0));
            port.chestSize = M.Round(port.chestSize * (1 + sea.rise / 10.0));
            return port;
        }

        /// <summary>Le merci che si possono comprare o produrre nei mari aperti.</summary>
        public static List<Good> GoodsIn(World world)
        {
            var far = world.seas.Any(s => s.open && s.Number > 1);
            return Data.CommonGoods.Where(id => far || !Data.IsFar(id)).ToList();
        }

        /// <summary>Le navi al servizio dell'ammiraglio stanno attorno a lui.</summary>
        public static bool InSuite(Ship ship, Ship boss) => ship.owner == Owner.Enemy && ship.guards == null && M.Distance(ship.home, boss.home) < 40;
    }
}
