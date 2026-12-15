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
  <!-- The icons carry their own colors, clouds in near-white: on paper a 1px halo in the theme's
       muted ink keeps their edge. Keyed on the suite's data-mode, which is right from the server's first paint. -->
  <UIcon
    :name="name"
    :mode="animated ? 'svg' : 'css'"
    :role="decorative ? undefined : 'img'"
    :aria-label="decorative ? undefined : label"
    :aria-hidden="decorative ? 'true' : undefined"
    class="shrink-0 in-data-[mode=paper]:drop-shadow-[0_0_1px_var(--color-muted)]"
  />
</template>
