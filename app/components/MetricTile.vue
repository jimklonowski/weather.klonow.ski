<script setup lang="ts">
defineProps<{
  label: string
  icon: string
  /** The station did not report this value; it comes from the forecast model. */
  estimated?: boolean
}>()
</script>

<template>
  <div class="flex flex-col gap-1 rounded-2xl border border-default bg-default p-4">
    <div class="flex items-center gap-1.5 text-sm font-medium text-muted">
      <UIcon
        :name="icon"
        class="size-4 shrink-0"
      />
      <span>{{ label }}</span>
      <UTooltip
        v-if="estimated"
        text="Not reported by the station. Estimated by the forecast model."
      >
        <UBadge
          label="est."
          color="neutral"
          variant="subtle"
          size="sm"
          class="ms-auto cursor-help"
          tabindex="0"
        />
      </UTooltip>
    </div>
    <div class="font-display text-2xl font-semibold text-highlighted tabular-nums">
      <slot />
    </div>
    <div class="text-sm text-muted">
      <slot name="detail" />
    </div>
  </div>
</template>
