// The main site. The bingo site has the same menu and look.
// With FOR_EVERYONE false only addresses with ?new=1 get it, and all others the old look.
const MAIN = '/'
const FOR_EVERYONE = true

const KEY = 'sanity_new_look'
function cameFromNewSite() {
  const asked = new URLSearchParams(window.location.search).get('new')
  try {
    if (asked != null) sessionStorage.setItem(KEY, asked)
    return sessionStorage.getItem(KEY) === '1'
  } catch {
    return asked === '1'
  }
}

export const NEW_LOOK = FOR_EVERYONE || cameFromNewSite()
export const mainSite = (page) => `${MAIN}#${page}`

if (NEW_LOOK) {
  document.documentElement.classList.add('nl')
  const fonts = document.createElement('link')
  fonts.rel = 'stylesheet'
  fonts.href =
    'https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Big+Shoulders+Display:wght@700;800;900&display=swap'
  document.head.append(fonts)
}
