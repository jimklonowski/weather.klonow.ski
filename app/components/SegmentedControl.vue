<script setup lang="ts" generic="T extends string">
/** A labelled single-choice row: the suite's tab strip (TuiTabs, base layer) with its label beside it. */
const props = defineProps<{
  modelValue: T
  options: { label: string, value: T }[]
  label: string
}>()

const emit = defineEmits<{ 'update:modelValue': [value: T] }>()

const value = computed({
  get: () => props.modelValue,
  set: next => emit('update:modelValue', next)
})

// Written out so Tailwind finds them: one equal cell per option.
const COLS: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4'
}
</script>

<template>
  <div class="flex items-center justify-between gap-4">
    <span class="text-small text-dim">{{ label }}</span>
    <TuiTabs
      v-model="value"
      :items="options"
      :cols="COLS[options.length] ?? 'grid-flow-col auto-cols-fr'"
      :aria-label="label"
      class="shrink-0"
    />
  </div>
</template>
