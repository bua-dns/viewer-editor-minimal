<script setup>
// List badge „auf Wikidata“ for an item that the check after opening the data found on Wikidata
// (useWikidataPresenceStore); links to the item there. Nothing for items not found or not checked.
import { computed } from 'vue'
import { useAppConfigStore } from '../stores/useAppConfigStore'
import { useWikidataPresenceStore } from '../stores/useWikidataPresenceStore'
import { getDerivedValueProviders } from '../plugins/derivedValues'

const props = defineProps({
  item: { type: Object, default: null },
  providers: { type: Array, default: () => getDerivedValueProviders() },
})

const { t } = useAppConfigStore()
const { wikidataIdsOf } = useWikidataPresenceStore()

const itemIds = computed(() => (props.item ? wikidataIdsOf(props.item, props.providers) : []))
// Several items with the same identifier are a duplicate on Wikidata: the tooltip names them all.
const tooltip = computed(() => (itemIds.value.length > 1
  ? `${t('wikidataPresentSeveral', 'mehrfach auf Wikidata:')} ${itemIds.value.join(', ')}`
  : itemIds.value[0]))
</script>

<template>
  <a v-if="itemIds.length" class="wikidata-presence-badge"
    :class="{ 'wikidata-presence-badge-several': itemIds.length > 1 }"
    :href="`https://www.wikidata.org/wiki/${itemIds[0]}`" target="_blank" rel="noopener noreferrer"
    :title="tooltip" @click.stop @keydown.stop>
    {{ t('wikidataPresent', 'auf Wikidata') }}<template v-if="itemIds.length > 1"> ({{ itemIds.length }}×)</template>
  </a>
</template>

<style scoped lang="scss">
.wikidata-presence-badge {
  flex: none;
  padding: 0.05rem 0.45rem;
  border-radius: 999px;
  background: var(--ve-color-primary);
  color: var(--ve-color-white);
  font-size: 0.75rem;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}

.wikidata-presence-badge:hover,
.wikidata-presence-badge:focus-visible {
  text-decoration: underline;
}

.wikidata-presence-badge-several {
  outline: 2px dashed var(--ve-color-primary);
  outline-offset: 1px;
}

// The selected list row is filled with the primary colour.
.active .wikidata-presence-badge {
  background: var(--ve-color-white);
  color: var(--ve-color-primary);
}
</style>
