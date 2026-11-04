<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import MIcon from './MIcon.vue'

const props = defineProps<{
  modelValue: string | number
  label: string
  type?: 'text' | 'number' | 'url'
  supporting?: string
  error?: string | false
  icon?: string
  mono?: boolean
  placeholder?: string
  min?: number
  max?: number
  dense?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [string | number] }>()
const id = useId()
const focused = ref(false)
const input = ref<HTMLInputElement>()
const populated = computed(() => String(props.modelValue ?? '') !== '' || !!props.placeholder)

function onInput(e: Event) {
  const v = (e.target as HTMLInputElement).value
  if (props.type === 'number') {
    const n = Number(v)
    emit('update:modelValue', v === '' || Number.isNaN(n) ? v : n)
  } else emit('update:modelValue', v)
}

defineExpose({ input })
</script>

<template>
  <div class="m-tf" :class="{ focused, populated, error: !!error, dense, 'has-icon': icon }">
    <div class="box" @click="input?.focus()">
      <MIcon v-if="icon" :path="icon" :size="20" class="lead" />
      <input
        :id="id"
        ref="input"
        class="body-large"
        :class="{ mono }"
        :type="type === 'number' ? 'text' : type ?? 'text'"
        :inputmode="type === 'number' ? 'numeric' : undefined"
        :value="modelValue"
        :placeholder="placeholder"
        :aria-invalid="!!error"
        :aria-describedby="supporting || error ? id + '-s' : undefined"
        spellcheck="false"
        autocomplete="off"
        @input="onInput"
        @focus="focused = true"
        @blur="focused = false"
      />
      <slot name="trailing" />
      <label :for="id" class="label">{{ label }}</label>
      <span class="outline" />
    </div>
    <div v-if="error || supporting" :id="id + '-s'" class="supporting body-small">{{ error || supporting }}</div>
  </div>
</template>

<style scoped>
.m-tf { min-width: 0; }
.box {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 56px;
  padding: 0 12px 0 16px;
  border-radius: var(--md-sys-shape-xs);
  cursor: text;
}
.dense .box { height: 48px; }
.has-icon .box { padding-left: 12px; }
input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: none;
  outline: none;
  background: transparent;
  color: var(--md-sys-color-on-surface);
  caret-color: var(--md-sys-color-primary);
  padding: 0;
}
input.mono { font-family: var(--md-ref-typeface-mono); font-size: 14px; }
input::placeholder { color: var(--md-sys-color-on-surface-variant); opacity: 0.7; }
.outline {
  position: absolute;
  inset: 0;
  border: 1px solid var(--md-sys-color-outline);
  border-radius: inherit;
  pointer-events: none;
  transition: border-color var(--md-sys-motion-short) linear;
}
.box:hover .outline { border-color: var(--md-sys-color-on-surface); }
.focused .outline { border: 2px solid var(--md-sys-color-primary); }
.error .outline { border-color: var(--md-sys-color-error); }
.label {
  position: absolute;
  left: 16px;
  top: 50%;
  padding: 0 4px;
  margin-left: -4px;
  transform: translateY(-50%);
  color: var(--md-sys-color-on-surface-variant);
  font: 400 16px/24px var(--md-ref-typeface-plain);
  pointer-events: none;
  white-space: nowrap;
  max-width: calc(100% - 32px);
  overflow: hidden;
  text-overflow: ellipsis;
  transition: all 200ms var(--md-sys-motion-standard);
  background: transparent;
}
.has-icon .label { left: 44px; }
.focused .label, .populated .label {
  top: 0;
  left: 12px;
  margin-left: 0;
  font-size: 12px;
  line-height: 16px;
  background: var(--label-bg, var(--md-sys-color-surface-container-low));
}
.focused .label { color: var(--md-sys-color-primary); }
.error .label, .error .supporting { color: var(--md-sys-color-error); }
.lead { color: var(--md-sys-color-on-surface-variant); }
.supporting { padding: 4px 16px 0; color: var(--md-sys-color-on-surface-variant); }
</style>
