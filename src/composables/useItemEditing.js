import { computed, ref, watch } from 'vue'

/**
 * Editing the loaded items: field changes and copied derived values (both with the online delta
 * tracking), creating items online and offline, suspending an item (with auto-advance) and accepting
 * a candidate value.
 *
 * @param {object} deps
 * - from useViewerData: refs `rawItems`, `importSnapshot`, `selectedViewItem`,
 *   `suspendedItemIndices`, `searchQuery`; functions `updateField`, `recordCopiedValues`,
 *   `forgetCopiedValues`, `selectItem`, `toggleSuspendEditingByUid`, `appendOnlineDraftItem`,
 *   `appendLocalItem`
 * - `navigableViewItems`: the items prev/next and the auto-advance move through (useCollectionSearch)
 * - `isOnlineSession`, `appMode`, `activeItemsPath`, `appliedUserConfigFields`: refs
 * - `trackOnlineFieldChange`, `trackOnlineDraftCreate`: from useOnlineUpdatesStore
 */
export function useItemEditing({
  rawItems,
  importSnapshot,
  selectedViewItem,
  suspendedItemIndices,
  searchQuery,
  updateField,
  recordCopiedValues,
  forgetCopiedValues,
  selectItem,
  toggleSuspendEditingByUid,
  appendOnlineDraftItem,
  appendLocalItem,
  navigableViewItems,
  isOnlineSession,
  appMode,
  activeItemsPath,
  appliedUserConfigFields,
  trackOnlineFieldChange,
  trackOnlineDraftCreate,
}) {
  const candidateAutosuggestPrefills = ref({})
  let candidateAutosuggestPrefillToken = 0

  const availableFieldKeys = computed(() => {
    const keys = new Set()
    rawItems.value.forEach((item) => {
      Object.keys(item || {}).forEach((key) => {
        if (key === 'scan' || key === 'suspendEditing') return
        if (key === '__onlineMeta') return
        keys.add(key)
      })
    })
    return Array.from(keys)
  })

  const hasScanField = computed(() =>
    rawItems.value.some((item) => Object.prototype.hasOwnProperty.call(item || {}, 'scan')),
  )

  const isSelectedItemSuspended = computed(() => {
    const selectedIndex = selectedViewItem.value?._index
    if (!Number.isInteger(selectedIndex)) return false
    return suspendedItemIndices.value.includes(selectedIndex)
  })

  // The baseline an online change is measured against: the loaded state, or nothing for a new item.
  function onlineSnapshotOf(item, index) {
    if (item.__onlineMeta?.isDraft === true) return {}
    return importSnapshot.value[index]
  }

  // A key the change removed from the item is sent as null when the server has it, so it is cleared.
  function trackedValueOf(item, snapshotItem, key) {
    if (Object.prototype.hasOwnProperty.call(item, key)) return item[key]
    return Object.prototype.hasOwnProperty.call(snapshotItem, key) ? null : undefined
  }

  // Records a change of `key` on the item at `index` as an online delta (online sessions only).
  function trackOnlineChange(index, key) {
    if (!isOnlineSession.value || !Number.isInteger(index)) return

    const currentItem = rawItems.value[index]
    if (!currentItem) return

    const snapshotItem = onlineSnapshotOf(currentItem, index)
    if (!snapshotItem) return

    trackOnlineFieldChange({
      item: currentItem,
      snapshotItem,
      key,
      nextValue: trackedValueOf(currentItem, snapshotItem, key),
    })
  }

  function onFieldChange(key, value, configuredType) {
    const selectedIndex = selectedViewItem.value?._index
    if (updateField(key, value, configuredType)) trackOnlineChange(selectedIndex, key)
  }

  // Copied derived values (`exportKey` of a plugin) are a change of that field like any other.
  function onRecordCopied(key, values) {
    const selectedIndex = selectedViewItem.value?._index
    if (recordCopiedValues(key, values)) trackOnlineChange(selectedIndex, key)
  }

  function onForgetCopied(key, valueKeys) {
    const selectedIndex = selectedViewItem.value?._index
    if (forgetCopiedValues(key, valueKeys)) trackOnlineChange(selectedIndex, key)
  }

  const canCreateOnlineItem = computed(() => isOnlineSession.value && Boolean(activeItemsPath.value))

  function onCreateOnlineItem() {
    if (!canCreateOnlineItem.value) return

    const nextUid = appendOnlineDraftItem({
      fieldConfigs: appliedUserConfigFields.value || {},
      itemsPath: activeItemsPath.value,
      includeScan: hasScanField.value,
    })

    const draftItem = rawItems.value[rawItems.value.length - 1]
    if (draftItem) {
      trackOnlineDraftCreate({ item: draftItem })
    }
    selectItem(nextUid)
  }

  // Offline, new items can be created as soon as a field config is applied, also without loaded data.
  const canCreateLocalItem = computed(
    () => appMode.value === 'offline' && Object.keys(appliedUserConfigFields.value || {}).length > 0,
  )
  const canCreateItem = computed(() => canCreateOnlineItem.value || canCreateLocalItem.value)

  function onCreateItem() {
    if (appMode.value === 'online') {
      onCreateOnlineItem()
      return
    }
    if (!canCreateLocalItem.value) return

    const nextUid = appendLocalItem({
      fieldConfigs: appliedUserConfigFields.value,
      includeScan: hasScanField.value,
    })
    searchQuery.value = ''
    selectItem(nextUid)
  }

  // The item after `uid` among the navigable ones, or null at the end.
  function nextNavigableUid(uid) {
    const currentIndex = navigableViewItems.value.findIndex((item) => item._uid === uid)
    if (currentIndex === -1) return null
    return navigableViewItems.value[currentIndex + 1]?._uid || null
  }

  // Suspending the selected item moves on to the next navigable one; the last one stays selected.
  function onSuspendEditingToggle({ uid, checked }) {
    const shouldAutoSelectNext = Boolean(checked) && selectedViewItem.value?._uid === uid
    const nextUid = shouldAutoSelectNext ? nextNavigableUid(uid) : null

    toggleSuspendEditingByUid(uid, checked)

    if (nextUid) {
      selectItem(nextUid)
    }
  }

  function onAcceptCandidate({ targetField, candidateValue, targetConfiguredType }) {
    const normalizedTargetField = String(targetField || '').trim()
    if (!normalizedTargetField) return

    const normalizedCandidateValue =
      typeof candidateValue === 'string' ? candidateValue : String(candidateValue ?? '')

    if (targetConfiguredType === 'wikidata-autosuggest') {
      candidateAutosuggestPrefillToken += 1
      candidateAutosuggestPrefills.value = {
        ...candidateAutosuggestPrefills.value,
        [normalizedTargetField]: {
          value: normalizedCandidateValue.trim(),
          token: candidateAutosuggestPrefillToken,
        },
      }
      return
    }

    onFieldChange(normalizedTargetField, normalizedCandidateValue, targetConfiguredType)
  }

  // Accepted candidates belong to the item they were accepted on. Not keyed by uid: selecting the same
  // item again must not bring them back, they would start the Wikidata search again. Resuming a
  // suspended item on selection happens in useViewerData.selectItem.
  watch(
    () => selectedViewItem.value?._uid || null,
    () => {
      candidateAutosuggestPrefills.value = {}
    },
  )

  return {
    availableFieldKeys,
    hasScanField,
    isSelectedItemSuspended,
    candidateAutosuggestPrefills,
    onFieldChange,
    onRecordCopied,
    onForgetCopied,
    canCreateItem,
    onCreateItem,
    onSuspendEditingToggle,
    onAcceptCandidate,
  }
}
