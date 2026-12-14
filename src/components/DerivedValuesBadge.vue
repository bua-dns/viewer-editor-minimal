<script setup>
// List badge: names the plugins that derive filled values for this item (e.g. „Für Wikidata“ for a
// ship that is not yet linked). Dashed and marked „unvollständig“ when some values stay empty; the
// tooltip says which and why. Nothing when there are no filled values.
import { computed } from 'vue'
import { useAppConfigStore } from '../stores/useAppConfigStore'
import { describeDerivedValues, getDerivedValueProviders } from '../plugins/derivedValues'

const props = defineProps({
  item: { type: Object, default: null },
  providers: { type: Array, default: () => getDerivedValueProviders() },
})

const { t } = useAppConfigStore()

const badges = computed(() => (props.item ? props.providers : [])
  .map((provider) => ({ provider, ...describeDerivedValues(provider, props.item) }))
  .filter((badge) => badge.filled)
  .map(({ provider, missing }) => ({
    id: provider.id,
    title: t(provider.titleKey, provider.titleFallback),
    isPartial: missing.length > 0,
    tooltip: missing.join('\n'),
  })))
</script>

<template>
  <span v-for="badge in badges" :key="badge.id" class="derived-values-badge"
    :class="{ 'derived-values-badge-partial': badge.isPartial }" :title="badge.tooltip || undefined">
    {{ badge.title }}<template v-if="badge.isPartial"> ({{ t('derivedValuesPartial', 'unvollständig') }})</template>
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

.derived-values-badge-partial {
  border-style: dashed;
  font-weight: 400;
}

// The selected list row is filled with the primary colour.
.active .derived-values-badge {
  border-color: var(--ve-color-white);
  color: var(--ve-color-white);
}
</style>
