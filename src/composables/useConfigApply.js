import { computed } from 'vue'
import { VIEWER_SETTING_KEYS } from '../stores/useAppConfigStore'
import { mergeOnlineSettings } from '../services/viewerSettingsLayout'

/**
 * Writing the configuration back to the data source, offline and online: `Konfiguration anwenden`
 * (field config) and the viewer settings of the data source, plus when the `Konfiguration` and
 * `Einstellungen` tabs may change them.
 *
 * Offline both go into the loaded data (marked as changed, CSV switches to JSON, so the download
 * keeps them). Online they are merged into the loaded settings and written with one request
 * (`persistSettings(mergedSettings)`, bound to the connection by the caller).
 *
 * @param {object} deps refs `appMode`, `isAuthenticated`, `onlineSettings`, `isCollectionLayout`,
 *   `hasData`, `rawItems`, `isDirty`, `dataMode`, `dataSourceViewerSettings`, `canWriteOnlineSettings`;
 *   functions `setDataMode`, `applyUserConfigToRawItems`, `createUserConfigPayload`,
 *   `setDataSourceViewerSettings`, `persistSettings`, `t`.
 */
export function useConfigApply({
  appMode,
  isAuthenticated,
  onlineSettings,
  isCollectionLayout,
  hasData,
  rawItems,
  isDirty,
  dataMode,
  setDataMode,
  canWriteOnlineSettings,
  applyUserConfigToRawItems,
  createUserConfigPayload,
  dataSourceViewerSettings,
  setDataSourceViewerSettings,
  persistSettings,
  t,
}) {
  // Offline the field config can be drafted before any data is loaded; it is kept when the first
  // data without its own config is opened. Online it needs loaded settings to write back to.
  const canConfigureWithoutData = computed(() => {
    if (appMode.value === 'offline') return true
    return isAuthenticated.value && Boolean(onlineSettings.value)
  })
  const configurationNoDataHint = computed(() =>
    appMode.value === 'offline' && !hasData.value
      ? t(
          'configNoDataHint',
          'No data loaded. The configuration is saved with the data: load a JSON or CSV file, or start from scratch, and download the JSON afterwards. A configuration drafted here is kept when the data has none of its own.',
        )
      : '',
  )

  function buildMergedOnlineSettings() {
    return mergeOnlineSettings(onlineSettings.value, createUserConfigPayload(), {
      viewerSettingKeys: VIEWER_SETTING_KEYS,
      viewerOverrides: dataSourceViewerSettings.value,
    })
  }

  // Offline the data carries the change: JSON keeps a config, CSV does not.
  function markLocalDataChanged() {
    if (dataMode.value === 'csv') {
      setDataMode('json')
    }
  }

  async function applyUserConfig() {
    applyUserConfigToRawItems(rawItems.value)
    markLocalDataChanged()
    isDirty.value = rawItems.value.length > 0

    if (!canWriteOnlineSettings.value) {
      return
    }

    await persistSettings(buildMergedOnlineSettings())
  }

  // Viewer settings live with the data source, so they can only be edited while one is open. In the
  // collection layout the data source is shared by several deployments: the basic config decides.
  const viewerSettingsFromBasicConfig = computed(() => appMode.value === 'online' && isCollectionLayout.value)
  const canEditViewerSettings = computed(() => {
    if (viewerSettingsFromBasicConfig.value) return false
    if (appMode.value === 'online') {
      return canWriteOnlineSettings.value && Boolean(onlineSettings.value)
    }
    return hasData.value
  })

  // `nextSettings` = null removes every override, so the basic config applies again.
  async function applyViewerSettings(nextSettings) {
    if (!canEditViewerSettings.value) {
      return { ok: false, reason: 'no-data-source' }
    }

    setDataSourceViewerSettings(nextSettings || {})

    if (appMode.value === 'online') {
      return persistSettings(buildMergedOnlineSettings())
    }

    markLocalDataChanged()
    isDirty.value = true
    return { ok: true }
  }

  return {
    canConfigureWithoutData,
    configurationNoDataHint,
    viewerSettingsFromBasicConfig,
    canEditViewerSettings,
    applyUserConfig,
    applyViewerSettings,
  }
}
