import { computed, watch } from 'vue'
import { resolveItemsPathFromSettings } from '../services/strapiApi'
import { createRequestSequence } from '../domain/requestSequence'

/**
 * The online data source: opening it when an online session starts (settings, then the items unless
 * `Configuration only`), closing it when the session ends, and replacing the loaded items with a
 * level-1 group, the hits of a collection-wide search or nothing.
 *
 * Dependencies are injected so it runs without a mounted component:
 * - `session`: refs `appMode`, `hasOnlineSession`, `sessionUserId`, `onlineConfigOnly`,
 *   `connectionProfile`, `token`, `isOnlineSession`, `primaryCollection`, `secondaryCollections`
 * - `settingsStore`, `itemsStore`: the online settings and items stores (actions take the connection)
 * - `discardPendingChanges({ reason })`: drops the pending online changes; `reason` is
 *   `bucket-switch`, `search`, `teardown` or `reinit`
 * - `appConfig`: `setOnlineWording`, `clearOnlineWording`, `setDataSourceViewerSettings`,
 *   `clearDataSourceViewerSettings`
 * - `userConfig`: `applyImportedConfigPayload`, `applyUserConfigToRawItems`, `initializeUserConfig`
 * - `viewerData`: `rawItems`, `searchQuery`, `importFileName`, `initializeFromJsonArray`
 * - `initializeReplacements(replacements)`
 * - callbacks: `confirmDiscard(reason) → Promise<boolean>`, `clearSelection()`, `hierarchy`
 *   (`hasSelectedLevel1`, `selectedLevel1`, `expandInitial()`, `resetSelection()`),
 *   `loadStructuredFieldKeys()`, and the data-source hooks `onSettingsLoaded(result)`,
 *   `onConfigApplied()`, `onDataSourceClosed()` (derivation rules, secondary collections)
 */
export function useOnlineSession({
  session,
  settingsStore,
  itemsStore,
  discardPendingChanges,
  appConfig,
  userConfig,
  viewerData,
  initializeReplacements,
  confirmDiscard,
  clearSelection,
  hierarchy,
  loadStructuredFieldKeys,
  onSettingsLoaded,
  onConfigApplied,
  onDataSourceClosed,
}) {
  const { rawItems, searchQuery, importFileName, initializeFromJsonArray } = viewerData
  const { applyImportedConfigPayload, applyUserConfigToRawItems, initializeUserConfig } = userConfig
  // Loads that replace the online items (data source, level-1 group): only the latest may write.
  const onlineItemsLoads = createRequestSequence()

  const isOnlineItemsLoading = computed(
    () => session.isOnlineSession.value && itemsStore.itemsStatus.value === 'loading',
  )

  function onlineConnection() {
    return { profile: session.connectionProfile.value, token: session.token.value || '' }
  }

  // Replaces the loaded online items with what `loadItems(settings)` returns (a level-1 group, the
  // hits of a search, or nothing). Resolves to that result; `ok` is false when nothing was loaded.
  // `discardReason` (`bucket-switch` or `search`) is what the user is asked about when changes are pending.
  async function replaceOnlineItems(loadItems, discardReason) {
    const onlineSettings = settingsStore.settings
    if (!session.connectionProfile.value) return { ok: false }
    if (!onlineSettings.value || typeof onlineSettings.value !== 'object') return { ok: false }
    // Replacing the items drops the pending item changes.
    if (!(await confirmDiscard(discardReason))) return { ok: false }
    clearSelection()

    const isCurrent = onlineItemsLoads.start()
    const result = await loadItems(onlineSettings.value, isCurrent)
    // A group clicked later, a newer search or a reload of the data source has taken over meanwhile.
    if (!isCurrent()) return { ok: false }
    if (!result.ok) return result

    initializeFromJsonArray(result.items, `online:${result.itemsPath}`)
    discardPendingChanges({ reason: discardReason })

    const applyResult = applyImportedConfigPayload(onlineSettings.value)
    if (!applyResult.ok) {
      settingsStore.markOnlineSettingsInvalid(applyResult.error)
      return { ok: false }
    }

    applyUserConfigToRawItems(rawItems.value)
    return result
  }

  // Loads the items of one level-1 group from the server. Returns false when nothing was loaded.
  async function loadHierarchyBucket(normalizedLevel1Value) {
    const loadGroup = (settings, isCurrent) =>
      itemsStore.fetchOnlineItemsForHierarchyLevel1({
        settings,
        ...onlineConnection(),
        level1Value: normalizedLevel1Value,
        isCurrent,
      })
    const result = await replaceOnlineItems(loadGroup, 'bucket-switch')
    return result.ok
  }

  async function runOnlineSearch(query) {
    const searchHits = (settings, isCurrent) =>
      itemsStore.searchOnlineItems({
        settings,
        ...onlineConnection(),
        query,
        loadExcludedFieldKeys: loadStructuredFieldKeys,
        isCurrent,
      })
    const result = await replaceOnlineItems(searchHits, 'search')
    // Loading the hits clears the query; keep it as the local filter over them.
    if (result.ok) searchQuery.value = query
    return result
  }

  // Leaves the online search hits: reloads the selected level-1 group, or empties the list.
  async function returnToCategories() {
    if (hierarchy.hasSelectedLevel1.value) {
      const isLoaded = await loadHierarchyBucket(hierarchy.selectedLevel1.value)
      if (isLoaded) hierarchy.expandInitial()
      return { ok: isLoaded }
    }
    const noItems = async () => ({ ok: true, items: [], itemsPath: itemsStore.activeItemsPath.value })
    return replaceOnlineItems(noItems, 'bucket-switch')
  }

  function closeOnlineDataSource() {
    onDataSourceClosed()
    appConfig.clearOnlineWording()
    appConfig.clearDataSourceViewerSettings()
    settingsStore.clearOnlineSettings()
    itemsStore.clearOnlineItems()
    discardPendingChanges({ reason: 'teardown' })
    clearOnlineItemsFromList()
    hierarchy.resetSelection()
  }

  // Online items (and edits the user just agreed to discard) must not stay in the list once the
  // session is closed, and neither does their field config: an empty list keeps the config for the
  // next import, so a file without a config would inherit the online project's fields. A file
  // loaded offline stays with its config: a profile change while offline also closes.
  function clearOnlineItemsFromList() {
    if (!importFileName.value.startsWith('online:')) return
    initializeFromJsonArray([], '')
    initializeUserConfig()
  }

  // A stale load may already have written the online stores; once the session is closed, clear them again.
  function discardStaleOnlineLoad() {
    if (!session.isOnlineSession.value) closeOnlineDataSource()
  }

  // Loads settings, then (unless config-only) the items. `isCurrent` turns false when the mode,
  // session, user or profile changes meanwhile; the stale run then stops before writing.
  async function loadOnlineDataSource({ configOnly, isCurrent }) {
    const result = await settingsStore.fetchOnlineSettings({
      ...onlineConnection(),
      primaryCollection: session.primaryCollection.value,
      secondaryCollections: session.secondaryCollections.value,
      isCurrent,
    })
    if (!isCurrent()) return discardStaleOnlineLoad()
    if (!result.ok) {
      appConfig.clearOnlineWording()
      appConfig.clearDataSourceViewerSettings()
      return
    }

    appConfig.setOnlineWording(result.wording)
    const itemsPathFromSettings = resolveItemsPathFromSettings(result.settings)
    initializeFromJsonArray([], itemsPathFromSettings ? `online:${itemsPathFromSettings}` : 'online:settings')
    itemsStore.clearOnlineItems()
    discardPendingChanges({ reason: 'reinit' })
    initializeReplacements(result.replacements)
    onSettingsLoaded(result)
    hierarchy.resetSelection()

    const applyResult = applyImportedConfigPayload(result.settings)
    if (!applyResult.ok) {
      appConfig.clearDataSourceViewerSettings()
      settingsStore.markOnlineSettingsInvalid(applyResult.error)
      return
    }

    appConfig.setDataSourceViewerSettings(result.settings)
    applyUserConfigToRawItems(rawItems.value)
    onConfigApplied()
    if (configOnly) return

    const itemsResult = await itemsStore.fetchOnlineItems({ settings: result.settings, ...onlineConnection(), isCurrent })
    if (!isCurrent()) return discardStaleOnlineLoad()
    if (!itemsResult.ok) return

    initializeFromJsonArray(itemsResult.items, `online:${itemsResult.itemsPath}`)
    applyUserConfigToRawItems(rawItems.value)
    discardPendingChanges({ reason: 'reinit' })
    hierarchy.resetSelection()
  }

  // An expired session keeps `hasOnlineSession`, so logging in again as the same user keeps the
  // loaded data and the unsaved changes; another user (`sessionUserId`) loads the data afresh.
  // Docs §12.3: this watcher is the only place that opens or closes the online data source.
  watch(
    [
      () => session.appMode.value,
      () => session.hasOnlineSession.value,
      () => session.sessionUserId.value,
      () => session.onlineConfigOnly.value,
      () => session.connectionProfile.value?.baseUrl || '',
      () => session.connectionProfile.value?.configPath || '',
    ],
    ([nextMode, nextHasSession, , nextOnlineConfigOnly]) => {
      const isCurrent = onlineItemsLoads.start()
      if (nextMode !== 'online' || !nextHasSession) {
        closeOnlineDataSource()
        return
      }
      loadOnlineDataSource({ configOnly: nextOnlineConfigOnly, isCurrent })
    },
  )

  return {
    loadHierarchyBucket,
    runOnlineSearch,
    returnToCategories,
    isOnlineItemsLoading,
    closeOnlineDataSource,
  }
}
