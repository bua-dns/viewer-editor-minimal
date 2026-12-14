<script setup>
// List badge: names the plugins whose values were copied for this item (recorded under the provider's
// `exportKey`), e.g. „Für Wikidata“. Dashed and marked „geändert“ when a copied value no longer matches
// what the plugin derives now; the tooltip says which. Nothing when nothing was copied, and nothing
// once the item was found on Wikidata (WikidataPresenceBadge marks it instead).
import { computed } from 'vue'
import { useAppConfigStore } from '../stores/useAppConfigStore'
import { useWikidataPresenceStore } from '../stores/useWikidataPresenceStore'
import { describeCopiedValues, getDerivedValueProviders } from '../plugins/derivedValues'

const props = defineProps({
  item: { type: Object, default: null },
  providers: { type: Array, default: () => getDerivedValueProviders() },
})

const { t } = useAppConfigStore()
const { wikidataIdsOf } = useWikidataPresenceStore()

function isOnWikidata(provider) {
  return wikidataIdsOf(props.item, [provider]).length > 0
}

const badges = computed(() => (props.item ? props.providers : [])
  .map((provider) => ({ provider, ...describeCopiedValues(provider, props.item) }))
  .filter((badge) => badge.copied && !isOnWikidata(badge.provider))
  .map(({ provider, changed }) => ({
    id: provider.id,
    title: t(provider.titleKey, provider.titleFallback),
    isChanged: changed.length > 0,
    tooltip: changed.join('\n'),
  })))
</script>

<template>
  <span v-for="badge in badges" :key="badge.id" class="derived-values-badge"
    :class="{ 'derived-values-badge-changed': badge.isChanged }" :title="badge.tooltip || undefined">
    {{ badge.title }}<template v-if="badge.isChanged"> ({{ t('derivedValuesChanged', 'geändert') }})</template>
  </span>
</template>

<style scoped lang="scss">
.derived-values-badge {
  flex: none;
  padding: 0.05rem 0.45rem;
  border: 1px solid var(--ve-color-primary);
  border-radius: 999px;
  color: var(--ve-color-primary);
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
}

.derived-values-badge-changed {
  border-style: dashed;
  font-weight: 400;
}

// The selected list row is filled with the primary colour.
.active .derived-values-badge {
  border-color: var(--ve-color-white);
  color: var(--ve-color-white);
}
</style>
