<script setup lang="ts">
defineProps<{
  label: string
  icon: string
  /** The station did not report this value; it comes from the forecast model. */
  estimated?: boolean
  /** The tile opens a panel of its own: its label becomes a button whose click area is the whole tile. */
  expandable?: boolean
  expanded?: boolean
  /** Id of that panel, while it is open. */
  controls?: string
}>()

defineEmits<{
  toggle: []
}>()
</script>

<template>
  <div
    class="relative flex flex-col gap-1.5 border border-line-soft bg-raised px-3.5 py-3"
    :class="{ 'transition-colors hover:bg-row-hover': expandable, 'bg-row-hover': expandable && expanded }"
  >
    <div class="flex items-center gap-1.5 text-label tracking-[0.12em] text-muted uppercase">
      <UIcon
        :name="icon"
        class="size-3.5 shrink-0"
      />
      <!-- The button is only the label, so that is all a screen reader calls it; its ::after is
           laid over the tile, which makes the whole tile the thing to click. -->
      <button
        v-if="expandable"
        type="button"
        class="cursor-pointer truncate uppercase after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent"
        :aria-expanded="expanded"
        :aria-controls="controls"
        @click="$emit('toggle')"
      >
        {{ label }}
      </button>
      <span
        v-else
        class="truncate"
      >{{ label }}</span>
      <UTooltip
        v-if="estimated"
        text="Not reported by the station. Estimated by the forecast model."
      >
        <span
          class="ms-auto cursor-help border border-line-input px-1 text-micro tracking-normal text-faint normal-case"
          tabindex="0"
        >est.</span>
      </UTooltip>
      <span
        v-if="expandable"
        aria-hidden="true"
        class="ms-auto"
        :class="expanded ? 'text-accent' : 'text-muted'"
      >{{ expanded ? '▾' : '▸' }}</span>
    </div>
    <!-- The figure in Departure Mono; a unit or a word after it (the slot's own span) is set back
         in the body face by its own `font-mono`. -->
    <div class="num-display flex flex-wrap items-baseline gap-x-1.5 text-tile leading-none">
      <slot />
    </div>
    <div class="text-meta text-muted">
      <slot name="detail" />
    </div>
  </div>
</template>
