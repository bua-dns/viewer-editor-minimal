<script setup>
import { computed, ref } from 'vue'
import { useAppConfigStore } from '../stores/useAppConfigStore'
import { useDataTransferStore } from '../stores/useDataTransferStore'
import { getExportFormats } from '../plugins/exportFormats'
import { getImportFormats } from '../plugins/importFormats'

const props = defineProps({
  hasData: { type: Boolean, required: true },
  isDirty: { type: Boolean, required: true },
  showSampleDataButton: { type: Boolean, default: true },
  showStartFromScratchButton: { type: Boolean, default: false },
  appMode: { type: String, default: 'offline' },
})

const emit = defineEmits(['file-selected', 'import-format-file-selected', 'import-format-text-open', 'export-format-open', 'download', 'start-from-scratch', 'reset', 'mode-changed', 'load-sample-data'])

const fileInput = ref(null)
const importFormatInput = ref(null)
// Import formats of the plugins in this build; fixed once the app has mounted.
const importFormats = getImportFormats()
const exportFormats = getExportFormats()
const pendingImportFormat = ref(null)
const { t } = useAppConfigStore()
const { appendEditedTimestamp, dataMode, uploadAccept, setDataMode } = useDataTransferStore()

const uploadButtonLabel = computed(() =>
  dataMode.value === 'csv' ? t('uploadCsv', 'CSV hochladen') : t('uploadJson', 'JSON hochladen'),
)

const downloadButtonLabel = computed(() =>
  dataMode.value === 'csv' ? t('downloadCsv', 'CSV herunterladen') : t('downloadJson', 'JSON herunterladen'),
)

const transferControlsEnabled = computed(() => props.appMode === 'offline')

function triggerUpload() {
  fileInput.value?.click()
}

function onFileChange(event) {
  const file = event.target.files?.[0]
  if (file) emit('file-selected', file)
  event.target.value = ''
}

// A format that accepts pasted text opens the paste dialog; the others open the file dialog.
function onImportFormatClick(format) {
  if (format.acceptsText) {
    emit('import-format-text-open', format.id)
    return
  }
  pendingImportFormat.value = format
  // The accept filter must be set before the file dialog opens.
  importFormatInput.value.accept = format.extensions.join(',')
  importFormatInput.value.click()
}

function onImportFormatFileChange(event) {
  const file = event.target.files?.[0]
  if (file && pendingImportFormat.value) {
    emit('import-format-file-selected', { file, formatId: pendingImportFormat.value.id })
  }
  event.target.value = ''
}

function onModeChange(nextMode) {
  const changed = setDataMode(nextMode)
  if (changed) emit('mode-changed', nextMode)
}
</script>

<template>
  <template v-if="transferControlsEnabled">
    <label class="download-option">
      <input v-model="appendEditedTimestamp" type="checkbox" />
      <span>{{ t('downloadWithTimestamp', 'Dateiname mit Timestamp') }}</span>
    </label>

    <div class="data-mode-switch" :aria-label="t('dataModeAria', 'Datenmodus waehlen')">
      <button type="button" class="mode-btn" :class="{ active: dataMode === 'json' }" @click="onModeChange('json')">
        {{ t('dataModeJson', 'JSON') }}
      </button>
      <button type="button" class="mode-btn" :class="{ active: dataMode === 'csv' }" @click="onModeChange('csv')">
        {{ t('dataModeCsv', 'CSV') }}
      </button>
    </div>

    <button v-if="props.showSampleDataButton" type="button" class="transfer-btn transfer-btn-mode" @click="emit('load-sample-data')">
      {{ t('useSampleData', 'Mit Beispieldaten arbeiten') }}
    </button>
    <button type="button" class="transfer-btn transfer-btn-mode" @click="triggerUpload">{{ uploadButtonLabel }}</button>
    <button v-for="format in importFormats" :key="format.id" type="button" class="transfer-btn transfer-btn-mode"
      @click="onImportFormatClick(format)">
      {{ t(format.labelKey, format.labelFallback) }}
    </button>
    <button type="button" class="transfer-btn transfer-btn-mode" :disabled="!props.hasData" @click="emit('download')">
      {{ downloadButtonLabel }}
    </button>
    <button v-for="format in exportFormats" :key="format.id" type="button" class="transfer-btn transfer-btn-mode"
      :disabled="!props.hasData" @click="emit('export-format-open', format.id)">
      {{ t(format.labelKey, format.labelFallback) }}
    </button>
    <button v-if="props.showStartFromScratchButton" type="button" class="transfer-btn transfer-btn-mode" @click="emit('start-from-scratch')">
      {{ t('startFromScratch', 'Neu beginnen') }}
    </button>
    <button type="button" class="transfer-btn transfer-btn-reset" :disabled="!props.isDirty" @click="emit('reset')">
      {{ t('reset', 'Reset') }}
    </button>

    <input ref="fileInput" type="file" :accept="uploadAccept" @change="onFileChange" />
    <input v-if="importFormats.length" ref="importFormatInput" type="file" @change="onImportFormatFileChange" />
  </template>

</template>

<style scoped lang="scss">
.download-option {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  color: var(--ve-color-text-muted);
  font-size: 0.95rem;
}

.data-mode-switch {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.2rem 0.35rem;
  border: 1px solid color-mix(in srgb, var(--color-secondary) 35%, #cbd5e1);
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-secondary) 8%, #f8fafc);
}

.mode-btn {
  background: color-mix(in srgb, var(--color-secondary) 14%, #e2e8f0);
  color: color-mix(in srgb, var(--color-secondary) 78%, #0f172a);
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  border: 1px solid transparent;
  font-weight: 600;
}

.mode-btn:hover:not(:disabled) {
  background: color-mix(in srgb, var(--color-secondary) 22%, #f1f5f9);
  color: color-mix(in srgb, var(--color-secondary) 82%, #0f172a);
}

.mode-btn.active {
  background: var(--color-secondary);
  color: var(--ve-color-white);
  border-color: var(--color-secondary);
  box-shadow: 0 0 0 2px var(--ve-color-white);
}

.mode-btn.active:hover:not(:disabled) {
  background: color-mix(in srgb, var(--color-secondary) 88%, #111827);
  border-color: color-mix(in srgb, var(--color-secondary) 88%, #111827);
}

.transfer-btn {
  white-space: nowrap;
}

.transfer-btn-mode {
  width: 11.5rem;
}

.transfer-btn-mode:hover:not(:disabled) {
  background: color-mix(in srgb, var(--color-primary) 88%, #ffffff);
  border-color: color-mix(in srgb, var(--color-primary) 88%, #ffffff);
}

.transfer-btn-reset {
  min-width: 4.8rem;
  background: var(--color-surface);
  color: var(--color-text-secondary);
  border: 1px solid var(--color-border);
}

.transfer-btn-reset:hover:not(:disabled) {
  background: #f8fafc;
  color: var(--color-text-primary);
}

.download-option input[type='checkbox'] {
  width: auto;
  accent-color: var(--color-primary);
}

</style>
