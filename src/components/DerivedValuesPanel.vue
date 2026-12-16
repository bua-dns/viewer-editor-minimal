<script setup>
// Right column of the item editor: values that plugins derive from the item's fields (e.g. a
// Wikidata label), read-only, each with a copy button. Recomputed on every field change. A copied
// value is recorded (`record-copied`); a button shows "Kopiert" while that copy matches the value.
import { computed, ref, watch } from 'vue'
import { useAppConfigStore } from '../stores/useAppConfigStore'
import { copiedValuesOf, deriveValues } from '../plugins/derivedValues'
import { copyText } from '../services/clipboard'

const props = defineProps({
  item: { type: Object, required: true },
  // Entries of the derived values registry (getDerivedValueProviders()).
  providers: { type: Array, required: true },
})

const { t } = useAppConfigStore()

const sections = computed(() => props.providers.map((provider) => deriveValues(provider, props.item)))

const emit = defineEmits(['record-copied', 'forget-copied'])

// Copied values of a provider without `exportKey` are only remembered here, for this item.
const localCopies = ref({})
// Provider id of the section whose last copy failed (no focus or no clipboard permission).
const copyFailedProviderId = ref('')

watch(() => props.item, () => {
  localCopies.value = {}
  copyFailedProviderId.value = ''
})

function copiesOf(provider) {
  return provider.exportKey ? copiedValuesOf(provider, props.item) : localCopies.value[provider.id] || {}
}

// "Alle kopieren": the filled values of a section, one `key<TAB>value` per line (pastes into a
// spreadsheet as two columns).
function filledEntries(section) {
  return section.values.filter((entry) => entry.value)
}

function allValuesText(section) {
  return filledEntries(section).map((entry) => `${entry.key}\t${entry.value}`).join('\n')
}

// "Kopiert" while the recorded copy equals the value shown now.
function isCopied(section, entry) {
  return Boolean(entry.value) && copiesOf(section.provider)[entry.key] === entry.value
}

function isAllCopied(section) {
  const entries = filledEntries(section)
  return entries.length > 0 && entries.every((entry) => isCopied(section, entry))
}

// Only what was copied counts: with `exportKey` it is recorded in the item (and downloaded).
function recordCopies(provider, entries) {
  const values = Object.fromEntries(entries.map((entry) => [entry.key, entry.value]))
  if (provider.exportKey) {
    emit('record-copied', { key: provider.exportKey, values })
    return
  }
  localCopies.value = { ...localCopies.value, [provider.id]: { ...copiesOf(provider), ...values } }
}

// A click on "Kopiert" undoes the copy (e.g. one marked by mistake); nothing is copied then.
function forgetCopies(provider, entries) {
  const valueKeys = entries.map((entry) => entry.key)
  if (provider.exportKey) {
    emit('forget-copied', { key: provider.exportKey, valueKeys })
    return
  }
  const kept = Object.fromEntries(Object.entries(copiesOf(provider)).filter(([key]) => !valueKeys.includes(key)))
  localCopies.value = { ...localCopies.value, [provider.id]: kept }
}

// Records the copy only when the clipboard took it; otherwise the section says so.
async function copyAndRecord(provider, text, entries) {
  try {
    await copyText(text)
  } catch {
    copyFailedProviderId.value = provider.id
    return
  }
  copyFailedProviderId.value = ''
  recordCopies(provider, entries)
}

async function onCopy(section, entry) {
  if (isCopied(section, entry)) {
    forgetCopies(section.provider, [entry])
    return
  }
  await copyAndRecord(section.provider, entry.value, [entry])
}

async function onCopyAll(section) {
  if (isAllCopied(section)) {
    forgetCopies(section.provider, filledEntries(section))
    return
  }
  await copyAndRecord(section.provider, allValuesText(section), filledEntries(section))
}
</script>

<template>
  <div class="derived-values">
    <section v-for="section in sections" :key="section.provider.id" class="derived-values-section">
      <div class="derived-values-head">
        <h3 class="derived-values-title">
          {{ t(section.provider.titleKey, section.provider.titleFallback) }}
        </h3>
        <button type="button" class="derived-values-copy-all" :disabled="!allValuesText(section)"
          :title="isAllCopied(section) ? t('derivedValuesUncopyHint', 'Klicken, um die Markierung als kopiert zu entfernen') : undefined"
          @click="onCopyAll(section)">
          {{ isAllCopied(section)
            ? t('derivedValuesCopied', 'Kopiert')
            : t('derivedValuesCopyAll', 'Alle kopieren') }}
        </button>
      </div>
      <p v-if="section.error" class="derived-values-error" role="alert">
        {{ t('derivedValuesError', 'Werte konnten nicht abgeleitet werden:') }} {{ section.error }}
      </p>
      <p v-if="copyFailedProviderId === section.provider.id" class="derived-values-error" role="alert">
        {{ t('clipboardCopyFailed', 'Kopieren fehlgeschlagen. Bitte in das Fenster klicken und erneut versuchen.') }}
      </p>
      <dl class="derived-values-list">
        <div v-for="entry in section.values" :key="entry.key" class="derived-value">
          <dt class="derived-value-key">{{ entry.key }}</dt>
          <dd class="derived-value-body">
            <span class="derived-value-text" :class="{ 'derived-value-empty': !entry.value }">
              {{ entry.value || '–' }}
            </span>
            <button v-if="entry.value" type="button" class="derived-value-copy"
              :title="isCopied(section, entry) ? t('derivedValuesUncopyHint', 'Klicken, um die Markierung als kopiert zu entfernen') : undefined"
              :aria-label="`${t('derivedValuesCopy', 'Kopieren')}: ${entry.key}`"
              @click="onCopy(section, entry)">
              {{ isCopied(section, entry)
                ? t('derivedValuesCopied', 'Kopiert')
                : t('derivedValuesCopy', 'Kopieren') }}
            </button>
          </dd>
          <dd v-if="entry.hint" class="derived-value-hint">{{ entry.hint }}</dd>
        </div>
      </dl>
    </section>
  </div>
</template>

<style scoped lang="scss">
.derived-values {
  display: grid;
  gap: var(--ve-space-4);
}

.derived-values-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: var(--ve-space-2);
}

.derived-values-title {
  margin: 0;
  font-size: 1rem;
}

.derived-values-error {
  margin: 0 0 var(--ve-space-2);
  color: var(--ve-color-danger);
}

.derived-values-list {
  margin: 0;
  display: grid;
  gap: var(--ve-space-3);
}

.derived-value-key {
  font-family: var(--ve-font-family-mono);
  font-size: 0.8rem;
  color: var(--ve-color-text-muted);
}

.derived-value-body {
  margin: 0.2rem 0 0;
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}

.derived-value-text {
  flex: 1;
  min-width: 0;
  padding: 0.4rem 0.6rem;
  background: var(--ve-color-white);
  border: 1px solid var(--ve-color-border);
  border-radius: 6px;
  overflow-wrap: anywhere;
  user-select: all;
}

.derived-value-empty {
  color: var(--ve-color-text-muted);
}

.derived-value-copy {
  flex: none;
}

.derived-value-hint {
  margin: 0.2rem 0 0;
  font-size: 0.8rem;
  color: var(--ve-color-text-muted);
}
</style>
