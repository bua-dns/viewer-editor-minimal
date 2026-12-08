<script setup>
import { computed } from 'vue'
import { useAppConfigStore } from '../stores/useAppConfigStore'
import { toWikidataListEntries } from '../domain/wikidataList'

// Read-only display of a stored list of Wikidata items (field type `wikidata-list`): one chip per
// item with its label in the UI language and the QID as a link to Wikidata.
const props = defineProps({
  fieldId: { type: String, default: '' },
  modelValue: { type: [Array, Object, String, Number, Boolean], default: () => [] },
})

const { language, t } = useAppConfigStore()

const entries = computed(() => toWikidataListEntries(props.modelValue, language.value))
</script>

<template>
  <ul v-if="entries.length" :id="props.fieldId" class="wikidata-list">
    <li v-for="entry in entries" :key="entry.key" class="wikidata-list-entry" :title="entry.qid">
      <span class="wikidata-list-label">{{ entry.label }}</span>
      <a
        v-if="entry.url"
        :href="entry.url"
        class="wikidata-list-qid"
        target="_blank"
        rel="noopener noreferrer"
      >{{ entry.qid }}</a>
    </li>
  </ul>
  <p v-else :id="props.fieldId" class="wikidata-list-empty">{{ t('wikidataListEmpty', '–') }}</p>
</template>

<style scoped lang="scss">
.wikidata-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.wikidata-list-entry {
  display: inline-flex;
  align-items: baseline;
  gap: 0.4rem;
  padding: 0.25rem 0.6rem;
  border: 1px solid var(--ve-color-border);
  border-radius: 999px;
  background: var(--color-surface);
}

.wikidata-list-qid {
  color: var(--ve-color-text-muted);
  font-family: var(--ve-font-family-mono);
  font-size: 0.78rem;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.wikidata-list-empty {
  margin: 0;
  color: var(--ve-color-text-muted);
}
</style>
