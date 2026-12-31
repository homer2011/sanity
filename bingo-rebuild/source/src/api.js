// API client for the Sanity Bingo backend.
// All endpoints are served from /api on the same origin.

const BASE = '/api'

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, options)
  if (!res.ok) {
    let message = `HTTP ${res.status}`
    try {
      const body = await res.json()
      message = body.error || message
    } catch {
      /* ignore non-JSON error bodies */
    }
    throw new Error(message)
  }
  return res.json()
}

const get = (path) => request(path)
const post = (path, body) =>
  request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

// --- Auth ---
// Discord login, the same one as the admin page. Council and roles with
// bingoAdmin = 1 in sanity2.roles may use the builder. The server checks this
// again on every change, so this only decides what the builder page shows.
export const getBuilderAccess = () => get('/bingo/access')
export const LOGIN_URL = '/auth/login?next=builder'
export const BOARD_LOGIN_URL = '/auth/login?next=board'
export const LOGOUT_URL = '/auth/logout'

// --- Events ---
export const getEvents = () => get('/bingo/events')
export const createEvent = (data) => post('/bingo/create_event', data)
export const updateEvent = (data) => post('/bingo/update_event', data)
export const fetchKc = (data) => post('/bingo/fetch_kc', data)

// --- Board ---
export const getBoard = (eventId) =>
  get(`/bingo/board${eventId ? `?event_id=${eventId}` : ''}`)
export const getBoardDetails = (eventId) => get(`/bingo/board_details/${eventId}`)
export const getBoardSettings = (eventId) => get(`/bingo/board_settings/${eventId}`)
// Code word per level: { 1: 'word', ... } for the Builder, and only the one of your
// own team's level for players
export const getCodewords = (eventId) => get(`/bingo/codewords?event_id=${eventId}`)
export const getMyCodeword = (eventId) => get(`/bingo/my_codeword?event_id=${eventId}`)
export const updateBoard = (data) => post('/bingo/update_board', data)
export const copyBoard = (data) => post('/bingo/copy_board', data)

// --- Teams ---
export const getTeams = (eventId) =>
  get(`/bingo/teams${eventId ? `?event_id=${eventId}` : ''}`)
export const getTeamMembers = (eventId) =>
  get(`/bingo/teammembers${eventId ? `?event_id=${eventId}` : ''}`)
export const addTeam = (data) => post('/bingo/add_team', data)
export const deleteTeam = (data) => post('/bingo/delete_team', data)
export const updateTeam = (data) => post('/bingo/update_team', data)
export const importTeams = (data) => post('/bingo/import_teams', data)
export const addTeamMember = (data) => post('/bingo/add_team_member', data)
export const removeTeamMember = (data) => post('/bingo/remove_team_member', data)
export const updateMemberRsn = (data) => post('/bingo/update_member_rsn', data)
export const uploadTeamImage = (teamId, file) => {
  const fd = new FormData()
  fd.append('team_id', teamId)
  fd.append('file', file)
  return request('/bingo/upload_team_image', {
    method: 'POST',
    body: fd,
  })
}

/** { team id: PNG as base64 }, without the teams that have a flag */
export const getTeamIcons = (eventId) => get(`/bingo/team_icons?event_id=${eventId}`)
export const saveTeamIcon = (data) => post('/bingo/save_team_icon', data)

// --- Draft ---
export const getDraft = (eventId) => get(`/bingo/draft?event_id=${eventId}`)
export const importSignups = (data) => post('/bingo/draft/import', data)
export const saveSignup = (data) => post('/bingo/draft/signup', data)
export const removeSignup = (data) => post('/bingo/draft/remove_signup', data)
export const moveDraftPlayer = (data) => post('/bingo/draft/move', data)
export const setDraftCaptain = (data) => post('/bingo/draft/captain', data)
export const setDraftPublic = (data) => post('/bingo/draft/public', data)

// --- Drops ---
export const getDrops = (eventId) =>
  get(`/bingo/drops${eventId ? `?event_id=${eventId}` : ''}`)
export const getDropNames = () => get('/bingo/drop_names')
export const massUpdateDropNames = (data) => post('/bingo/mass_update_drop_names', data)
export const syncDropNames = (data) => post('/bingo/sync_drop_names', data)
export const removeBingoFlag = (data) => post('/bingo/remove_bingo_flag', data)
export const getDropAssignments = (eventId) =>
  get(`/bingo/drop_assignments${eventId ? `?event_id=${eventId}` : ''}`)
export const assignDropToTile = (data) => post('/bingo/assign_drop_to_tile', data)
export const unassignDrop = (data) => post('/bingo/unassign_drop', data)

// --- Levels: drops approved to count despite being before the level unlocked ---
export const getLevelOverrides = (eventId) =>
  get(`/bingo/level_overrides?event_id=${eventId}`)
export const addLevelOverride = (data) => post('/bingo/add_level_override', data)
export const removeLevelOverride = (data) => post('/bingo/remove_level_override', data)

// --- Stats / KC ---
// KC gained during the bingo. Without an id: whichever bingo synced last.
export const getRsnKc = (eventId) =>
  get(`/getRSNkc${eventId ? `?event_id=${eventId}` : ''}`)
export const getBossEhb = (eventId) =>
  get(`/bingo/bossehb${eventId ? `?event_id=${eventId}` : ''}`)
export const updateBossEhb = (data) => post('/bingo/update_boss_ehb', data)
export const deleteBossEhb = (data) => post('/bingo/delete_boss_ehb', data)
export const massUpdateEhb = (eventId, data) => post(`/bingo/mass_update_ehb?event_id=${eventId}`, data)
export const getRaidItemValues = (eventId) =>
  get(`/bingo/raiditemvalues${eventId ? `?event_id=${eventId}` : ''}`)
export const getKcSnapshots = (eventId) =>
  get(`/bingo/kc_snapshots${eventId ? `?event_id=${eventId}` : ''}`)

// --- Builder / Config ---
// Every bingo has its own item points. Without an id: the list new bingos start with.
export const getBossItems = (eventId) =>
  get(`/bingo/bossitems${eventId ? `?event_id=${eventId}` : ''}`)
export const updateBossItem = (data) => post('/bingo/update_boss_item', data)
export const deleteBossItem = (data) => post('/bingo/delete_boss_item', data)
export const massUpdateItems = (eventId, data) =>
  post(`/bingo/mass_update_items?event_id=${eventId}`, data)
export const getTileItems = (eventId) =>
  get(`/bingo/tileitems${eventId ? `?event_id=${eventId}` : ''}`)
export const getBossImages = () => get('/bingo/boss_images')
export const updateBossImage = (data) => post('/bingo/update_boss_image', data)
export const deleteBossImage = (data) => post('/bingo/delete_boss_image', data)
export const getBossMapping = () => get('/bingo/boss_mapping')
export const saveBossMapping = (data) => post('/bingo/save_boss_mapping', data)
export const getRules = (eventId) => get(`/bingo/rules?event_id=${eventId}`)
export const saveRules = (data) => post('/bingo/save_rules', data)
export const getBossNames = () => get('/bingo/boss_names')
export const saveBossNames = (data) => post('/bingo/save_boss_names', data)
export const womTroubleshoot = (eventId) =>
  get(`/bingo/wom_troubleshoot${eventId ? `?event_id=${eventId}` : ''}`)
export const getWomCompetition = (eventId) => get(`/bingo/wom_competition?event_id=${eventId}`)
export const saveWomCompetition = (data) => post('/bingo/wom_competition', data)

// --- Users ---
export const getUsers = () => get('/users')
export const getAvatars = () => get('/discordProfileUrl')
export const getUsersList = () => get('/users/list')
export const getUsersRsns = () => get('/bingo/users_rsns')

// --- Overview ---
export const getOverview = (eventId) =>
  get(`/bingo/overview${eventId ? `?event_id=${eventId}` : ''}`)
