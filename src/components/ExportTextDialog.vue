<script setup>
// Result of a plugin export format (e.g. QuickStatements): what was exported or skipped, the text,
// and buttons to copy or download it. Built once per opening from the loaded items.
import { ref, watch } from 'vue'
import { useAppConfigStore } from '../stores/useAppConfigStore'
import { useWikidataPresenceStore } from '../stores/useWikidataPresenceStore'
import { useModalKeyboard } from '../composables/useModalKeyboard'
import { useModalFocus } from '../composables/useModalFocus'
import { buildExport } from '../plugins/exportFormats'
import { copyText } from '../services/clipboard'
import { triggerBrowserDownload } from '../services/fileDownload'

const dialogTitleId = 'export-text-dialog-title'
const COPIED_FEEDBACK_MS = 1500

const props = defineProps({
  // The export format, or null while the dialog is closed.
  format: { type: Object, default: null },
  items: { type: Array, required: true },
})

const emit = defineEmits(['close'])

const { t } = useAppConfigStore()
const { status: wikidataCheckStatus, wikidataIdsOf } = useWikidataPresenceStore()

// What the Wikidata check after opening the data found, for formats that skip items already there.
function exportContext() {
  return { wikidataCheckStatus: wikidataCheckStatus.value, wikidataIdsOf: (item) => wikidataIdsOf(item) }
}

const result = ref({ text: '', summary: [], error: '' })
const isCopied = ref(false)

const isCopyFailed = ref(false)

watch(() => props.format, (format) => {
  isCopied.value = false
  isCopyFailed.value = false
  result.value = format ? buildExport(format, props.items, exportContext()) : { text: '', summary: [], error: '' }
}, { immediate: true })

const { modalRef, trapFocus } = useModalFocus({ isOpen: () => Boolean(props.format) })

function onClose() {
  emit('close')
}

async function onCopy() {
  try {
    await copyText(result.value.text)
  } catch {
    isCopyFailed.value = true
    return
  }
  isCopyFailed.value = false
  isCopied.value = true
  setTimeout(() => { isCopied.value = false }, COPIED_FEEDBACK_MS)
}

function onDownload() {
  triggerBrowserDownload(result.value.text, props.format.mimeType, props.format.fileName)
}

useModalKeyboard({ isOpen: () => Boolean(props.format), onClose })
</script>

<template>
  <div v-if="format" class="text-dialog-backdrop" @click.self="onClose">
    <div
      ref="modalRef"
      class="text-dialog export-text-modal"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="dialogTitleId"
      tabindex="-1"
      @keydown="trapFocus"
    >
      <h2 :id="dialogTitleId">{{ t(format.labelKey, format.labelFallback) }}</h2>
      <p v-if="result.error" class="text-dialog-error" role="alert">
        {{ t('exportFormatError', 'Export fehlgeschlagen:') }} {{ result.error }}
      </p>
      <ul v-if="result.summary.length" class="export-text-summary">
        <li v-for="(line, index) in result.summary" :key="index">{{ line }}</li>
      </ul>
      <p v-if="isCopyFailed" class="text-dialog-error" role="alert">
        {{ t('clipboardCopyFailed', 'Kopieren fehlgeschlagen. Bitte in das Fenster klicken und erneut versuchen.') }}
      </p>
      <textarea v-if="!result.error" :value="result.text" rows="14" spellcheck="false" readonly
        :aria-label="t(format.labelKey, format.labelFallback)" />
      <div class="text-dialog-actions">
        <button type="button" class="transfer-btn transfer-btn-reset" @click="onClose">
          {{ t('close', 'Schließen') }}
        </button>
        <button type="button" class="transfer-btn transfer-btn-mode" :disabled="!result.text" @click="onCopy">
          {{ isCopied ? t('derivedValuesCopied', 'Kopiert') : t('derivedValuesCopy', 'Kopieren') }}
        </button>
        <button type="button" class="transfer-btn transfer-btn-mode" :disabled="!result.text" @click="onDownload">
          {{ t('exportFormatDownload', 'Herunterladen') }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.export-text-summary {
  margin: 0;
  padding-left: 1.2rem;
  max-height: 10rem;
  overflow: auto;
  color: var(--ve-color-text-muted);
}
</style>
