import { computed, ref, watch } from 'vue'
import {
  buildHierarchyLevel1Options,
  buildHierarchyLevel2Options,
  normalizeHierarchyFieldList,
  normalizeHierarchyValue,
  resolveHierarchyFieldsFromSettings,
} from '../domain/hierarchyConfig'

/**
 * Hierarchy view of the item list: which fields form level 1 and 2, the level-1 boxes, the selected
 * box and the expanded level-2 groups, in both modes.
 *
 * Online the hierarchy comes from the Strapi settings and a box's items are loaded on demand
 * (`loadBucket(level1Value) → Promise<boolean>`, false = nothing loaded, selection unchanged).
 * Offline it comes from the applied user config and all items are in memory, so boxes and groups
 * are counted from `rawItems`.
 *
 * `clearSelection()` and `clearSearchResults()` belong to composables created later; pass them as
 * late-bound arrows.
 */
export function useHierarchyNavigation({
  isOnlineSession,
  onlineSettings,
  appliedHierarchyFields,
  appliedFirstLevelStaticList,
  rawItems,
  onlineLevel1Options,
  onlineSelectedLevel1Value,
  loadBucket,
  clearSelection,
  clearSearchResults,
}) {
  const offlineSelectedLevel1Value = ref('')
  const hasSelectedLevel1 = ref(false)
  const expandedLevel2Values = ref([])

  const hierarchyFields = computed(() => {
    if (isOnlineSession.value) {
      return resolveHierarchyFieldsFromSettings(onlineSettings.value)
    }
    return normalizeHierarchyFieldList(appliedHierarchyFields.value)
  })
  const level1FieldKey = computed(() => hierarchyFields.value[0] || '')
  const level2FieldKey = computed(() => hierarchyFields.value[1] || '')
  const hierarchyEnabled = computed(() => Boolean(level1FieldKey.value && level2FieldKey.value))

  const level1Options = computed(() => {
    if (!hierarchyEnabled.value) return []
    if (isOnlineSession.value) {
      return onlineLevel1Options.value
    }
    return buildHierarchyLevel1Options(rawItems.value, level1FieldKey.value, appliedFirstLevelStaticList.value)
  })

  const selectedLevel1 = computed({
    get() {
      if (isOnlineSession.value) {
        return onlineSelectedLevel1Value.value
      }
      return offlineSelectedLevel1Value.value
    },
    set(nextValue) {
      const normalized = normalizeHierarchyValue(nextValue)
      if (isOnlineSession.value) {
        onlineSelectedLevel1Value.value = normalized
        return
      }
      offlineSelectedLevel1Value.value = normalized
    },
  })

  // The level-2 groups of the selected box, in display order.
  const availableLevel2Values = computed(() => {
    if (!hierarchyEnabled.value || !hasSelectedLevel1.value) return []
    return buildHierarchyLevel2Options(
      rawItems.value,
      level1FieldKey.value,
      level2FieldKey.value,
      selectedLevel1.value,
    ).map((entry) => entry.value)
  })

  // Offline the boxes are counted from the items: editing or removing items can remove the selected
  // box. Online the boxes come from the server and the selection is checked by `loadBucket`.
  // An empty string is a valid box (the unassigned bucket).
  const isOfflineSelectionValid = computed(() => {
    if (isOnlineSession.value || !hasSelectedLevel1.value) return true
    return level1Options.value.some((entry) => entry.value === selectedLevel1.value)
  })

  function resetSelection() {
    hasSelectedLevel1.value = false
    selectedLevel1.value = ''
    expandedLevel2Values.value = []
    clearSearchResults()
  }

  // Opens the first level-2 group of the selected box. Runs only when a box is opened, never on a
  // later change of the items, so "collapse all" stays collapsed.
  function expandInitial() {
    const [firstValue] = availableLevel2Values.value
    expandedLevel2Values.value = firstValue === undefined ? [] : [firstValue]
  }

  async function selectLevel1(value) {
    if (!hierarchyEnabled.value) return

    const normalizedLevel1Value = normalizeHierarchyValue(value)

    if (isOnlineSession.value) {
      const isLoaded = await loadBucket(normalizedLevel1Value)
      if (!isLoaded) return
    } else {
      clearSelection()
    }

    clearSearchResults()
    hasSelectedLevel1.value = true
    selectedLevel1.value = normalizedLevel1Value
    expandInitial()
  }

  function toggleLevel2(value) {
    const normalized = normalizeHierarchyValue(value)
    const nextSet = new Set(expandedLevel2Values.value.map((entry) => normalizeHierarchyValue(entry)))
    if (nextSet.has(normalized)) {
      nextSet.delete(normalized)
    } else {
      nextSet.add(normalized)
    }
    expandedLevel2Values.value = Array.from(nextSet)
  }

  function collapseAllLevel2() {
    expandedLevel2Values.value = []
  }

  // Turning the hierarchy off, or losing the selected box offline, closes the box.
  watch([hierarchyEnabled, isOfflineSelectionValid], ([isEnabled, isValid]) => {
    if (!isEnabled || !isValid) resetSelection()
  })

  // Groups that no longer exist (an edited level-2 value, a removed item) are dropped from the
  // expanded ones; groups that appear stay collapsed. Compared by content, not by item count.
  watch(
    () => JSON.stringify(availableLevel2Values.value),
    () => {
      const available = availableLevel2Values.value
      const kept = expandedLevel2Values.value.filter((entry) => available.includes(normalizeHierarchyValue(entry)))
      if (kept.length !== expandedLevel2Values.value.length) {
        expandedLevel2Values.value = kept
      }
    },
  )

  return {
    hierarchyFields,
    hierarchyEnabled,
    level1FieldKey,
    level2FieldKey,
    level1Options,
    selectedLevel1,
    hasSelectedLevel1,
    expandedLevel2Values,
    selectLevel1,
    expandInitial,
    toggleLevel2,
    collapseAllLevel2,
    resetSelection,
  }
}
