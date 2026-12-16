<script setup>
import { useAppConfigStore } from '../stores/useAppConfigStore'
import { DATE_BLOCK_PARTS } from '../domain/dateBlock'

// Editor of a date block (field type `date`): display date, earliest and latest date as three text
// inputs. Every keystroke emits the whole block; the field registry turns an emptied block into null.
const props = defineProps({
  fieldId: { type: String, required: true },
  modelValue: { type: Object, default: null },
  readOnly: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue'])

const { t } = useAppConfigStore()

const PART_LABELS = {
  date_display: ['dateBlockDisplayLabel', 'Datum (Anzeige)'],
  date_earliest: ['dateBlockEarliestLabel', 'frühestens'],
  date_latest: ['dateBlockLatestLabel', 'spätestens'],
}

// The first input takes the field id, so the field's own label focuses it.
function inputId(part, index) {
  return index === 0 ? props.fieldId : `${props.fieldId}-${part}`
}

function partValue(part) {
  return props.modelValue?.[part] ?? ''
}

function onPartInput(part, event) {
  emit('update:modelValue', { ...props.modelValue, [part]: event.target.value })
}
</script>

<template>
  <div class="date-block-field">
    <div v-for="(part, index) in DATE_BLOCK_PARTS" :key="part" class="date-block-part">
      <label :for="inputId(part, index)" class="date-block-part-label">{{ t(...PART_LABELS[part]) }}</label>
      <input
        :id="inputId(part, index)"
        type="text"
        :value="partValue(part)"
        :readonly="readOnly"
        @input="onPartInput(part, $event)"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.date-block-field {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
  gap: 0.5rem;
  min-width: 0;
}

.date-block-part {
  display: grid;
  gap: 0.2rem;
  min-width: 0;
}

.date-block-part-label {
  font-size: 0.8rem;
  color: var(--ve-color-text-muted);
}
</style>
