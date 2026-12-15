<script setup lang="ts" generic="T extends string">
/** A small single-choice control, built on tabs for keyboard and screen-reader support. */
const props = defineProps<{
  modelValue: T
  options: { label: string, value: T }[]
  label: string
}>()

const emit = defineEmits<{ 'update:modelValue': [value: T] }>()

const value = computed({
  get: () => props.modelValue as string,
  set: next => emit('update:modelValue', next as T)
})
</script>

<template>
  <div class="flex items-center justify-between gap-4">
    <span class="text-sm font-medium text-default">{{ label }}</span>
    <UTabs
      v-model="value"
      :items="options"
      :content="false"
      :aria-label="label"
      color="neutral"
      size="xs"
    />
  </div>
</template>
