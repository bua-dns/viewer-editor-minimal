<script setup>
import { useAppConfigStore } from '../stores/useAppConfigStore'
import { useModalKeyboard } from '../composables/useModalKeyboard'
import { useModalFocus } from '../composables/useModalFocus'
import { usePendingOnlineChangesGuard } from '../composables/usePendingOnlineChangesGuard'

// Asks before unsaved online changes are discarded; mounted once in App.vue. The question comes
// from usePendingOnlineChangesGuard().confirmDiscardPendingOnlineChanges(reason).
const dialogTitleId = 'confirm-discard-dialog-title'
const dialogDescriptionId = 'confirm-discard-dialog-description'

const { t } = useAppConfigStore()
const { discardRequest, answerDiscardRequest } = usePendingOnlineChangesGuard()

const isOpen = () => Boolean(discardRequest.value)

function onCancel() {
  answerDiscardRequest(false)
}

function onConfirm() {
  answerDiscardRequest(true)
}

const { modalRef, trapFocus } = useModalFocus({ isOpen })
useModalKeyboard({ isOpen, onClose: onCancel })
</script>

<template>
  <div v-if="discardRequest" class="confirm-discard-backdrop" @click.self="onCancel">
    <div
      ref="modalRef"
      class="confirm-discard-modal"
      role="alertdialog"
      aria-modal="true"
      :aria-labelledby="dialogTitleId"
      :aria-describedby="dialogDescriptionId"
      tabindex="-1"
      @keydown="trapFocus"
    >
      <h2 :id="dialogTitleId">{{ t('onlineDiscardPendingTitle', 'Discard unsaved changes?') }}</h2>
      <p :id="dialogDescriptionId">
        {{ t('onlineDiscardPendingConfirm', 'Unsaved online changes will be discarded. Continue?') }}
      </p>
      <div class="confirm-discard-actions">
        <button type="button" class="transfer-btn transfer-btn-mode" @click="onCancel">
          {{ t('cancel', 'Abbrechen') }}
        </button>
        <button type="button" class="transfer-btn transfer-btn-reset" @click="onConfirm">
          {{ t('onlineDiscardPendingConfirmButton', 'Discard changes') }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.confirm-discard-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: var(--ve-color-backdrop);
  display: grid;
  place-items: center;
  padding: var(--ve-space-4);
}

.confirm-discard-modal {
  width: min(92vw, 480px);
  background: var(--ve-color-white);
  border: 1px solid var(--ve-color-border-default);
  border-radius: 12px;
  padding: var(--ve-space-4);
  display: grid;
  gap: var(--ve-space-3);
}

.confirm-discard-modal h2 {
  margin: 0;
  font-size: 1.2rem;
}

.confirm-discard-modal p {
  margin: 0;
}

.confirm-discard-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--ve-space-2);
}
</style>
