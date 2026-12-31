// One name per boss. The boss pictures, the item list, the EHB rates and the
// board tiles each had their own spelling ("Theatre of blood", "theatre_of_blood"),
// so the Builder listed the same boss up to three times. The bingo admins can link
// more names in the Builder (Items & EHB > Boss names).
// The same names are in flaskappfolder/boss_names.sql.

const BOSSES = [
  'Abyssal Sire', 'Alchemical Hydra', 'Amoxliatl', 'Araxxor', 'Artio', 'Barrows', 'Brutus', 'Bryophyta',
  'Callisto', 'Calvarion', 'Cerberus', 'Chambers of Xeric', 'Chambers of Xeric CM', 'Chaos Elemental',
  'Chaos Fanatic', 'Commander Zilyana', 'Corporeal Beast', 'Crazy Archaeologist', 'Dagannoth Kings',
  'Dagannoth Prime', 'Dagannoth Rex', 'Dagannoth Supreme', 'Delve', 'Demonic Gorillas',
  'Deranged Archaeologist', 'Duke Sucellus', 'General Graardor', 'Giant Mole', 'Grotesque Guardians',
  'Hespori', 'Kalphite Queen', 'King Black Dragon', 'Kraken', "Kree'arra", 'Kril Tsutsaroth', 'Mad Angel',
  'Maggot King', 'Mimic', 'Moons of Peril', 'Nex', 'Nightmare', 'Obor', 'Phantom Muspah',
  'Phosanis Nightmare', 'Sarachnis', 'Scorpia', 'Scurrius', 'Shellbane Gryphon', 'Skotizo', 'Sol Heredit',
  'Spindel', 'Theatre of Blood', 'Theatre of Blood HM', 'The Corrupted Gauntlet', 'The Fractured Archive',
  'The Gauntlet', 'The Hueycoatl', 'The Leviathan', 'Thermonuclear Smoke Devil', 'The Royal Titans',
  'The Whisperer', 'Tombs of Amascut', 'Tombs of Amascut Expert', 'Tormented Demons', 'Tzkal-Zuk',
  'TzTok-Jad', 'Vardorvis', 'Venenatis', "Vet'ion", 'Vorkath', 'Wilderness Bosses', 'Yama', 'Zulrah',
]

// Linked names, until the ones from the Builder are loaded or when they can't be.
// flaskApp.py starts the table with the same ones.
const START = [
  ['General Graardor', 'Bandos'],
  ['Barrows', 'Barrows Chests'],
  ['Chambers of Xeric CM', 'Chambers of Xeric Challenge Mode'],
  ['The Corrupted Gauntlet', 'Corrupted gaunlet'],
  ['Dagannoth Kings', 'Dagganoth Kings'],
  ['Delve', 'Doom of Mokhaiotl'],
  ['Duke Sucellus', 'Duke'],
  ['The Leviathan', 'Levi'],
  ['Moons of Peril', 'Lunar Chests'],
  ['Moons of Peril', 'Perilous Moons'],
  ['Moons of Peril', 'Perlous Moons'],
  ['Theatre of Blood HM', 'Theatre of Blood Hard Mode'],
  ['Vardorvis', 'Vard'],
  ['The Whisperer', 'Whisp'],
  ['Dagannoth Kings', 'Dagannoth Prime', 1],
  ['Dagannoth Kings', 'Dagannoth Rex', 1],
  ['Dagannoth Kings', 'Dagannoth Supreme', 1],
].map(([boss_name, other_name, is_group = 0]) => ({ boss_name, other_name, is_group }))

// "Kree arra", "Kree'arra" and "kreearra" are the same letters
const letters = (name) =>
  (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^the (?=.)/, '')
    .replace(/ /g, '')

const KNOWN = new Map(BOSSES.map((name) => [letters(name), name]))
let ours = new Map() // letters of any other name -> our name
let groups = new Map() // key of a group -> its bosses

// Other names (is_group 0) are the same boss. A group (is_group 1) is a name that
// counts for several bosses, which keep their own name.
export function setBossNames(links) {
  ours = new Map(
    links
      .filter((l) => !Number(l.is_group))
      .map((l) => [letters(l.other_name), KNOWN.get(letters(l.boss_name)) || l.boss_name.trim()]),
  )
  groups = new Map()
  for (const l of links) {
    if (!Number(l.is_group)) continue
    const key = bossKey(l.boss_name)
    groups.set(key, [...(groups.get(key) || []), l.other_name])
  }
}

// The clan's name for a boss. Names that aren't a known boss ("Duke + Vard",
// "Slayer bosses") stay as they were typed, but "new_boss" becomes "New Boss".
export function bossName(name) {
  const typed = (name || '').trim()
  const known = ours.get(letters(typed)) || KNOWN.get(letters(typed))
  if (known) return known
  return /^[a-z0-9]+(_[a-z0-9]+)+$/.test(typed)
    ? typed.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    : typed
}

// The same for every spelling of a boss, to compare two names.
export const bossKey = (name) => letters(bossName(name))

// Every boss once, in alphabetical order. For names we don't know, the first spelling stays.
export function uniqueBosses(names) {
  const found = new Map()
  for (const name of names) {
    const key = bossKey(name)
    if (key && !found.has(key)) found.set(key, bossName(name))
  }
  return [...found.values()].sort((a, b) => a.localeCompare(b, 'en'))
}

// The groups a boss is in, by key
export const groupsOf = (name) =>
  [...groups].filter(([, bosses]) => bosses.some((b) => bossKey(b) === bossKey(name))).map(([key]) => key)

// The WiseOldMan bosses whose kills count for a tile. `mapping` is the Boss Mapping
// of the Builder, `metrics` are all WiseOldMan names. Looks for the name itself, then
// a group, then the parts of a name for two bosses ("Levi or Vard").
export function tileMetrics(name, mapping, metrics) {
  const own = (n) => {
    const key = bossKey(n)
    const mapped = mapping.filter((m) => bossKey(m.boss_name) === key).map((m) => m.wom_metric)
    return mapped.length ? mapped : metrics.filter((m) => bossKey(m) === key)
  }
  const group = groups.get(bossKey(name)) || []
  let found = [...own(name), ...group.flatMap(own)]
  if (!found.length) found = (name || '').split(/[+&,/]| (?:or|and) /i).slice(0, 10).flatMap((part) => [
    ...own(part),
    ...(groups.get(bossKey(part)) || []).flatMap(own),
  ])
  return [...new Set(found)]
}

// The text boxes in the Builder: one line per boss, "our name = other name, other name"
export function namesToText(links, isGroup) {
  const lines = new Map()
  for (const l of links) {
    if (Boolean(Number(l.is_group)) !== isGroup) continue
    lines.set(l.boss_name, [...(lines.get(l.boss_name) || []), l.other_name])
  }
  return [...lines].map(([boss, others]) => `${boss} = ${others.join(', ')}`).join('\n')
}

export function textToNames(text, isGroup) {
  return text
    .split('\n')
    .filter((line) => line.trim())
    .flatMap((line) => {
      const at = line.indexOf('=')
      const boss_name = line.slice(0, at).trim()
      const others = line.slice(at + 1).split(',').map((s) => s.trim()).filter(Boolean)
      if (at < 0 || !boss_name || !others.length) {
        throw new Error(`This line needs a name, = and at least one other name: "${line.trim()}"`)
      }
      return others.map((other_name) => ({ boss_name, other_name, is_group: isGroup ? 1 : 0 }))
    })
}

setBossNames(START)
