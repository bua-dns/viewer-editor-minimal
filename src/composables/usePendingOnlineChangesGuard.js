import { computed, ref } from 'vue'
import { useAuthStore } from '../stores/useAuthStore'
import { useConnectionProfileStore } from '../stores/useConnectionProfileStore'
import { useOnlineModeStore } from '../stores/useOnlineModeStore'
import { useOnlineUpdatesStore } from '../stores/useOnlineUpdatesStore'
import { useReplacementsStore } from '../stores/useReplacementsStore'

// Reasons whose action keeps the replacement rules: only the item changes are at stake.
const REASONS_KEEPING_REPLACEMENTS = new Set(['bucket-switch', 'search'])
// Why pending changes are dropped: the loaded items are replaced (`bucket-switch`, `search`), the
// online data source is closed (`teardown`) or opened afresh (`reinit`), or the user resets (`reset`).
const DISCARD_REASONS = new Set(['bucket-switch', 'search', 'teardown', 'reinit', 'reset'])

// The open question, rendered by ConfirmDiscardModal: `{ reason, resolve }` or null. Module-level, so
// every caller and the one modal share it.
const discardRequest = ref(null)

function answerDiscardRequest(confirmed) {
  const request = discardRequest.value
  if (!request) return
  discardRequest.value = null
  request.resolve(Boolean(confirmed))
}

function askToDiscard(reason) {
  // A new question replaces an unanswered one, which counts as cancelled.
  answerDiscardRequest(false)
  return new Promise((resolve) => {
    discardRequest.value = { reason, resolve }
  })
}

/**
 * Unsaved online work: item edits and new items (pending updates) plus changed replacement rules,
 * and the one policy for dropping it.
 *
 * - `requestDiscard(reason)`: every user action that reloads or leaves the online data asks first.
 *   Resolves to true right away when nothing would be lost, otherwise once the user has answered
 *   the confirmation modal (ConfirmDiscardModal). `reason` is one of `bucket-switch`, `search` (both
 *   keep the replacement rules), `mode-switch`, `config-only`, `logout`, `profile-change`. `Reset`
 *   does not come here: it asks with its own question (useDataImportExport).
 * - `discardPendingChanges({ reason })`: the only place that drops the pending item changes, once
 *   the action goes ahead. `reason` is one of DISCARD_REASONS.
 */
export function usePendingOnlineChangesGuard() {
  const { appMode } = useOnlineModeStore()
  const { hasOnlineSession, isAuthenticated } = useAuthStore()
  const { connectionProfile } = useConnectionProfileStore()
  const { hasPendingUpdates, clearOnlineUpdates } = useOnlineUpdatesStore()
  const { hasReplacementsChanges } = useReplacementsStore()

  const isOnlineSession = computed(() => appMode.value === 'online' && hasOnlineSession.value)
  const hasPendingOnlineChanges = computed(
    () => isOnlineSession.value && (hasPendingUpdates.value || hasReplacementsChanges.value),
  )

  // Writing to Strapi (items, settings, rules) needs online mode, a valid login and a profile.
  const canWriteOnline = computed(
    () => appMode.value === 'online' && isAuthenticated.value && Boolean(connectionProfile.value),
  )

  function wouldDiscard(reason) {
    if (REASONS_KEEPING_REPLACEMENTS.has(reason)) return isOnlineSession.value && hasPendingUpdates.value
    return hasPendingOnlineChanges.value
  }

  async function requestDiscard(reason) {
    if (!wouldDiscard(reason)) return true
    return askToDiscard(reason)
  }

  function discardPendingChanges({ reason }) {
    if (!DISCARD_REASONS.has(reason)) throw new Error(`Unknown reason to discard online changes: ${reason}`)
    clearOnlineUpdates()
  }

  return {
    isOnlineSession,
    hasPendingOnlineChanges,
    canWriteOnline,
    requestDiscard,
    discardPendingChanges,
    discardRequest,
    answerDiscardRequest,
  }
}
