// Fixture plugin for the core's contract test (src/plugins/pluginHost.test.js) and the loader test:
// the smallest plugin that uses every extension point of API version 1.
export default {
  id: 'fixture-format',
  apiVersion: 1,
  setup(host) {
    const { prefix = '' } = host.config.get()
    host.wording.add({ 'plugin.fixture-format.import': { de: 'Zeilen importieren', en: 'Import lines' } })
    host.importFormats.register({
      id: 'lines',
      labelKey: 'plugin.fixture-format.import',
      labelFallback: 'Zeilen importieren',
      extensions: ['.lines'],
      parse(text) {
        const lines = text.split('\n').filter(Boolean)
        if (!lines.length) return { ok: false, error: 'empty file' }
        return { ok: true, payload: { data: lines.map((line) => ({ line: prefix + line })) } }
      },
    })
  },
}
