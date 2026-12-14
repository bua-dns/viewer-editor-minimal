<script setup>
// Right column of the item editor: values that plugins derive from the item's fields (e.g. a
// Wikidata label), read-only, each with a copy button. Recomputed on every field change.
import { computed, ref } from 'vue'
import { useAppConfigStore } from '../stores/useAppConfigStore'
import { deriveValues } from '../plugins/derivedValues'
import { copyText } from '../services/clipboard'

const props = defineProps({
  item: { type: Object, required: true },
  // Entries of the derived values registry (getDerivedValueProviders()).
  providers: { type: Array, required: true },
})

const { t } = useAppConfigStore()

const sections = computed(() => props.providers.map((provider) => deriveValues(provider, props.item)))

// `<provider id>/<key>` of the value copied last, for the "Kopiert" feedback.
const copiedId = ref('')
const COPIED_FEEDBACK_MS = 1500

// "Alle kopieren": the filled values of a section, one `key<TAB>value` per line (pastes into a
// spreadsheet as two columns).
function allValuesText(section) {
  return section.values.filter((entry) => entry.value).map((entry) => `${entry.key}\t${entry.value}`).join('\n')
}

async function copyWithFeedback(text, id) {
  await copyText(text)
  copiedId.value = id
  setTimeout(() => {
    if (copiedId.value === id) copiedId.value = ''
  }, COPIED_FEEDBACK_MS)
}

// A value shows "Kopiert" after its own button and after "Alle kopieren" of its section.
function isCopied(sectionId, entry) {
  return copiedId.value === `${sectionId}/${entry.key}` || copiedId.value === `${sectionId}/*`
}

function onCopy(sectionId, entry) {
  return copyWithFeedback(entry.value, `${sectionId}/${entry.key}`)
}

function onCopyAll(section) {
  return copyWithFeedback(allValuesText(section), `${section.provider.id}/*`)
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
          @click="onCopyAll(section)">
          {{ copiedId === `${section.provider.id}/*`
            ? t('derivedValuesCopied', 'Kopiert')
            : t('derivedValuesCopyAll', 'Alle kopieren') }}
        </button>
      </div>
      <p v-if="section.error" class="derived-values-error" role="alert">
        {{ t('derivedValuesError', 'Werte konnten nicht abgeleitet werden:') }} {{ section.error }}
      </p>
      <dl class="derived-values-list">
        <div v-for="entry in section.values" :key="entry.key" class="derived-value">
          <dt class="derived-value-key">{{ entry.key }}</dt>
          <dd class="derived-value-body">
            <span class="derived-value-text" :class="{ 'derived-value-empty': !entry.value }">
              {{ entry.value || '–' }}
            </span>
            <button v-if="entry.value" type="button" class="derived-value-copy"
              :aria-label="`${t('derivedValuesCopy', 'Kopieren')}: ${entry.key}`"
              @click="onCopy(section.provider.id, entry)">
              {{ isCopied(section.provider.id, entry)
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
