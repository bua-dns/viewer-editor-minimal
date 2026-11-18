<script setup>
import { nextTick } from 'vue'
import { useAppConfigStore } from '../stores/useAppConfigStore'

const props = defineProps({
  // Key of the active tab.
  modelValue: { type: String, required: true },
  // [{ key, labelHandle, fallback }]; each tab controls the panel with id `panel-<key>`.
  tabs: { type: Array, required: true },
})

const emit = defineEmits(['update:modelValue'])

const { t } = useAppConfigStore()

function selectTab(key) {
  emit('update:modelValue', key)
}

// WAI-ARIA tabs pattern: with the keyboard, focus follows the selection.
function selectAndFocusTab(key) {
  selectTab(key)
  nextTick(() => document.getElementById(`tab-${key}`)?.focus())
}

function onTabKeydown(event, key) {
  const keys = props.tabs.map((tab) => tab.key)
  const currentIndex = keys.indexOf(key)
  if (currentIndex === -1) return

  if (event.key === 'ArrowRight') {
    event.preventDefault()
    selectAndFocusTab(keys[(currentIndex + 1) % keys.length])
    return
  }

  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    selectAndFocusTab(keys[(currentIndex - 1 + keys.length) % keys.length])
    return
  }

  if (event.key === 'Home') {
    event.preventDefault()
    selectAndFocusTab(keys[0])
    return
  }

  if (event.key === 'End') {
    event.preventDefault()
    selectAndFocusTab(keys[keys.length - 1])
    return
  }

  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    selectTab(key)
  }
}
</script>

<template>
  <nav class="app-tabs" role="tablist" :aria-label="t('appTabsAria', 'App sections')">
    <button v-for="tab in tabs" :id="`tab-${tab.key}`" :key="tab.key" type="button" class="app-tab-btn"
      role="tab" :aria-controls="`panel-${tab.key}`" :aria-selected="modelValue === tab.key"
      :tabindex="modelValue === tab.key ? 0 : -1" :class="{ active: modelValue === tab.key }"
      @click="selectTab(tab.key)" @keydown="onTabKeydown($event, tab.key)">
      {{ t(tab.labelHandle, tab.fallback) }}
    </button>
  </nav>
</template>
