// The tiny picture next to a player's rank in the game's chat. An icon here is { width, height, data },
// with the colours as canvas has them: red, green, blue and alpha of each pixel.

// What fits in the chat. The same sizes are in flaskApp.py and in the RuneLite plugin.
export const ICON_WIDTH = 19
export const ICON_HEIGHT = 13

// Teams without an icon get a flag in their colour, in the order of their id. The plugin draws the same one.
const TEAM_COLOURS = ['#22a7c0', '#c98a0c', '#e8587a', '#8a72ee', '#4fa35c', '#b9653c']
export const teamColour = (index) => TEAM_COLOURS[index % TEAM_COLOURS.length]

export const PARTYHAT_COLOURS = {
  Red: '#d8201c',
  Yellow: '#e8d01c',
  Green: '#1cb424',
  Blue: '#2440e8',
  Purple: '#a01cc8',
  White: '#e4e4e4',
  Pink: '#f07cc0',
  Orange: '#ee7a14',
  Black: '#3a3a3a',
}

const EDGE = [1, 1, 1] // the game doesn't draw pure black
const WOOD = [0xb0, 0x8d, 0x57]

// "#" is the dark edge, L, M and D the light, normal and dark shade of the colour, "|" wood
const FLAG = [
  '###........',
  '#|#########',
  '#|#LLLLLLL#',
  '#|#LLLLLLL#',
  '#|#MMMMMMM#',
  '#|#MMMMMMM#',
  '#|#MMMMMMM#',
  '#|#MMMMMMM#',
  '#|#########',
  '#|#........',
  '#|#........',
  '#|#........',
  '###........',
]
const PARTYHAT = [
  '.#...#...#...#.',
  '#L#.#L#.#L#.#M#',
  '#L##LL##LM##MM#',
  '#LL#LLLLMM#MMM#',
  '#LLLLLMMMMMMMD#',
  '#LLLMMMMMMMMMD#',
  '.#LMMMMMMMMMD#.',
  '.#LMMMMMMMMDD#.',
  '.#LMMMMMMMMDD#.',
  '..#LMMMMMMDD#..',
  '...#########...',
]

const emptyIcon = (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) })

const isSolid = (image, x, y) =>
  x >= 0 && y >= 0 && x < image.width && y < image.height && image.data[(y * image.width + x) * 4 + 3] >= 128

function setPixel(image, x, y, colour) {
  image.data.set([...colour, 255], (y * image.width + x) * 4)
}

function draw(rows, colour) {
  const normal = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16))
  const shades = {
    '#': EDGE,
    '|': WOOD,
    L: normal.map((v) => Math.min(255, Math.trunc(v / 0.7))),
    M: normal,
    D: normal.map((v) => Math.trunc(v * 0.7)),
  }
  const icon = emptyIcon(rows[0].length, rows.length)
  rows.forEach((row, y) =>
    [...row].forEach((shade, x) => {
      if (shades[shade]) setPixel(icon, x, y, shades[shade])
    }),
  )
  return icon
}

export const flag = (colour) => draw(FLAG, colour)
export const partyhat = (colour) => draw(PARTYHAT, colour)

export const fits = (image) => image.width <= ICON_WIDTH && image.height <= ICON_HEIGHT

/** Without the empty pixels around it, or null when it is all empty */
function crop(image) {
  let [left, top, right, bottom] = [image.width, image.height, -1, -1]
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      if (!isSolid(image, x, y)) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = y
    }
  }
  return right < 0 ? null : { left, top, width: right - left + 1, height: bottom - top + 1 }
}

/** Makes a picture fit in the chat. Every new pixel is the average of the ones it replaces, and is see-through
    or not, because half see-through doesn't exist there. Null when the picture is empty. */
export function shrink(image, withEdge) {
  const part = crop(image)
  if (!part) return null
  const edge = withEdge ? 1 : 0
  const scale = Math.min((ICON_WIDTH - 2 * edge) / part.width, (ICON_HEIGHT - 2 * edge) / part.height, 1)
  const width = Math.max(1, Math.round(part.width * scale))
  const height = Math.max(1, Math.round(part.height * scale))
  const icon = emptyIcon(width + 2 * edge, height + 2 * edge)
  const stepX = part.width / width
  const stepY = part.height / height

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0]
      let alpha = 0
      let area = 0
      for (let sy = Math.floor(y * stepY); sy < Math.min(part.height, (y + 1) * stepY); sy++) {
        const rowPart = Math.min(sy + 1, (y + 1) * stepY) - Math.max(sy, y * stepY)
        for (let sx = Math.floor(x * stepX); sx < Math.min(part.width, (x + 1) * stepX); sx++) {
          const covered = rowPart * (Math.min(sx + 1, (x + 1) * stepX) - Math.max(sx, x * stepX))
          const i = ((part.top + sy) * image.width + part.left + sx) * 4
          const weight = covered * image.data[i + 3]
          sum.forEach((_, c) => (sum[c] += weight * image.data[i + c]))
          alpha += weight
          area += covered
        }
      }
      if (alpha / area >= 127.5) setPixel(icon, x + edge, y + edge, sum.map((v) => Math.round(v / alpha)))
    }
  }
  return edge ? addEdge(icon) : icon
}

/** A dark line around it, so it stands out on both the light and the dark chat */
function addEdge(icon) {
  const edged = emptyIcon(icon.width, icon.height)
  for (let y = 0; y < icon.height; y++) {
    for (let x = 0; x < icon.width; x++) {
      if (isSolid(icon, x, y)) {
        const i = (y * icon.width + x) * 4
        setPixel(edged, x, y, icon.data.slice(i, i + 3))
      } else if (isSolid(icon, x - 1, y) || isSolid(icon, x + 1, y) || isSolid(icon, x, y - 1) || isSolid(icon, x, y + 1)) {
        setPixel(edged, x, y, EDGE)
      }
    }
  }
  return edged
}

// ---------- in the browser ----------

const MAX_SOURCE = 1024

/** The pixels of a file or an <img>. Bigger pictures are first made smaller by the browser, or it takes too long. */
export async function readPixels(source) {
  const bitmap = await createImageBitmap(source)
  const scale = Math.min(1, MAX_SOURCE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.imageSmoothingQuality = 'high'
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return context.getImageData(0, 0, canvas.width, canvas.height)
}

const PNG = 'data:image/png;base64,'

/** For an <img> */
export function toUrl(icon) {
  const canvas = document.createElement('canvas')
  canvas.width = icon.width
  canvas.height = icon.height
  canvas.getContext('2d').putImageData(new ImageData(icon.data, icon.width, icon.height), 0, 0)
  return canvas.toDataURL('image/png')
}

/** The server keeps only the part after "base64," */
export const toBase64 = (icon) => toUrl(icon).slice(PNG.length)
export const fromBase64 = (base64) => PNG + base64
