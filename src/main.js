import { createApp } from 'vue'
import plugins from 'virtual:viewer-editor-plugins'
import App from './App.vue'
import { useAppConfigStore } from './stores/useAppConfigStore'
import { derivedValuesRegistry } from './plugins/derivedValues'
import { exportFormatRegistry } from './plugins/exportFormats'
import { importFormatRegistry } from './plugins/importFormats'
import { installPlugins } from './plugins/pluginHost'
import './assets/styles/index.scss'

// Plugins read their block of the basic config, so they are set up after it has loaded.
function setUpPlugins(appConfig) {
  const { failed } = installPlugins(plugins, {
    importFormats: importFormatRegistry,
    exportFormats: exportFormatRegistry,
    derivedValues: derivedValuesRegistry,
    addWording: appConfig.addPluginWording,
    getPluginConfig: appConfig.getPluginConfig,
  })
  failed.forEach(({ id, error }) => console.warn(`Plugin "${id}" was not loaded: ${error}`))
}

// The basic config and the wording decide the connection mode, the colours and every
// label, so they are loaded before the first render. A failed load keeps the defaults.
// (A promise chain, not top-level await: the default Vite build target does not support it.)
const appConfig = useAppConfigStore()
appConfig
  .loadBasicConfig()
  .then((result) => {
    if (!result.ok) {
      console.warn('Basic config load failed:', result)
    }
  })
  .catch((error) => {
    console.warn('Basic config load failed:', error)
  })
  .finally(() => {
    setUpPlugins(appConfig)
    createApp(App).mount('#app')
  })
