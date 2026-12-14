<script setup>
// Read-only display of a list or object value in the sidebar (see domain/valueDisplay.js): one entry
// per item with label, detail (Wikidata id or language) and link; JSON when the shape is unknown.
import { computed } from 'vue'
import { describeComplexValue } from '../domain/valueDisplay'

const props = defineProps({
  // Any value the editor cannot edit: usually a list or an object.
  value: { type: null, default: null },
})

const entries = computed(() => describeComplexValue(props.value))
</script>

<template>
  <pre v-if="!entries" class="complex-value-json">{{ JSON.stringify(props.value) }}</pre>
  <p v-else-if="!entries.length" class="complex-value-empty">–</p>
  <ul v-else class="complex-value-list">
    <li v-for="(entry, index) in entries" :key="index" class="complex-value-entry">
      <a v-if="entry.href" :href="entry.href" target="_blank" rel="noopener noreferrer" class="complex-value-label">
        {{ entry.label }}
      </a>
      <span v-else class="complex-value-label">{{ entry.label }}</span>
      <span v-if="entry.detail" class="complex-value-detail">{{ entry.detail }}</span>
    </li>
  </ul>
</template>

<style scoped lang="scss">
.complex-value-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.complex-value-entry {
  display: inline-flex;
  align-items: baseline;
  gap: 0.5rem;
  padding: 0.4rem 0.7rem;
  background: var(--ve-color-white);
  border: 1px solid var(--ve-color-border);
  border-radius: 8px;
}

.complex-value-label {
  font-weight: 600;
  overflow-wrap: anywhere;
}

a.complex-value-label {
  color: var(--ve-color-primary);
}

.complex-value-detail {
  color: var(--ve-color-text-muted);
  font-family: var(--ve-font-family-mono);
  font-size: 0.8rem;
}

.complex-value-empty {
  margin: 0;
  color: var(--ve-color-text-muted);
}
</style>
