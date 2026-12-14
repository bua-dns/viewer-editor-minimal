<script setup>
// One line under the list heading while and after the items are checked on Wikidata
// (useWikidataPresenceStore): running, how many were found, or why the check failed.
import { computed } from 'vue'
import { useAppConfigStore } from '../stores/useAppConfigStore'
import { useWikidataPresenceStore } from '../stores/useWikidataPresenceStore'

const { t } = useAppConfigStore()
const { status, errorMessage, checkedCount, foundCount } = useWikidataPresenceStore()

const message = computed(() => {
  if (status.value === 'checking') {
    return `${t('wikidataPresenceChecking', 'Prüfe auf Wikidata …')} (${checkedCount.value})`
  }
  if (status.value === 'done') {
    return `${t('wikidataPresenceDone', 'Auf Wikidata gefunden:')} ${foundCount.value} / ${checkedCount.value}`
  }
  if (status.value === 'failed') {
    return `${t('wikidataPresenceFailed', 'Abgleich mit Wikidata fehlgeschlagen:')} ${errorMessage.value}`
  }
  return ''
})
</script>

<template>
  <p v-if="message" class="wikidata-presence-status" :class="{ 'wikidata-presence-status-failed': status === 'failed' }"
    role="status">
    {{ message }}
  </p>
</template>

<style scoped lang="scss">
.wikidata-presence-status {
  margin: 0;
  font-size: 0.8rem;
  color: var(--ve-color-text-muted);
}

.wikidata-presence-status-failed {
  color: var(--ve-color-error);
}
</style>
