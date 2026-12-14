<script setup>
import { ref, watch } from 'vue'
import { useAppConfigStore } from '../stores/useAppConfigStore'
import { useOnlineUpdatesStore } from '../stores/useOnlineUpdatesStore'
import { getDerivedExportKeys, getDerivedValueProviders } from '../plugins/derivedValues'
import DerivedValuesPanel from './DerivedValuesPanel.vue'
import ItemFieldEditor from './ItemFieldEditor.vue'
import SecondaryItemsSection from './SecondaryItemsSection.vue'
import maximizeIcon from '../assets/icons/maximize-2.svg'
import minimizeIcon from '../assets/icons/minimize-2.svg'

// Editing area of the selected item: navigation, actions, scan and field editors.
const props = defineProps({
  selectedRawItem: { type: Object, required: true },
  selectedViewItem: { type: Object, default: null },
  // Items reachable by prev/next and the position of the selected one among them (-1 if none).
  navigableCount: { type: Number, required: true },
  selectedIndex: { type: Number, required: true },
  canGoPrevious: { type: Boolean, required: true },
  canGoNext: { type: Boolean, required: true },
  isExtended: { type: Boolean, required: true },
  hasScanField: { type: Boolean, required: true },
  hierarchyFields: { type: Array, required: true },
  isSuspended: { type: Boolean, required: true },
  candidateAutosuggestPrefills: { type: Object, required: true },
  isEditableSimpleValue: { type: Function, required: true },
  looksLikeImageUrl: { type: Function, required: true },
  // useSecondaryItems() and useItemDerivation(), each wrapped in reactive().
  secondaryItems: { type: Object, required: true },
  derivation: { type: Object, required: true },
  // "Save item": shown when `canSaveItem`; `saveItem(item)` saves only that item's pending changes.
  canSaveItem: { type: Boolean, required: true },
  itemHasPendingChanges: { type: Boolean, required: true },
  saveItem: { type: Function, required: true },
})

const emit = defineEmits([
  'previous',
  'next',
  'toggle-extended',
  'close',
  'field-change',
  'accept-candidate',
  'toggle-suspend',
  'open-lightbox',
  'record-copied',
  'forget-copied',
])

const { t, dataInspectionMode } = useAppConfigStore()
const { saveStatus: onlineSaveStatus } = useOnlineUpdatesStore()

// Plugins register their providers before the app mounts; the list does not change afterwards.
const derivedValueProviders = getDerivedValueProviders()
// Fields holding the copied derived values: shown on the right, not as a field on the left.
const derivedExportKeys = getDerivedExportKeys()

const scanImageLoadFailed = ref(false)
const isSavingItem = ref(false)

// Another item or another scan: the failure of the previous image no longer applies. Replacing the
// items replaces the item objects too, so this also covers a new data set.
watch(
  [() => props.selectedRawItem, () => props.selectedRawItem?.scan],
  () => {
    scanImageLoadFailed.value = false
  },
)

async function onSaveItem() {
  if (isSavingItem.value) return
  isSavingItem.value = true
  try {
    await props.saveItem(props.selectedRawItem)
  } finally {
    isSavingItem.value = false
  }
}

function onSuspendChange(event) {
  const uid = props.selectedViewItem?._uid
  if (!uid) return
  emit('toggle-suspend', { uid, checked: event.target.checked })
}

function onFieldChange(...args) {
  emit('field-change', ...args)
}

function onAcceptCandidate(payload) {
  emit('accept-candidate', payload)
}
</script>

<template>
  <aside class="sidebar-panel">
    <div class="sidebar-head">
      <div class="sidebar-nav" v-if="navigableCount > 1">
        <button type="button" :disabled="!canGoPrevious" @click="emit('previous')"
          :aria-label="t('sidebarPreviousItemAria', 'Vorheriges Item')">
          ←
        </button>
        <span class="scan-nav-index">{{ t('sidebarScanCounterPrefix', 'Scan') }} {{ selectedIndex + 1 }}
          /
          {{ navigableCount }}</span>
        <button type="button" :disabled="!canGoNext" @click="emit('next')"
          :aria-label="t('sidebarNextItemAria', 'Naechstes Item')">
          →
        </button>
      </div>
      <button v-if="!isExtended" type="button" class="sidebar-extend-toggle"
        @click="emit('toggle-extended')"
        :aria-label="t('sidebarExtendAria', 'Editierbereich auf volle Breite erweitern')"
        :title="t('sidebarExtendLabel', 'Volle Breite')">
        <img :src="maximizeIcon" alt="" aria-hidden="true" class="sidebar-toggle-icon" />
      </button>
      <button v-else type="button" class="sidebar-extend-toggle" @click="emit('toggle-extended')"
        :aria-label="t('sidebarCollapseAria', 'Editierbereich auf Standardbreite reduzieren')"
        :title="t('sidebarCollapseLabel', 'Standardbreite')">
        <img :src="minimizeIcon" alt="" aria-hidden="true" class="sidebar-toggle-icon" />
      </button>
      <div class="sidebar-head-actions">
        <button v-if="canSaveItem" type="button" class="sidebar-derive-button"
          :disabled="!itemHasPendingChanges || isSavingItem || onlineSaveStatus === 'saving'"
          :title="t('sidebarSaveItemTitle', 'Saves only the changes of this item')"
          @click="onSaveItem">
          {{ isSavingItem ? t('onlineSavePending', 'Saving...') : t('sidebarSaveItem', 'Save item') }}
        </button>
        <button v-if="derivation.canDerive" type="button" class="sidebar-derive-button"
          @click="derivation.openDerivation">
          {{ derivation.actionLabel }}
        </button>
        <label class="sidebar-suspend-toggle" for="sidebar-suspend-editing">
          <span>{{ t('suspendEditingLabel', 'Bearbeitung aussetzen') }}</span>
          <input
            :key="selectedViewItem?._uid || 'sidebar-suspend-editing'"
            id="sidebar-suspend-editing"
            type="checkbox"
            :checked="isSuspended"
            @change="onSuspendChange"
          />
        </label>
        <button type="button" class="sidebar-close" @click="emit('close')"
          :aria-label="t('sidebarCloseAria', 'Sidebar schliessen')">
          ×
        </button>
      </div>
    </div>
    <div class="sidebar-content">
      <div class="sidebar-detail-grid" :class="{ 'sidebar-detail-grid-no-scan': !hasScanField }">
        <div v-if="hasScanField" class="scan-column">
          <div class="scan-preview-wrap" v-if="looksLikeImageUrl(selectedRawItem.scan)">
            <img v-if="!scanImageLoadFailed" :src="selectedRawItem.scan"
              :alt="t('scanPreviewAlt', 'Scan Vorschau')" class="scan-preview"
              @error="scanImageLoadFailed = true" @click="emit('open-lightbox', selectedRawItem.scan)" />
            <div v-else class="scan-fallback">{{ t('scanUnavailable', 'Scan nicht verfuegbar') }}</div>
          </div>
          <div v-else class="scan-fallback">{{ t('scanUnavailable', 'Scan nicht verfuegbar') }}</div>
          <ItemFieldEditor v-if="hierarchyFields.length" :key="`hierarchy-${selectedViewItem?._uid}`"
            class="sidebar-hierarchy-fields" :selected-raw-item="selectedRawItem"
            :include-keys="hierarchyFields"
            :is-editable-simple-value="isEditableSimpleValue" @field-change="onFieldChange"
            @accept-candidate="onAcceptCandidate" />
          <ItemFieldEditor :key="selectedViewItem?._uid" class="sidebar-checkbox-fields" :selected-raw-item="selectedRawItem"
            :include-configured-types="['checkbox']"
            :exclude-keys="hierarchyFields"
            :is-editable-simple-value="isEditableSimpleValue" @field-change="onFieldChange"
            @accept-candidate="onAcceptCandidate" />
        </div>

        <!-- Keyed per item: leaving an item unmounts its editors, so a pending Wikidata pick is
          aborted instead of being written to the next item. -->
        <div class="sidebar-field-column">
          <!-- Left the field editors, right the values plugins derive from them (if any). -->
          <div class="sidebar-field-split" :class="{ 'sidebar-field-split-derived': derivedValueProviders.length }">
            <div class="sidebar-field-editors">
              <ItemFieldEditor :key="selectedViewItem?._uid" :selected-raw-item="selectedRawItem"
                :exclude-configured-types="hasScanField ? ['checkbox'] : []"
                :exclude-keys="[...(hasScanField ? hierarchyFields : []), ...derivedExportKeys]"
                :show-raw-data-dev-preview="dataInspectionMode"
                :raw-data-toggle-label="t('rawDataToggleLabel', 'show raw data')"
                :raw-data-hide-label="t('rawDataHideLabel', 'hide raw data')"
                :copy-raw-data-label="t('copyRawDataLabel', 'Copy raw data')"
                :candidate-apply-to-label="t('candidateApplyToLabel', 'Uebernehmen in')"
                :candidate-choose-target-label="t('candidateChooseTargetLabel', 'Bitte Ziel-Feld in Konfiguration waehlen')"
                :candidate-autosuggest-prefills="candidateAutosuggestPrefills"
                :is-editable-simple-value="isEditableSimpleValue" @field-change="onFieldChange"
                @accept-candidate="onAcceptCandidate" />
            </div>
            <DerivedValuesPanel v-if="derivedValueProviders.length" class="sidebar-derived-values"
              :item="selectedRawItem" :providers="derivedValueProviders"
              @record-copied="emit('record-copied', $event)" @forget-copied="emit('forget-copied', $event)" />
          </div>
          <SecondaryItemsSection v-if="secondaryItems.sections.length" :linked="secondaryItems"
            :is-editable-simple-value="isEditableSimpleValue" :can-save="canSaveItem" />
        </div>
      </div>
    </div>
  </aside>
</template>
