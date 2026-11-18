<script setup>
import { useAppConfigStore } from '../stores/useAppConfigStore'

const { showLanguageSwitch, language, setLanguage, t } = useAppConfigStore()
</script>

<template>
  <div v-if="showLanguageSwitch" class="language-switch" :aria-label="t('languageSwitchAria', 'Sprache waehlen')">
    <button type="button" class="lang-btn" :class="{ active: language === 'de' }" @click="setLanguage('de')">
      {{ t('languageButtonDe', 'DE') }}
    </button>
    <button type="button" class="lang-btn" :class="{ active: language === 'en' }" @click="setLanguage('en')">
      {{ t('languageButtonEn', 'EN') }}
    </button>
  </div>
</template>
