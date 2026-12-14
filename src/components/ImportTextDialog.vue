<script setup>
// Paste dialog of a plugin import format with `acceptsText` (see useImportFormatImport.js). A chosen
// file is read into the text field, so file and pasted text take the same way.
import { ref } from 'vue'
import { useAppConfigStore } from '../stores/useAppConfigStore'
import { useModalKeyboard } from '../composables/useModalKeyboard'
import { useModalFocus } from '../composables/useModalFocus'

const dialogTitleId = 'import-text-dialog-title'

const props = defineProps({
  // The import format, or null while the dialog is closed.
  format: { type: Object, default: null },
  errorMessage: { type: String, default: '' },
})

const emit = defineEmits(['close', 'submit'])

const { t } = useAppConfigStore()

const text = ref('')
const fileName = ref('')
const fileInput = ref(null)

function resetForm() {
  text.value = ''
  fileName.value = ''
}

const { modalRef, trapFocus } = useModalFocus({ isOpen: () => Boolean(props.format), onOpen: resetForm })

function onClose() {
  emit('close')
}

function onSubmit() {
  emit('submit', { formatId: props.format.id, text: text.value, fileName: fileName.value })
}

function triggerFileChoice() {
  fileInput.value?.click()
}

async function onFileChange(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  text.value = await file.text()
  fileName.value = file.name
}

useModalKeyboard({ isOpen: () => Boolean(props.format), onClose })
</script>

<template>
  <div v-if="format" class="import-text-backdrop" @click.self="onClose">
    <div
      ref="modalRef"
      class="import-text-modal"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="dialogTitleId"
      tabindex="-1"
      @keydown="trapFocus"
    >
      <h2 :id="dialogTitleId">{{ t(format.labelKey, format.labelFallback) }}</h2>
      <label for="import-text-input">{{ t('importTextLabel', 'Quelltext einfügen') }}</label>
      <textarea id="import-text-input" v-model="text" rows="14" spellcheck="false" />
      <div class="import-text-file-row">
        <button type="button" class="import-text-link" @click="triggerFileChoice">
          {{ t('importTextChooseFile', 'Oder Datei wählen …') }}
        </button>
        <span v-if="fileName" class="import-text-file-name">{{ fileName }}</span>
      </div>
      <input ref="fileInput" type="file" :accept="format.extensions.join(',')" class="import-text-file-input"
        @change="onFileChange" />
      <p v-if="errorMessage" class="import-text-error" role="alert">{{ errorMessage }}</p>
      <div class="import-text-actions">
        <button type="button" class="transfer-btn transfer-btn-reset" @click="onClose">
          {{ t('cancel', 'Abbrechen') }}
        </button>
        <button type="button" class="transfer-btn transfer-btn-mode" @click="onSubmit">
          {{ t('importTextSubmit', 'Importieren') }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.import-text-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: var(--ve-color-backdrop);
  display: grid;
  place-items: center;
  padding: var(--ve-space-4);
}

.import-text-modal {
  width: min(92vw, 820px);
  background: var(--ve-color-white);
  border: 1px solid var(--ve-color-border-default);
  border-radius: 12px;
  padding: var(--ve-space-4);
  display: grid;
  gap: var(--ve-space-2);
}

.import-text-modal h2 {
  margin: 0 0 var(--ve-space-2);
  font-size: 1.2rem;
}

.import-text-modal textarea {
  width: 100%;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 0.85rem;
  white-space: pre;
}

.import-text-file-row {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.import-text-link {
  background: none;
  border: 0;
  padding: 0;
  color: var(--ve-color-primary);
  text-decoration: underline;
  cursor: pointer;
}

.import-text-file-name {
  color: var(--ve-color-text-muted);
  font-size: 0.9rem;
}

.import-text-file-input {
  display: none;
}

.import-text-error {
  margin: 0;
  color: var(--ve-color-danger);
  font-weight: 600;
}

.import-text-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--ve-space-2);
}
</style>
