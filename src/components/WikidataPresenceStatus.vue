<script setup>
// One line under the list heading while and after the items are checked on Wikidata
// (useWikidataPresenceStore): running, how many were found, or why the check failed. Once finished,
// „erneut prüfen“ asks again, e.g. for items just created with QuickStatements, which the Query Service
// lists only after a few minutes.
import { computed } from 'vue'
import { useAppConfigStore } from '../stores/useAppConfigStore'
import { useWikidataPresenceStore } from '../stores/useWikidataPresenceStore'

const { t } = useAppConfigStore()
const { status, errorMessage, checkedCount, foundCount, recheck } = useWikidataPresenceStore()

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

const canRecheck = computed(() => status.value === 'done' || status.value === 'failed')
</script>

<template>
  <p v-if="message" class="wikidata-presence-status" :class="{ 'wikidata-presence-status-failed': status === 'failed' }"
    role="status">
    {{ message }}
    <button v-if="canRecheck" type="button" class="wikidata-presence-recheck"
      :title="t('wikidataPresenceRecheckHint', 'Neu angelegte Items erscheinen im Wikidata Query Service erst nach einigen Minuten.')"
      @click="recheck()">
      {{ t('wikidataPresenceRecheck', 'erneut prüfen') }}
    </button>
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

.wikidata-presence-recheck {
  padding: 0;
  margin-left: 0.4rem;
  border: none;
  background: none;
  color: var(--ve-color-primary);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
</style>
