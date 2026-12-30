// The icons of the clan ranks in the game, as the OSRS wiki names them. The pictures are loaded from the wiki.
const NAMES =
  'Achiever,Adamant,Adept,Administrator,Admiral,Adventurer,Air,Anchor,Apothecary,Archer,Armadylean,Artillery,' +
  'Artisan,Asgarnian,Assassin,Assistant,Astral,Athlete,Attacker,Bandit,Bandosian,Barbarian,Battlemage,Beast,' +
  'Berserker,Blisterwood,Blood,Blue,Bob,Body,Brassican,Brawler,Brigadier,Brigand,Bronze,Bruiser,Bulwark,Burglar,' +
  'Burnt,Cadet,Captain,Carry,Champion,Chaos,Cleric,Collector,Colonel,Commander,Competitor,Completionist,Constructor,' +
  'Cook,Coordinator,Corporal,Cosmic,Councillor,Crafter,Crew,Crusader,Cutpurse,Death,Defender,Defiler,Deputy owner,' +
  'Destroyer,Diamond,Diseased,Doctor,Dogsbody,Dragon,Dragonstone,Druid,Duellist,Earth,Elite,Emerald,Enforcer,Epic,' +
  'Executive,Expert,Explorer,Farmer,Feeder,Fighter,Fire,Firemaker,Firestarter,Fisher,Fletcher,Forager,Fremennik,' +
  'Gamer,Gatherer,General,Gnome Child,Gnome Elder,Goblin,Gold,Goon,Green,Grey,Guardian,Guest,Guthixian,Harpoon,' +
  'Healer,Hellcat,Helper,Herbologist,Hero,Hoarder,Holy,Hunter,Ignitor,Illusionist,Imp,Infantry,Inquisitor,Iron,Jade,' +
  'Justiciar,Kandarin,Karamjan,Kharidian,Kitten,Knight,Labourer,Law,Leader,Learner,Legacy,Legend,Legionnaire,' +
  'Lieutenant,Looter,Lumberjack,Magic,Magician,Major,Maple,Marshal,Master,Maxed,Mediator,Medic,Mentor,Merchant,Mind,' +
  'Miner,Minion,Misthalinian,Mithril,Moderator,Monarch,Morytanian,Mystic,Myth,Natural,Nature,Necromancer,Ninja,' +
  'Noble,Novice,Nurse,Oak,Officer,Onyx,Opal,Oracle,Orange,Owner,Page,Paladin,Pawn,Pilgrim,Pine,Pink,Prefect,Priest,' +
  'Private,Prodigy,Proselyte,Prospector,Protector,Pure,Purple,Pyromancer,Quester,Racer,Raider,Ranger,Record-chaser,' +
  'Recruit,Recruiter,Red,Red Topaz,Rogue,Ruby,Rune,Runecrafter,Sage,Sapphire,Saradominist,Saviour,Scavenger,Scholar,' +
  'Scourge,Scout,Scribe,Seer,Senator,Sentry,Serenist,Sergeant,Shaman,Sheriff,Short Green Guy,Skiller,Skulled,Slayer,' +
  'Smiter,Smith,Smuggler,Sniper,Soul,Specialist,Speed-Runner,Spellcaster,Squire,Staff,Steel,Strider,Striker,' +
  'Summoner,Superior,Supervisor,Teacher,Templar,Therapist,Thief,Tirannian,Trialist,Trickster,TzKal,TzTok,Unholy,' +
  'Vagrant,Vanguard,Walker,Wanderer,Warden,Warlock,Warrior,Water,Wild,Willow,Wily,Wintumber,Witch,Wizard,Worker,' +
  'Wrath,Xerician,Yellow,Yew,Zamorakian,Zarosian,Zealot,Zenyte'

export const CLAN_ICONS = NAMES.split(',')

export const clanIconUrl = (name) =>
  `https://oldschool.runescape.wiki/images/Clan_icon_-_${encodeURIComponent(name.replaceAll(' ', '_'))}.png`
