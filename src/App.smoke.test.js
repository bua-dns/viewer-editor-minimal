// @vitest-environment jsdom
//
// Characterization test of App.vue (composition-root extraction, phase 1.2; merged in bb3fd92): mounts the whole app and pins
// the top-level flows that live in the composition root. Assertions check requests, rendered text
// and form state, never class-based layout, so the extraction phases can move code without
// touching this file. Offline scenarios import JSON files and must send no request; online
// scenarios run against a Strapi stub that records every request (see stubStrapi below).
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { chooseFile, installDomStubs } from '../test/helpers/domStubs'

const hierarchyFile = {
  data: [
    { title: 'Eiche', region: 'Brandenburg', site: 'Lebus', scan: '' },
    { title: 'Kiefer', region: 'Brandenburg', site: 'Lebus', scan: '' },
    { title: 'Linde', region: 'Brandenburg', site: 'Oderberg', scan: '' },
    { title: 'Buche', region: 'Sachsen', site: 'Dresden', scan: '' },
  ],
  config: {
    fields: {
      title: { type: 'normal' },
      region: { type: 'normal' },
      site: { type: 'normal' },
    },
    itemLabelField: 'title',
    hierarchyFields: ['region', 'site'],
  },
}

const flatFile = {
  data: [
    { title: 'Eiche', scan: '' },
    { title: 'Kiefer', scan: '' },
    { title: 'Linde', scan: '' },
  ],
  config: { fields: { title: { type: 'normal' } }, itemLabelField: 'title' },
}

let restoreDom
let fetchMock
let wrapper

async function mountApp() {
  // Stores keep module-level state: every test starts from a fresh module graph.
  vi.resetModules()
  const { default: App } = await import('./App.vue')
  wrapper = mount(App, {
    attachTo: document.body,
    global: { stubs: { WikidataAutosuggestInput: true } },
  })
  await flushPromises()
  return wrapper
}

function jsonFile(payload, name) {
  return new File([JSON.stringify(payload)], name, { type: 'application/json' })
}

async function importFile(payload, name) {
  chooseFile(wrapper.find('input[type="file"]').element, jsonFile(payload, name))
  await vi.waitFor(async () => {
    await flushPromises()
    if (!wrapper.text().includes(name) && !wrapper.find('[role="alert"]').exists()) {
      throw new Error('import not finished')
    }
  })
}

function cards() {
  return wrapper.findAll('.item-card')
}

function cardCaptions() {
  return cards().map((card) => card.find('.card-caption span').text())
}

function cardByCaption(caption) {
  return cards().find((card) => card.find('.card-caption span').text() === caption)
}

async function openFirstCategory() {
  await wrapper.findAll('.hierarchy-level1-box')[0].trigger('click')
  await flushPromises()
}

// A change that keeps the card in place, so there is something to download or discard.
async function suspendCard(caption) {
  const toggle = cardByCaption(caption).find('input[type="checkbox"]')
  toggle.element.checked = true
  await toggle.trigger('change')
  await flushPromises()
}

function downloadButton() {
  return wrapper.findAll('button').find((button) => button.text().includes('herunterladen'))
}

// Clicks the download button and returns the parsed JSON that would be saved.
async function downloadJson() {
  let blob = null
  URL.createObjectURL = vi.fn((nextBlob) => {
    blob = nextBlob
    return 'blob:download'
  })
  URL.revokeObjectURL = vi.fn()
  const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  try {
    await downloadButton().trigger('click')
    await flushPromises()
  } finally {
    clickSpy.mockRestore()
  }
  return JSON.parse(await blob.text())
}

function alerts() {
  return wrapper.findAll('[role="alert"]').map((node) => node.text())
}

beforeEach(() => {
  restoreDom = installDomStubs()
  fetchMock = vi.fn(async () => {
    throw new Error('unexpected request')
  })
  globalThis.fetch = fetchMock
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  restoreDom()
  document.body.innerHTML = ''
})

// The first mount transforms the whole app (~3.5 s alone, more while the other test files run in
// parallel); the following mounts reuse the transformed modules.
const COLD_FIRST_MOUNT_TIMEOUT_MS = 20_000

describe('App.vue offline', () => {
  test('mounting sends no request and starts without data', async () => {
    await mountApp()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(cards()).toHaveLength(0)
  }, COLD_FIRST_MOUNT_TIMEOUT_MS)

  test('a JSON file with two hierarchy fields opens in the hierarchy view', async () => {
    await mountApp()
    await importFile(hierarchyFile, 'woods.json')

    const boxes = wrapper.findAll('.hierarchy-level1-box')
    expect(boxes.map((box) => box.text())).toEqual(['Brandenburg3', 'Sachsen1'])

    await boxes[0].trigger('click')
    await flushPromises()
    // The first level-2 group (Lebus) opens by itself.
    expect(cardCaptions()).toEqual(['Eiche', 'Kiefer'])
  })

  test('downloading under a timestamped name keeps the open category', async () => {
    await mountApp()
    await importFile(hierarchyFile, 'woods.json')
    await openFirstCategory()
    expect(cardCaptions()).toEqual(['Eiche', 'Kiefer'])
    await suspendCard('Kiefer')

    URL.createObjectURL = vi.fn(() => 'blob:download')
    URL.revokeObjectURL = vi.fn()
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    try {
      const downloadButton = wrapper.findAll('button').find((button) => button.text().includes('herunterladen'))
      await downloadButton.trigger('click')
      await flushPromises()
    } finally {
      clickSpy.mockRestore()
    }

    expect(wrapper.text()).toContain('woods-edited-')
    expect(cardCaptions()).toEqual(['Eiche', 'Kiefer'])
  })

  test('discarding changes keeps the open category', async () => {
    await mountApp()
    await importFile(hierarchyFile, 'woods.json')
    await openFirstCategory()
    await suspendCard('Kiefer')

    const resetButton = wrapper.findAll('button').find((button) => button.text() === 'Reset')
    await resetButton.trigger('click')
    await flushPromises()

    expect(globalThis.confirm).toHaveBeenCalled()
    expect(cardCaptions()).toEqual(['Eiche', 'Kiefer'])
    expect(cardByCaption('Kiefer').find('input[type="checkbox"]').element.checked).toBe(false)
  })

  test('importing a file with the same name again closes the open category', async () => {
    await mountApp()
    await importFile(hierarchyFile, 'woods.json')
    await openFirstCategory()
    expect(cardCaptions()).toEqual(['Eiche', 'Kiefer'])

    await importFile(hierarchyFile, 'woods.json')

    expect(wrapper.findAll('.hierarchy-level1-box')).toHaveLength(2)
    expect(cards()).toHaveLength(0)
  })

  test('an import with an invalid config shows the error and keeps the loaded data (plan 0.1)', async () => {
    await mountApp()
    await importFile(flatFile, 'woods.json')
    expect(cardCaptions()).toEqual(['Eiche', 'Kiefer', 'Linde'])

    await importFile({ data: [{ title: 'X' }], config: { fields: 'broken' } }, 'broken.json')

    expect(alerts().join(' ')).toContain('config.fields')
    expect(cardCaptions()).toEqual(['Eiche', 'Kiefer', 'Linde'])
  })

  test('suspending the last item keeps it suspended (plan 0.4)', async () => {
    await mountApp()
    await importFile(flatFile, 'woods.json')

    await cards()[2].trigger('click')
    await flushPromises()
    const sidebarToggle = wrapper.find('#sidebar-suspend-editing')
    sidebarToggle.element.checked = true
    await sidebarToggle.trigger('change')
    await flushPromises()

    expect(wrapper.find('#sidebar-suspend-editing').element.checked).toBe(true)
    expect(cards()[2].find('input[type="checkbox"]').element.checked).toBe(true)
  })

  test('selecting a suspended item resumes it', async () => {
    await mountApp()
    await importFile({ ...flatFile, suspendedItems: [1] }, 'woods.json')
    // Suspended items are sorted to the end of the list.
    expect(cardCaptions()).toEqual(['Eiche', 'Linde', 'Kiefer'])
    expect(cardByCaption('Kiefer').find('input[type="checkbox"]').element.checked).toBe(true)

    await cardByCaption('Kiefer').trigger('click')
    await flushPromises()

    expect(cardByCaption('Kiefer').find('input[type="checkbox"]').element.checked).toBe(false)
  })

  test('closing the page asks only when something would be lost', async () => {
    await mountApp()
    await importFile(flatFile, 'woods.json')

    const clean = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(clean)
    expect(clean.defaultPrevented).toBe(false)

    await cards()[0].find('input[type="checkbox"]').setValue(true)
    const dirty = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(dirty)
    expect(dirty.defaultPrevented).toBe(true)
  })

  test('the sidebar navigates, widens, opens the scan and closes on Escape (scenario 14)', async () => {
    await mountApp()
    const scanFile = {
      ...flatFile,
      data: flatFile.data.map((item, index) => ({ ...item, scan: `https://img.example.org/${index}.jpg` })),
    }
    await importFile(scanFile, 'woods.json')

    await cardByCaption('Eiche').trigger('click')
    await flushPromises()
    const counter = () => wrapper.find('aside .scan-nav-index').text().replace(/\s+/g, ' ')
    expect(counter()).toBe('Scan 1 / 3')
    await wrapper.find('aside button[aria-label="Naechstes Item"]').trigger('click')
    await flushPromises()
    expect(counter()).toBe('Scan 2 / 3')
    await wrapper.find('aside button[aria-label="Vorheriges Item"]').trigger('click')
    await flushPromises()
    expect(counter()).toBe('Scan 1 / 3')

    // Full width hides the list body; the sidebar stays.
    await wrapper.find('aside button[aria-label="Editierbereich auf volle Breite erweitern"]').trigger('click')
    await flushPromises()
    expect(cards()).toHaveLength(0)
    expect(wrapper.find('#sidebar-suspend-editing').exists()).toBe(true)

    await wrapper.find('aside img[alt="Scan Vorschau"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('img[alt="Scan gross"]').attributes('src')).toBe('https://img.example.org/0.jpg')
    await buttonByText('Schliessen', 'Close').trigger('click')
    await flushPromises()
    expect(wrapper.find('img[alt="Scan gross"]').exists()).toBe(false)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(wrapper.find('#sidebar-suspend-editing').exists()).toBe(false)
    // Closing the sidebar leaves the full-width mode, so the list is back.
    expect(cardCaptions()).toEqual(['Eiche', 'Kiefer', 'Linde'])
  })

  test('without data: configure two fields, apply, create an item and download it (scenario 11)', async () => {
    await mountApp()
    await wrapper.find('#tab-configuration').trigger('click')
    await flushPromises()
    for (const name of ['title', 'note']) {
      await wrapper.find('input[placeholder="Feldname (z. B. bemerkung)"]').setValue(name)
      await buttonByText('Hinzufuegen').trigger('click')
      await flushPromises()
    }
    await buttonByText('Konfiguration anwenden').trigger('click')
    await flushPromises()

    await wrapper.find('#tab-edit').trigger('click')
    await flushPromises()
    await buttonByText('New item', 'Neues Item').trigger('click')
    await flushPromises()
    await wrapper.find('#field-title').setValue('Ahorn')
    await flushPromises()

    const payload = await downloadJson()
    expect(payload.data).toEqual([expect.objectContaining({ title: 'Ahorn' })])
    expect(Object.keys(payload.config.fields)).toEqual(['title', 'note'])
  })

  test('offline viewer settings mark the data dirty and go into the download (scenario 12)', async () => {
    await mountApp()
    await importFile(flatFile, 'woods.json')
    // Reset follows the changed state; the download is active with any loaded data.
    expect(buttonByText('Reset').attributes('disabled')).toBeDefined()
    expect(downloadButton().attributes('disabled')).toBeUndefined()

    await wrapper.find('#tab-database-connection').trigger('click')
    await flushPromises()
    await wrapper.find('.viewer-settings-form input[type="text"]').setValue('#123456')
    await buttonByText('Apply to data source').trigger('click')
    await flushPromises()

    expect(buttonByText('Reset').attributes('disabled')).toBeUndefined()
    const payload = await downloadJson()
    expect(payload.config.primaryColor).toBe('#123456')
  })

  test('the Info tab renders its text when opened', async () => {
    await mountApp()
    await wrapper.find('#tab-info').trigger('click')
    await vi.waitFor(async () => {
      await flushPromises()
      if (!wrapper.find('.info-panel').exists()) throw new Error('Info panel not loaded yet')
    })
    expect(wrapper.find('.info-panel h1').text().length).toBeGreaterThan(0)
  })
})

// --- Online -----------------------------------------------------------------------------------

const profile = { label: 'Test', baseUrl: 'https://cms.example.org', configPath: '/api/viewer-setting' }
const onlineSettings = {
  version: 1,
  itemsPath: '/api/items',
  hierarchyFields: [],
  fields: { title: { type: 'normal', order: 0 }, description: { type: 'text', order: 1 } },
  itemLabelField: 'title',
}
const serverItems = [
  { id: 1, documentId: 'doc-oak', title: 'Eiche', description: 'Stieleiche' },
  { id: 2, documentId: 'doc-pine', title: 'Kiefer', description: 'Waldkiefer' },
]

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

// Full URLs of all requests of the current test, for assertions on the query string.
let requestUrls = []

/** A Strapi stub routed by "METHOD /path" (query ignored); records every request. */
function stubStrapi({ settings = onlineSettings, items = serverItems, wording = undefined } = {}) {
  const requests = []
  requestUrls = []
  const routes = {
    'GET /api/users/me': () => jsonResponse({ id: 7, username: 'editor' }),
    'GET /api/viewer-setting': () => jsonResponse({ data: { settings, wording } }),
    'PUT /api/viewer-setting': (body) => jsonResponse({ data: { settings: body.data.settings, wording } }),
    'GET /api/items': () =>
      jsonResponse({ data: items, meta: { pagination: { page: 1, pageCount: 1, total: items.length } } }),
    'GET /api/items/doc-pine': () => jsonResponse({ data: serverItems[1] }),
    'PUT /api/items/doc-pine': () => jsonResponse({ data: { ...serverItems[1], title: 'Waldkiefer' } }),
  }
  fetchMock.mockImplementation(async (url, init = {}) => {
    const method = (init.method || 'GET').toUpperCase()
    const { pathname } = new URL(String(url))
    requestUrls.push(decodeURIComponent(String(url)))
    requests.push({ method, pathname, body: init.body ? JSON.parse(init.body) : null })
    const route = routes[`${method} ${pathname}`]
    if (!route) return jsonResponse({ error: { message: `no stub for ${method} ${pathname}` } }, 404)
    return route(requests.at(-1).body)
  })
  return requests
}

function startOnlineSession() {
  localStorage.setItem('viewerEditor.connectionProfile.v1', JSON.stringify(profile))
  localStorage.setItem('viewerEditor.appMode.v1', 'online')
  localStorage.setItem('viewerEditor.authToken.v1', 'jwt-test')
}

async function waitForCaptions(expected) {
  await vi.waitFor(async () => {
    await flushPromises()
    expect(cardCaptionsOrRows()).toEqual(expected)
  })
}

// Without a scan field the list shows rows instead of cards.
function cardCaptionsOrRows() {
  const captions = cardCaptions()
  if (captions.length) return captions
  return wrapper.findAll('.item-list-caption').map((node) => node.text())
}

// The wording file is not loaded here (main.js does that), so labels are the inline fallbacks,
// which are German in App.vue and English in some components. Accept either.
function buttonByText(...texts) {
  return wrapper.findAll('button').find((button) => texts.includes(button.text()))
}

describe('App.vue online', () => {
  test('an online session loads the settings, then the items', async () => {
    const requests = stubStrapi()
    startOnlineSession()
    await mountApp()
    await waitForCaptions(['Eiche', 'Kiefer'])

    const paths = requests.map((request) => `${request.method} ${request.pathname}`)
    expect(paths.indexOf('GET /api/viewer-setting')).toBeLessThan(paths.indexOf('GET /api/items'))
  })

  test('saving sends one PUT with only the changed field', async () => {
    const requests = stubStrapi()
    await openOnlineAndRenamePine()
    await buttonByText('Änderungen speichern', 'Save changes').trigger('click')
    await vi.waitFor(async () => {
      await flushPromises()
      expect(requests.some((request) => request.method === 'PUT')).toBe(true)
    })

    const puts = requests.filter((request) => request.method === 'PUT')
    expect(puts).toEqual([{ method: 'PUT', pathname: '/api/items/doc-pine', body: { data: { title: 'Waldkiefer' } } }])
  })

  test('logging out with a pending change asks first; cancelling keeps the change (plan 0.2)', async () => {
    stubStrapi()
    await openOnlineAndRenamePine()

    await buttonByText('Abmelden', 'Logout').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alertdialog"]').exists()).toBe(true)
    await discardDialogButton('Abbrechen', 'Cancel').trigger('click')
    await flushPromises()

    expect(wrapper.find('[role="alertdialog"]').exists()).toBe(false)
    expect(globalThis.confirm).not.toHaveBeenCalled()
    expect(buttonByText('Abmelden', 'Logout')).toBeTruthy()
    expect(wrapper.find('#field-title').element.value).toBe('Waldkiefer')

    const unload = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(unload)
    expect(unload.defaultPrevented).toBe(true)
  })
})

describe('App.vue online data source', () => {
  test('Configuration only loads the settings but no items; switching it off loads them (scenario 4)', async () => {
    const requests = stubStrapi()
    startOnlineSession()
    localStorage.setItem('viewerEditor.onlineConfigOnly.v1', 'true')
    await mountApp()
    await vi.waitFor(async () => {
      await flushPromises()
      expect(requests.some((request) => request.pathname === '/api/viewer-setting')).toBe(true)
    })
    expect(requests.some((request) => request.pathname === '/api/items')).toBe(false)
    expect(cardCaptionsOrRows()).toEqual([])

    const toggle = wrapper.find('.online-config-only-toggle input')
    toggle.element.checked = false
    await toggle.trigger('change')
    await waitForCaptions(['Eiche', 'Kiefer'])
  })

  test('switching offline asks, then clears the online wording, items and pending changes (scenario 6)', async () => {
    stubStrapi({ wording: { appTitle: { de: 'Online-Titel', en: 'Online title' } } })
    await openOnlineAndRenamePine()
    expect(wrapper.find('h1').text()).toBe('Online-Titel')

    await buttonByText('Offline').trigger('click')
    await flushPromises()
    await discardDialogButton('Discard changes').trigger('click')
    await flushPromises()

    expect(wrapper.find('h1').text()).toBe('Viewer Editor')
    // The online items and the discarded edit leave the list; going online again loads the server
    // state with nothing pending.
    expect(cardCaptionsOrRows()).toEqual([])
    await buttonByText('Online').trigger('click')
    await waitForCaptions(['Eiche', 'Kiefer'])
    expect(wrapper.find('h1').text()).toBe('Online-Titel')
    expect(buttonByText('Änderungen speichern', 'Save changes').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[role="alertdialog"]').exists()).toBe(false)
  })

  test('online viewer settings are written with one PUT that keeps itemsPath (scenario 12)', async () => {
    const requests = stubStrapi()
    startOnlineSession()
    await mountApp()
    await waitForCaptions(['Eiche', 'Kiefer'])

    await wrapper.find('#tab-database-connection').trigger('click')
    await flushPromises()
    await wrapper.find('.viewer-settings-form input[type="text"]').setValue('#123456')
    await buttonByText('Apply to data source').trigger('click')
    await vi.waitFor(async () => {
      await flushPromises()
      expect(requests.some((request) => request.method === 'PUT')).toBe(true)
    })

    const puts = requests.filter((request) => request.method === 'PUT')
    expect(puts).toHaveLength(1)
    expect(puts[0].pathname).toBe('/api/viewer-setting')
    expect(puts[0].body.data.settings).toMatchObject({ itemsPath: '/api/items', primaryColor: '#123456' })
  })
})

describe('App.vue online hierarchy', () => {
  const hierarchySettings = {
    ...onlineSettings,
    hierarchyFields: ['region', 'site'],
    firstLevelStaticList: ['Brandenburg', 'Sachsen'],
    fields: { ...onlineSettings.fields, region: { type: 'normal' }, site: { type: 'normal' } },
  }
  const brandenburgItems = [
    { id: 1, documentId: 'doc-oak', title: 'Eiche', region: 'Brandenburg', site: 'Lebus' },
    { id: 2, documentId: 'doc-pine', title: 'Kiefer', region: 'Brandenburg', site: 'Lebus' },
    { id: 3, documentId: 'doc-lime', title: 'Linde', region: 'Brandenburg', site: 'Oderberg' },
  ]

  test('a level-1 box loads its items with an equality filter and opens the first group (scenario 5)', async () => {
    stubStrapi({ settings: hierarchySettings, items: brandenburgItems })
    startOnlineSession()
    await mountApp()
    await vi.waitFor(async () => {
      await flushPromises()
      expect(wrapper.findAll('.hierarchy-level1-box').length).toBe(2)
    })
    // With a hierarchy only the boxes load; no item request yet.
    expect(requestUrls.some((url) => url.includes('/api/items'))).toBe(false)

    await openFirstCategory()
    await waitForCaptions(['Eiche', 'Kiefer'])

    const itemRequests = requestUrls.filter((url) => url.includes('/api/items'))
    expect(itemRequests.length).toBeGreaterThan(0)
    expect(itemRequests.every((url) => url.includes('filters[region][$eq]=Brandenburg'))).toBe(true)
  })
})

// The confirmation modal asked before unsaved online changes are discarded (plan 0.2).
function discardDialogButton(...texts) {
  return wrapper.find('[role="alertdialog"]').findAll('button').find((button) => texts.includes(button.text()))
}

// Logs in with the stubbed Strapi and leaves one pending change: Kiefer renamed to Waldkiefer.
async function openOnlineAndRenamePine() {
  startOnlineSession()
  await mountApp()
  await waitForCaptions(['Eiche', 'Kiefer'])
  await selectByCaption('Kiefer')
  await wrapper.find('#field-title').setValue('Waldkiefer')
}

async function selectByCaption(caption) {
  const target = cardByCaption(caption) || wrapper.findAll('[role="button"]').find((node) => node.text().includes(caption))
  await target.trigger('click')
  await flushPromises()
}
