<script setup lang="ts">
import type { ConditionCode } from '#shared/types/weather'
import { conditionIcon, conditionLabel } from '#shared/utils/conditions'

const props = withDefaults(defineProps<{
  condition: ConditionCode
  isDay?: boolean | null
  /** Inline the SVG so its animation plays. Use for a few large icons only. */
  animated?: boolean
  /** Hide from assistive tech when the condition is also written out next to the icon. */
  decorative?: boolean
}>(), { isDay: true })

const name = computed(() => conditionIcon(props.condition, props.isDay))
const label = computed(() => conditionLabel(props.condition, props.isDay))
</script>

<template>
  <UIcon
    :name="name"
    :mode="animated ? 'svg' : 'css'"
    :role="decorative ? undefined : 'img'"
    :aria-label="decorative ? undefined : label"
    :aria-hidden="decorative ? 'true' : undefined"
    class="shrink-0 drop-shadow-xs dark:drop-shadow-none"
  />
</template>
