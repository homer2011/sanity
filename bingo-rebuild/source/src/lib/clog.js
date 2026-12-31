// The unique items of every boss, for the item checklist in the Builder.
// They come from two places: the collection log page of the OSRS wiki, which has
// the exact in-game names, and the clan's own list (Builder > Items & EHB), which
// has the points and names like "Virtus Mask (Vard)".

import { normDrop, splitList } from './bingo.js'

const WIKI_URL =
  'https://oldschool.runescape.wiki/api.php?action=parse&page=Collection_log&prop=wikitext&format=json&formatversion=2&origin=*'

// Names the clan uses that don't look like the name of the collection log page.
const BOSS_ALIASES = {
  bandos: 'General Graardor',
  'kree arra': "Kree'arra",
  zilyana: 'Commander Zilyana',
  delve: 'Doom of Mokhaiotl',
  'perlous moons': 'Moons of Peril',
  'perilous moons': 'Moons of Peril',
  'sol heredit': 'Fortis Colosseum',
  'tzkal zuk': 'The Inferno',
  'tztok jad': 'The Fight Caves',
  'dagganoth kings': 'Dagannoth Kings',
  'demonic gorillas': "Glough's Experiments",
}

const normBoss = (name) =>
  (name || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/^ *the /, '')
    .trim()

// "Virtus Mask (Vard)" is the wiki's "Virtus mask", and "Torva Full Helm" its "Torva full helm (damaged)"
const looseName = (item) => normDrop(item).replace(/\([^)]*\)$/, '').replace(/[^a-z0-9]/g, '')

// [{ group: 'Bosses', name: 'Alchemical Hydra', items: ['Ikkle Hydra', ...] }]
export function parseCollectionLog(wikitext) {
  const pages = []
  let group = ''
  let page = null
  for (const line of wikitext.split('\n')) {
    const heading = line.match(/^(={2,3})\s*([^=].*?)\s*\1\s*$/)
    if (heading) {
      page = null
      if (heading[1].length === 2) group = heading[2]
      else pages.push((page = { group, name: heading[2], items: [] }))
    } else if (page) {
      for (const [, item] of line.matchAll(/\{\{plink[a-z]*\|([^|}]+)/gi)) {
        if (!page.items.includes(item.trim())) page.items.push(item.trim())
      }
    }
  }
  return pages.filter((p) => p.items.length > 0)
}

let request = null

// Downloaded once per visit. A failed download is tried again next time.
export function loadCollectionLog() {
  request ??= fetch(WIKI_URL)
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((body) => parseCollectionLog(body.parse.wikitext))
    .catch((e) => {
      request = null
      throw e
    })
  return request
}

// The collection log page of a boss as the clan calls it, or undefined.
export function findPage(pages, boss) {
  // Also by its own name, for when the wiki can't be reached
  return search(pages, BOSS_ALIASES[normBoss(boss)]) || search(pages, boss)
}

function search(pages, boss) {
  const name = normBoss(boss)
  if (name.length < 3) return undefined
  return (
    pages.find((p) => normBoss(p.name) === name) ||
    pages.find((p) => ` ${normBoss(p.name)}`.includes(` ${name}`)) ||
    pages.find((p) => ` ${name} `.includes(` ${normBoss(p.name)} `))
  )
}

// The pages for a tile, which can be for several bosses: "Duke + Vard", "Levi or Vard"
export function findPages(pages, bosses) {
  const found = (bosses || '').split(/[+&,/]| (?:or|and) /i).map((boss) => findPage(pages, boss))
  return [...new Set(found.filter(Boolean))]
}

// Every boss to choose from, with its items. `bossItems` is the clan's own list.
// Items: { name, points, onLog }. `points` is undefined when it isn't on the clan's list.
export function buildSources(pages, bossItems) {
  const sources = pages.map((p) => ({
    ...p,
    items: p.items.map((name) => ({ name, onLog: true })),
  }))
  for (const own of bossItems) {
    if (!own.bossName || !own.item) continue
    let source = findPage(sources, own.bossName)
    if (!source) {
      source = { group: 'Your own list', name: own.bossName, items: [] }
      sources.push(source)
    }
    const points = Number(own.itemPoints) || 0
    const same = source.items.find((i) => normDrop(i.name) === normDrop(own.item))
    const alike = source.items.find((i) => i.points === undefined && looseName(i.name) === looseName(own.item))
    if (same) same.points = points
    else if (alike) Object.assign(alike, { name: own.item.trim(), points })
    else source.items.push({ name: own.item.trim(), points, onLog: false })
  }
  return sources
}

// "Virtus Mask(Duke)" and "virtus mask (duke)" are the same tick
const tickName = (item) => normDrop(item).replace(/ /g, '')

export const hasItem = (text, name) => splitList(text).some((i) => tickName(i) === tickName(name))

// The comma-separated text with these items added or taken out. Other items stay as they are.
export function setItems(text, names, on) {
  const changed = new Set(names.map(tickName))
  const kept = splitList(text).filter((i) => !changed.has(tickName(i)))
  if (!on) return kept.join(', ')
  const present = splitList(text)
  return [...present, ...names.filter((n) => !hasItem(text, n))].join(', ')
}
