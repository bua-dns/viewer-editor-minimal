import { computed, ref } from 'vue'
import { useAuthStore } from '../stores/useAuthStore'
import { useConnectionProfileStore } from '../stores/useConnectionProfileStore'
import { useOnlineModeStore } from '../stores/useOnlineModeStore'
import { useOnlineUpdatesStore } from '../stores/useOnlineUpdatesStore'
import { useReplacementsStore } from '../stores/useReplacementsStore'

// Reasons whose action keeps the replacement rules: only the item changes are at stake.
const REASONS_KEEPING_REPLACEMENTS = new Set(['bucket-switch', 'search'])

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
 * Unsaved online work: item edits and new items (pending updates) plus changed replacement rules.
 * Every action that reloads or leaves the online data asks before dropping it:
 * `confirmDiscardPendingOnlineChanges(reason)` resolves to true right away when nothing would be
 * lost, otherwise once the user has answered the confirmation modal (ConfirmDiscardModal).
 * `reason` is one of `bucket-switch`, `search` (both keep the replacement rules), `mode-switch`,
 * `config-only`, `logout`, `profile-change`.
 */
export function usePendingOnlineChangesGuard() {
  const { appMode } = useOnlineModeStore()
  const { hasOnlineSession, isAuthenticated } = useAuthStore()
  const { connectionProfile } = useConnectionProfileStore()
  const { hasPendingUpdates } = useOnlineUpdatesStore()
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

  async function confirmDiscardPendingOnlineChanges(reason) {
    if (!wouldDiscard(reason)) return true
    return askToDiscard(reason)
  }

  return {
    isOnlineSession,
    hasPendingOnlineChanges,
    canWriteOnline,
    confirmDiscardPendingOnlineChanges,
    discardRequest,
    answerDiscardRequest,
  }
}
