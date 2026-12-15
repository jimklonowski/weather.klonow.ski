<script setup lang="ts">
defineProps<{
  label: string
  icon: string
  /** The station did not report this value; it comes from the forecast model. */
  estimated?: boolean
}>()
</script>

<template>
  <div class="flex flex-col gap-1.5 border border-line-soft bg-raised px-3.5 py-3">
    <div class="flex items-center gap-1.5 text-label tracking-[0.12em] text-muted uppercase">
      <UIcon
        :name="icon"
        class="size-3.5 shrink-0"
      />
      <span class="truncate">{{ label }}</span>
      <UTooltip
        v-if="estimated"
        text="Not reported by the station. Estimated by the forecast model."
      >
        <span
          class="ms-auto cursor-help border border-line-input px-1 text-micro tracking-normal text-faint normal-case"
          tabindex="0"
        >est.</span>
      </UTooltip>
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
