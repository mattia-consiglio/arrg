using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    public sealed class LoadedGame
    {
        public SavedGame game;
        /// <summary>Quando è stata salvata, in millisecondi dal 1970.</summary>
        public double at;
    }

    /// <summary>
    /// La partita come testo. È lo stesso formato del gioco nel browser, versione 6: le partite passano da uno all'altro.
    /// I nomi scritti qui restano per sempre, anche se nel codice cambiano: da loro dipendono le partite già cominciate.
    /// </summary>
    public static class SaveText
    {
        /// <summary>Da aumentare quando cambia il formato, insieme a una conversione dal precedente.</summary>
        public const int Version = 6;
        const string Kind = "arrg2";
        /// <summary>Una vita illeggibile torna piena: il gioco la limita al massimo della nave.</summary>
        const double Full = 1e9;

        static readonly string[] goods =
        {
            "food", "water", "rum", "cane", "wood", "iron", "grain", "flour", "biscuit", "plank", "ingot", "cannon", "ration", "cotton", "cloth",
            "nugget", "bullion", "jewel", "scrap", "bound", "ball", "claw", "tooth", "ink", "glow", "lamp", "scale", "heart", "moon", "salt", "bone",
        };
        static readonly string[] gears = { "hull", "guns", "sails", "armour" }, works = { "store", "work", "step", "tower" }, workshops = { "wood", "iron", "both" };
        static readonly string[] posts = { "follow", "guard", "escort" }, delivers = { "auto", "store", "sell", "keep" }, owners = { "player", "enemy" };
        static readonly string[] categories = { "boss", "flagship", "cargo", "bomb", "ward", "tower" };

        /// <summary>Anche i mostri, per una battaglia in corso.</summary>
        static readonly string[] fighters = Enum.GetNames(typeof(Category)).Select(n => n.ToLowerInvariant()).ToArray();

        // --- Scrittura ---

        public static string Write(SavedGame game, double now) => Later(game, now)();

        /// <summary>Divide il lavoro in due: ciò che può cambiare si legge subito, il testo lo compone chi chiama la funzione, anche su un altro filo.</summary>
        public static Func<string> Later(SavedGame game, double now)
        {
            var body = Body(game, now);
            return () =>
            {
                var seas = body["seas"].Items;
                for (var i = 0; i < seas.Count; i++) seas[i].fields["explored"] = Json.Of(Pack(game.seas[i].explored));
                return Json.Map(("kind", Json.Of(Kind)), ("save", body)).ToString();
            };
        }

        static Json Numbers(string[] names, Func<int, double> value) => Json.Map(names.Select((name, i) => (name, Json.Of(value(i)))).ToArray());
        static Json Cargo(Goods g) => Numbers(goods, i => g.v[i]);
        static Json Points(StatPoints p) => Json.Map(("life", Json.Of(p.life)), ("attack", Json.Of(p.attack)), ("hold", Json.Of(p.hold)));
        static Json Place(Post p) => Json.Map(("kind", Json.Of(posts[(int)p.kind])), ("id", Json.Of(p.id)));

        static Json StopOf(Stop s)
        {
            var json = Json.Map(("portId", Json.Of(s.portId)), ("deliver", Json.Of(delivers[(int)s.deliver])), ("load", s.load == null ? Json.Null : Json.Of(goods[(int)s.load.Value])),
                ("via", Json.List(s.via.Select(p => Json.Map(("x", Json.Of(p.x)), ("z", Json.Of(p.z)))))));
            if (s.collect) json.fields["collect"] = Json.Of(true);
            if (s.least > 0) json.fields["least"] = Json.Of(s.least);
            if (s.dose > 0) json.fields["dose"] = Json.Of(s.dose);
            if (s.dark) json.fields["dark"] = Json.Of(true);
            return json;
        }

        static Json Id(Good? good) => good == null ? Json.Null : Json.Of(goods[(int)good.Value]);
        static Json Names(IEnumerable<string> names) => Json.List(names.Select(Json.Of));
        static Json LogOf(MissionLog log)
        {
            var json = Json.Map(("met", Names(log.met)), ("claimed", Names(log.claimed)), ("counts", Json.Map(log.counts.Select(c => (c.Key, Json.Of(c.Value))).ToArray())), ("known", Names(log.known)), ("seen", Names(log.seen)), ("told", Names(log.told)));
            if (log.taken != null) json.fields["taken"] = Names(log.taken);
            return json;
        }

        static Json PlayerOf(SavedPlayer p)
        {
            var json = Json.Map(("x", Json.Of(p.x)), ("z", Json.Of(p.z)), ("heading", Json.Of(p.heading)), ("hp", Json.Of(p.hp)), ("gold", Json.Of(p.gold)), ("level", Json.Of(p.level)), ("xp", Json.Of(p.xp)),
                ("points", Points(p.points)), ("gear", Numbers(gears, i => p.gear[i])), ("cargo", Cargo(p.cargo)), ("mood", Json.Of(p.mood)), ("freeRespec", Json.Of(p.freeRespec)), ("dockPort", Json.Maybe(p.dockPort)));
            if (p.goal is Pt to) json.fields["goal"] = Json.Map(("x", Json.Of(to.x)), ("z", Json.Of(to.z)));
            if (p.via.Count > 0) json.fields["via"] = Json.List(p.via.Select(v => Json.Map(("x", Json.Of(v.x)), ("z", Json.Of(v.z)))));
            if (p.goalPort != null) json.fields["goalPort"] = Json.Of(p.goalPort.Value);
            if (p.prefers != null) json.fields["prefers"] = Id(p.prefers);
            if (p.quota != null) json.fields["quota"] = Json.Of(p.quota.Value);
            return json;
        }

        static Json PortOf(SavedPort q)
        {
            var json = Json.Map(("id", Json.Of(q.id)), ("owner", Json.Of(owners[(int)q.owner])), ("chest", Json.Of(q.chest)), ("stock", Cargo(q.stock)), ("levels", Numbers(works, i => q.levels[i])),
                ("share", Json.Of(q.share)), ("truceUntil", Json.Of(q.truceUntil)), ("workshop", q.workshop == null ? Json.Null : Json.Of(workshops[(int)q.workshop.Value])),
                ("garrison", Json.Map(("ward", Json.Of(q.garrison.ward)), ("bomb", Json.Of(q.garrison.bomb)), ("level", Json.Of(q.garrison.level)), ("losses", Json.Of(q.garrison.losses)))));
            if (q.craft != null) json.fields["craft"] = Id(q.craft);
            if (q.refit != null) json.fields["refit"] = Json.Of(q.refit.Value);
            if (q.halted > 0) json.fields["halted"] = Json.Of(q.halted);
            if (q.shelf != null) json.fields["shelf"] = Json.Of(q.shelf.Value);
            if (q.goal != null) json.fields["goal"] = Json.Of(q.goal.Value);
            if (q.made != null) json.fields["made"] = Cargo(q.made);
            return json;
        }

        static Json BattleOf(SavedBattle b) => Json.Map(("reload", Json.Of(b.reload)), ("dash", Json.Of(b.dash)), ("speed", Json.Of(b.speed)), ("chasing", Json.Of(b.chasing)),
            ("foes", Json.List(b.foes.Select(f =>
            {
                var json = Json.Map(("category", Json.Of(f.category.ToString().ToLowerInvariant())), ("level", Json.Of(f.level)), ("x", Json.Of(f.x)), ("z", Json.Of(f.z)), ("heading", Json.Of(f.heading)), ("hp", Json.Of(f.hp)),
                    ("speed", Json.Of(f.speed)), ("reload", Json.Of(f.reload)), ("aggro", Json.Of(f.aggro)), ("dash", Json.Of(f.dash)), ("homeX", Json.Of(f.homeX)), ("homeZ", Json.Of(f.homeZ)), ("roam", Json.Of(f.roam)),
                    ("fierce", Json.Of(f.fierce)), ("brawler", Json.Of(f.brawler)), ("chasing", Json.Of(f.chasing)), ("hunts", Json.Of(f.hunts)), ("hunted", Json.Of(f.hunted)));
                if (f.guards != null) json.fields["guards"] = Json.Of(f.guards.Value);
                if (f.duel is Duel d)
                    json.fields["duel"] = Json.Map(("x", Json.Of(d.origin.x)), ("z", Json.Of(d.origin.z)), ("leash", Json.Of(d.leash)), ("hp", Json.Of(d.hp)), ("stance", Json.Of((int)d.stance)),
                        ("fled", Json.Of(d.fled)), ("left", Json.Of(d.left)), ("memory", Json.Of(d.memory)));
                return json;
            }))));

        static SavedBattle BattleOf(Json b) => b["foes"].Items.Count == 0 ? null : new SavedBattle
        {
            reload = b["reload"].Number(), dash = b["dash"].Number(), speed = b["speed"].Number(), chasing = b["chasing"].Flag,
            foes = b["foes"].Items.Where(f => Index(fighters, f["category"].text, -1) >= 0).Select(f => new SavedFoe
            {
                category = (Category)Index(fighters, f["category"].text, 0), level = Math.Max(1, f["level"].Int(1)), x = f["x"].Number(), z = f["z"].Number(), heading = f["heading"].Number(), hp = f["hp"].Number(1),
                speed = f["speed"].Number(), reload = f["reload"].Number(), aggro = f["aggro"].Number(), dash = f["dash"].Number(), homeX = f["homeX"].Number(), homeZ = f["homeZ"].Number(), roam = f["roam"].Number(),
                fierce = f["fierce"].Flag, brawler = f["brawler"].Flag, chasing = f["chasing"].Flag, hunts = f["hunts"].Flag, hunted = f["hunted"].Flag, guards = f["guards"].number == null ? (int?)null : f["guards"].Int(),
                duel = f["duel"]["leash"].number == null ? null : DuelOf(f["duel"]),
            }).ToList(),
        };

        static Duel DuelOf(Json d) => new Duel
        {
            origin = new Pt(d["x"].Number(), d["z"].Number()), leash = d["leash"].Number(), hp = d["hp"].Number(), stance = (Stance)Math.Max(0, Math.Min(4, d["stance"].Int())),
            fled = d["fled"].Flag, left = d["left"].Number(), memory = d["memory"].Number(),
        };

        static Stall StallOf(Json s, Json kept)
        {
            var v = s.Items;
            return v.Count < 4 ? new Stall() : new Stall { bought = Math.Max(0, v[0].Number()), sold = Math.Max(0, v[1].Number()), spill = Math.Max(0, Math.Min(1, v[2].Number())), anger = Math.Max(0, v[3].Number()), kept = kept.IsNull ? new Goods() : Cargo(kept) };
        }

        static Json WarshipOf(SavedWarship s)
        {
            var json = Json.Map(("x", Json.Of(s.x)), ("z", Json.Of(s.z)), ("heading", Json.Of(s.heading)), ("hp", Json.Of(s.hp)), ("level", Json.Of(s.level)), ("points", Points(s.points)),
                ("category", Json.Of(categories[(int)s.category])), ("post", Place(s.post)));
            if (s.cargo != null) json.fields["cargo"] = Cargo(s.cargo);
            return json;
        }

        static Json Body(SavedGame g, double now)
        {
            var p = g.player;
            var t = g.tally;
            var json = Json.Map(
                ("version", Json.Of(Version)), ("opened", Json.Of(0)), ("at", Json.Of(now)), ("map", Json.Of((double)g.map)), ("isles", Json.Of(g.isles)), ("time", Json.Of(g.time)),
                ("tally", Json.Map(("seconds", Json.Of(t.seconds)), ("sunk", Json.Of(t.sunk)), ("beasts", Json.Of(t.beasts)), ("conquered", Json.Of(t.conquered)), ("lost", Json.Of(t.lost)))),
                ("seas", Json.List(g.seas.Select(s => Json.Map(("number", Json.Of(s.number)), ("map", Json.Of((double)s.map)), ("generated", Json.Of(s.generated)), ("beaten", Json.Of(s.beaten)), ("isles", Json.Of(s.isles)), ("plan", s.plan == null ? Json.Null : Json.Of(s.plan)),
                    ("lairs", Json.List(s.lairs.Select(v => Json.Of(v)))), ("dens", Json.List(s.dens.Select(v => Json.Of(v)))), ("explored", Json.Null))))),
                ("armed", Json.Of(g.armed)), ("story", Json.Of(g.story)), ("player", PlayerOf(p)), ("ports", Json.List(g.ports.Select(PortOf))),
                ("missions", g.missions == null ? Json.Null : LogOf(g.missions)),
                ("contacts", Json.List(g.contacts.Select(c => Json.Map(("id", Json.Of(c.id)), ("trust", Json.Of(c.contact.trust)), ("bought", Json.Of(c.contact.bought)), ("sold", Json.Of(c.contact.sold)), ("friend", Json.Of(c.contact.friend)), ("welcome", Json.Of(c.welcome)), ("stall", Json.List(new[] { c.stall.bought, c.stall.sold, c.stall.spill, c.stall.anger }.Select(v => Json.Of(v)))), ("kept", Cargo(c.stall.kept)))))),
                ("guards", Json.List(g.guards.Select(s =>
                {
                    var json = Json.Map(("x", Json.Of(s.x)), ("z", Json.Of(s.z)), ("port", Json.Of(s.port)));
                    if (s.hp != null) json.fields["hp"] = Json.Of(s.hp.Value);
                    if (s.left != null) json.fields["left"] = Json.Of(s.left.Value);
                    return json;
                }))),
                ("fleet", Json.List(g.fleet.Select(WarshipOf))),
                ("routes", Json.List(g.routes.Select(r => Json.Map(("stops", Json.List(r.stops.Select(StopOf))), ("next", Json.Of(r.next)), ("earned", Json.Of(r.earned)), ("renew", Json.Of(r.renew)), ("losses", Json.Of(r.losses)),
                    ("selling", Json.Of(r.selling)), ("fresh", r.fresh == null ? Json.Null : Cargo(r.fresh)), ("level", Json.Of(r.level)), ("ship", r.ship == null ? Json.Null : Json.Map(("x", Json.Of(r.ship.x)), ("z", Json.Of(r.ship.z)), ("heading", Json.Of(r.ship.heading)), ("hp", Json.Of(r.ship.hp)),
                        ("level", Json.Of(r.ship.level)), ("points", Points(Data.PointsFor(Category.Cargo, r.ship.level))), ("gear", Numbers(gears, i => r.ship.gear[i])), ("cargo", Cargo(r.ship.cargo)), ("gold", Json.Of(r.ship.gold)))))))));
            if (g.escorting is int lead && lead >= 0) json.fields["escorting"] = Json.Of(lead);
            if (g.laid.Count > 0)
                json.fields["laid"] = Json.List(g.laid.Select(l =>
                {
                    var one = Json.Map(("category", Json.Of(categories[(int)l.category])), ("level", Json.Of(l.level)), ("port", Json.Of(l.portId)), ("route", Json.Of(l.route)), ("gear", Numbers(gears, i => l.gear[i])));
                    if (l.post != null) one.fields["post"] = Place(l.post);
                    return one;
                }));
            if (g.ledger != null)
            {
                Json Side(SortedDictionary<string, double> book) => Json.Map(book.Select(b => (b.Key, Json.Of(b.Value))).ToArray());
                json.fields["ledger"] = Json.Map(("since", Json.Of(g.ledger.since)), ("got", Side(g.ledger.got)), ("spent", Side(g.ledger.spent)));
            }
            if (g.battle != null) json.fields["battle"] = BattleOf(g.battle);
            if (g.study != null)
                json.fields["study"] = Json.Map(("points", Json.Of(g.study.points)), ("reached", Json.Of(g.study.reached)), ("granted", Json.Of(g.study.granted)), ("hounds", Json.Of(g.study.hounds)), ("forging", Json.Of(g.study.forging)), ("restock", Json.Of(g.study.restock)), ("vanish", Json.Of(g.study.vanish)), ("stand", Json.Of(g.study.stand)), ("levels", Json.Map(g.study.levels.Select(l => (l.Key, Json.Of(l.Value))).ToArray())));
            if (g.wreck.Count > 0)
                json.fields["wreck"] = Json.List(g.wreck.Select(b => Json.Map(("x", Json.Of(b.x)), ("z", Json.Of(b.z)), ("life", Json.Of(b.life)), ("gold", Json.Of(b.gold)), ("good", Id(b.good)), ("amount", Json.Of(b.amount)), ("lesson", Json.Of(b.lesson)))));
            return json;
        }

        // --- Lettura ---

        /// <summary>Legge una partita, oppure dice perché non va bene. Un valore rovinato si sostituisce: non deve costare la partita.</summary>
        public static LoadedGame Read(string text, out string problem)
        {
            problem = "Questo file non è una partita di Arrg";
            try
            {
                var json = Json.Parse(text);
                if (json["kind"].text != Kind) return null;
                var save = json["save"];
                var version = save["version"].Int();
                if (version > Version) { problem = "Questa partita viene da una versione più recente: aggiorna il gioco"; return null; }
                if (version < 6) { problem = "Questa partita è molto vecchia: aprila una volta nel gioco sul browser e salvala di nuovo"; return null; }
                problem = "Il file della partita è rovinato";
                var game = Game(save);
                if (game == null) return null;
                problem = null;
                return new LoadedGame { game = game, at = save["at"].Number() };
            }
            catch (FormatException) { return null; }
        }

        static int Index(string[] names, string name, int fallback) { var i = Array.IndexOf(names, name); return i < 0 ? fallback : i; }
        static Goods Cargo(Json json) { var g = new Goods(); for (var i = 0; i < goods.Length; i++) g.v[i] = Math.Max(0, json[goods[i]].Number()); return g; }
        static int[] Levels(string[] names, Json json, int[] fallback) => names.Select((name, i) => Math.Max(0, json[name].Int(fallback[i]))).ToArray();
        static StatPoints Points(Json json, Category category, int level) =>
            json.IsNull ? Data.PointsFor(category, level) : new StatPoints(json["life"].Int(), json["attack"].Int(), json["hold"].Int());

        static Good? GoodOf(Json json) { var i = json.text == null ? -1 : Array.IndexOf(goods, json.text); return i < 0 ? (Good?)null : (Good)i; }
        static List<string> Texts(Json json) => json.Items.Select(i => i.text).Where(t => t != null).ToList();
        static MissionLog LogOf(Json json)
        {
            if (json.IsNull) return null;
            var log = new MissionLog { met = Texts(json["met"]), claimed = Texts(json["claimed"]), known = Texts(json["known"]), taken = json["taken"].IsNull ? null : Texts(json["taken"]), seen = Texts(json["seen"]), told = Texts(json["told"]) };
            foreach (var pair in json["counts"].fields ?? new Dictionary<string, Json>()) log.counts[pair.Key] = pair.Value.Int();
            return log;
        }

        static SavedGame Game(Json save)
        {
            var p = save["player"];
            if (p["x"].number == null || p["z"].number == null || p["level"].Int() < 1 || save["map"].number == null) return null;
            var t = save["tally"];
            var game = new SavedGame
            {
                map = (long)save["map"].Number(), isles = Math.Max(1, Math.Min(Island.NewestRules, save["isles"].Int(1))), time = save["time"].Number(),
                tally = new Tally { seconds = t["seconds"].Number(), sunk = t["sunk"].Int(), beasts = t["beasts"].Int(), conquered = t["conquered"].Int(), lost = t["lost"].Int() },
                player = new SavedPlayer
                {
                    x = p["x"].Number(), z = p["z"].Number(), heading = p["heading"].Number(), hp = p["hp"].Number(Full), gold = p["gold"].Number(), level = p["level"].Int(), xp = p["xp"].Number(),
                    points = Points(p["points"], Category.Flagship, p["level"].Int()), gear = Levels(gears, p["gear"], new int[4]), cargo = Cargo(p["cargo"]), mood = p["mood"].Number(Data.StartingMood),
                    freeRespec = p["freeRespec"].Flag, dockPort = p["dockPort"].number == null ? (int?)null : p["dockPort"].Int(),
                    goal = p["goal"]["x"].number is double gx && p["goal"]["z"].number is double gz ? new Pt(gx, gz) : (Pt?)null,
                    goalPort = p["goalPort"].number == null ? (int?)null : p["goalPort"].Int(),
                    via = p["via"].Items.Where(v => v["x"].number != null && v["z"].number != null).Select(v => new Pt(v["x"].Number(), v["z"].Number())).ToList(),
                    prefers = GoodOf(p["prefers"]), quota = p["quota"].number,
                },
                seas = save["seas"].Items.Select(s => new SavedSea
                {
                    number = s["number"].Int(), map = (long)s["map"].Number(), generated = s["generated"].Flag, beaten = s["beaten"].Flag, isles = Math.Max(0, Math.Min(Island.NewestRules, s["isles"].Int(0))), plan = s["plan"].text,
                    lairs = s["lairs"].Items.Select(l => l.Number()).ToArray(), dens = s["dens"].Items.Select(l => l.Number()).ToArray(), explored = Unpack(s["explored"].text), owed = s["owed"].Number(),
                }).ToList(),
            };
            game.armed = save["armed"].Flag;
            game.missions = LogOf(save["missions"]);
            var s_ = save["study"];
            if (!s_.IsNull)
            {
                game.study = new Study { points = Math.Max(0, s_["points"].Number()), reached = Math.Max(1, s_["reached"].Int(1)), granted = s_["granted"].Flag, hounds = s_["hounds"].IsNull || s_["hounds"].Flag, forging = s_["forging"].IsNull || s_["forging"].Flag, restock = Math.Max(0, s_["restock"].Number()), vanish = Math.Max(0, s_["vanish"].Number()), stand = Math.Max(0, s_["stand"].Number()) };
                foreach (var pair in s_["levels"].fields ?? new Dictionary<string, Json>()) game.study.levels[pair.Key] = Math.Max(0, pair.Value.Int());
            }
            foreach (var c in save["contacts"].Items)
                game.contacts.Add(new SavedContact { id = c["id"].Int(), welcome = c["welcome"].Number(1), stall = StallOf(c["stall"], c["kept"]), contact = new Contact { trust = c["trust"].Number(), bought = c["bought"].Number(), sold = c["sold"].Number(), friend = c["friend"].Flag } });
            foreach (var q in save["ports"].Items)
            {
                var g = q["garrison"];
                game.ports.Add(new SavedPort
                {
                    id = q["id"].Int(), owner = q["owner"].text == "enemy" ? Owner.Enemy : Owner.Player, chest = q["chest"].Number(), stock = Cargo(q["stock"]), levels = Levels(works, q["levels"], new[] { 1, 1, 0, 0 }),
                    share = q["share"].Number(1), truceUntil = q["truceUntil"].Number(), garrison = new Garrison { ward = g["ward"].Int(), bomb = g["bomb"].Int(), level = Math.Max(1, g["level"].Int(1)), losses = g["losses"].Int() },
                    craft = GoodOf(q["craft"]), refit = q["refit"].number, halted = q["halted"].number ?? 0, shelf = q["shelf"].number, goal = q["goal"].number, made = q["made"].IsNull ? null : Cargo(q["made"]),
                    workshop = Array.IndexOf(workshops, q["workshop"].text) is var w && w >= 0 ? (WorkshopId)w : (WorkshopId?)null,
                });
            }
            foreach (var r in save["routes"].Items)
            {
                var stops = r["stops"].Items.Select(s => new Stop(s["portId"].Int(), GoodOf(s["load"]))
                {
                    deliver = (Deliver)Index(delivers, s["deliver"].text, 0), collect = s["collect"].Flag, least = s["least"].Int(), dose = Math.Max(0, s["dose"].Number()), dark = s["dark"].Flag,
                    via = s["via"].Items.Select(v => new Pt(v["x"].Number(), v["z"].Number())).ToList(),
                }).ToList();
                if (stops.Count == 0) return null;
                var ship = r["ship"];
                game.routes.Add(new SavedRoute
                {
                    stops = stops, next = Math.Max(0, Math.Min(stops.Count - 1, r["next"].Int())), earned = r["earned"].Number(), renew = r["renew"].Flag, losses = r["losses"].Int(), selling = r["selling"].Flag, fresh = r["fresh"].IsNull ? null : Cargo(r["fresh"]),
                    level = Math.Max(1, r["level"].Int(Math.Max(1, ship["level"].Int(1)))),
                    ship = ship.IsNull ? null : new SavedTrader
                    {
                        x = ship["x"].Number(), z = ship["z"].Number(), heading = ship["heading"].Number(), hp = ship["hp"].Number(Full), gold = ship["gold"].Number(), level = Math.Max(1, ship["level"].Int(1)),
                        gear = Levels(gears, ship["gear"], new int[4]), cargo = Cargo(ship["cargo"]),
                    },
                });
            }
            game.story = save["story"].Flag;
            game.battle = BattleOf(save["battle"]);
            game.escorting = save["escorting"].number == null ? (int?)null : save["escorting"].Int();
            foreach (var s in save["fleet"].Items)
            {
                var category = (Category)Index(categories, s["category"].text, (int)Category.Ward);
                var level = Math.Max(1, s["level"].Int(1));
                game.fleet.Add(new SavedWarship
                {
                    x = s["x"].Number(), z = s["z"].Number(), heading = s["heading"].Number(), hp = s["hp"].Number(Full), level = level, points = Points(s["points"], category, level), category = category, cargo = s["cargo"].IsNull ? null : Cargo(s["cargo"]),
                    post = new Post((PostKind)Index(posts, s["post"]["kind"].text, 0), s["post"]["id"].Int()),
                });
            }
            if (!save["ledger"].IsNull)
            {
                game.ledger = new Ledger { since = save["ledger"]["since"].Number() };
                foreach (var (side, book) in new[] { ("got", game.ledger.got), ("spent", game.ledger.spent) })
                    if (save["ledger"][side].fields != null) foreach (var one in save["ledger"][side].fields) book[one.Key] = Math.Max(0, one.Value.Number());
            }
            foreach (var l in save["laid"].Items)
                game.laid.Add(new SavedLaid
                {
                    category = (Category)Index(categories, l["category"].text, (int)Category.Ward), level = Math.Max(1, l["level"].Int(1)), portId = l["port"].Int(), route = l["route"].Int(-1), gear = Levels(gears, l["gear"], new int[4]),
                    post = l["post"].IsNull ? null : new Post((PostKind)Index(posts, l["post"]["kind"].text, 0), l["post"]["id"].Int()),
                });
            foreach (var b in save["wreck"].Items)
                game.wreck.Add(new Barrel { own = true, x = b["x"].Number(), z = b["z"].Number(), life = b["life"].Number(), gold = b["gold"].Number(), good = GoodOf(b["good"]), amount = b["amount"].Number(), lesson = b["lesson"].Flag });
            foreach (var s in save["guards"].Items) game.guards.Add(new SavedGuard { x = s["x"].Number(), z = s["z"].Number(), port = s["port"].Int(), hp = s["hp"].number, left = s["left"].number });
            return game.ports.Exists(q => q.owner == Owner.Player) && game.seas.Count > 0 ? game : null;
        }

        /// <summary>Le caselle esplorate, otto per carattere.</summary>
        static string Pack(byte[] cells)
        {
            var bytes = new byte[(cells.Length + 7) / 8];
            for (var i = 0; i < cells.Length; i++) bytes[i >> 3] |= (byte)(cells[i] << (i & 7));
            return Convert.ToBase64String(bytes);
        }

        static byte[] Unpack(string text)
        {
            var bytes = Convert.FromBase64String(text ?? "");
            var cells = new byte[Arrg.Regole.Game.SeaCells * Arrg.Regole.Game.SeaCells];
            for (var i = 0; i < cells.Length && i >> 3 < bytes.Length; i++) cells[i] = (byte)(bytes[i >> 3] >> (i & 7) & 1);
            return cells;
        }
    }
}
