// "Änderungen speichern" online: the pending item creates/updates, then the changed replacement
// rules. Resolves to true only when everything pending was saved, so callers (e.g. "derive item")
// can wait for a complete save.
import { useAuthStore } from '../stores/useAuthStore'
import { useConnectionProfileStore } from '../stores/useConnectionProfileStore'
import { useOnlineSettingsStore } from '../stores/useOnlineSettingsStore'
import { useOnlineUpdatesStore } from '../stores/useOnlineUpdatesStore'
import { useReplacementsStore } from '../stores/useReplacementsStore'
import { usePendingOnlineChangesGuard } from './usePendingOnlineChangesGuard'

/**
 * @param {object} deps From useViewerData: `rawItems`, `importFileName`, `markAsSaved`,
 *   `syncSnapshotItemAtIndex`. `onSaved()` runs after every save that may have reached the server
 *   (also a partly failed one), so other views can take the saved values as their new baseline.
 */
export function useOnlineSave({ rawItems, importFileName, markAsSaved, syncSnapshotItemAtIndex, onSaved = () => {} }) {
  const { token } = useAuthStore()
  const { connectionProfile } = useConnectionProfileStore()
  const { persistOnlineReplacements, settingsForItemsPath } = useOnlineSettingsStore()
  const { hasPendingUpdates, saveOnlineUpdates, saveOnlineItem, hasPendingChangesForItem } = useOnlineUpdatesStore()
  const { hasReplacementsChanges, createReplacementsPayload, markReplacementsAsSaved } = useReplacementsStore()
  const { hasPendingOnlineChanges, canWriteOnline } = usePendingOnlineChangesGuard()

  const onlineConnection = () => ({ profile: connectionProfile.value, token: token.value || '' })

  async function persistReplacementRulesIfChanged() {
    if (!hasReplacementsChanges.value) return true
    const result = await persistOnlineReplacements(createReplacementsPayload(), onlineConnection())
    if (result?.ok) markReplacementsAsSaved()
    return Boolean(result?.ok)
  }

  // After a partly failed save, the items created or updated so far keep their new server state as
  // their baseline; a later Reset does not bring back values the server no longer has.
  function syncSavedItemSnapshots(savedItems) {
    savedItems.forEach((savedItem) => {
      const savedIndex = rawItems.value.indexOf(savedItem)
      if (savedIndex !== -1) syncSnapshotItemAtIndex(savedIndex)
    })
  }

  async function saveOnlineChanges() {
    if (!canWriteOnline.value) return false
    if (!hasPendingOnlineChanges.value) return true
    if (!hasPendingUpdates.value) return persistReplacementRulesIfChanged()

    const result = await saveOnlineUpdates({ ...onlineConnection(), settingsForItemsPath })
    onSaved()
    const rulesSaved = await persistReplacementRulesIfChanged()

    if (result.ok) {
      markAsSaved(importFileName.value)
      return rulesSaved
    }
    syncSavedItemSnapshots([...(result.createdItems || []), ...(result.updatedItems || [])])
    return false
  }

  // "Save item": only this item's pending create or update; the rest stays pending.
  async function saveOnlineItemChanges(item) {
    if (!canWriteOnline.value) return false
    if (!hasPendingChangesForItem(item)) return true

    const result = await saveOnlineItem({ ...onlineConnection(), settingsForItemsPath, item })
    if (!result.ok) return false
    onSaved()

    const itemIndex = rawItems.value.indexOf(item)
    if (itemIndex !== -1) syncSnapshotItemAtIndex(itemIndex)
    if (!hasPendingOnlineChanges.value) markAsSaved(importFileName.value)
    return true
  }

  return { saveOnlineChanges, saveOnlineItemChanges }
}
