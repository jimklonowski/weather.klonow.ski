<script setup lang="ts">
const settings = useSettingsStore()

const preset = computed({
  get: () => settings.preset,
  set: (value) => {
    if (value !== 'custom') settings.applyPreset(value)
  }
})

const presetOptions = computed(() => [
  { label: 'US', value: 'us' as const },
  { label: 'Metric', value: 'metric' as const },
  ...(settings.preset === 'custom' ? [{ label: 'Custom', value: 'custom' as const }] : [])
])
</script>

<template>
  <USlideover
    title="Settings"
    description="Saved in this browser only. No account needed."
  >
    <button
      type="button"
      class="tui-btn h-10"
      aria-label="Settings"
    >
      <UIcon
        name="i-lucide-settings-2"
        class="size-4"
      />
    </button>

    <template #body>
      <div class="flex flex-col gap-8">
        <section class="flex flex-col gap-3">
          <TuiHeader
            as="h3"
            label="Units"
            fill
          />
          <SegmentedControl
            v-model="preset"
            label="Preset"
            :options="presetOptions"
          />
          <USeparator />
          <SegmentedControl
            :model-value="settings.units.temperature"
            label="Temperature"
            :options="[{ label: '°F', value: 'f' }, { label: '°C', value: 'c' }]"
            @update:model-value="settings.setUnit('temperature', $event)"
          />
          <SegmentedControl
            :model-value="settings.units.wind"
            label="Wind"
            :options="[{ label: 'mph', value: 'mph' }, { label: 'km/h', value: 'kmh' }, { label: 'm/s', value: 'ms' }, { label: 'kn', value: 'kn' }]"
            @update:model-value="settings.setUnit('wind', $event)"
          />
          <SegmentedControl
            :model-value="settings.units.pressure"
            label="Pressure"
            :options="[{ label: 'inHg', value: 'inhg' }, { label: 'hPa', value: 'hpa' }]"
            @update:model-value="settings.setUnit('pressure', $event)"
          />
          <SegmentedControl
            :model-value="settings.units.precipitation"
            label="Precipitation"
            :options="[{ label: 'in', value: 'in' }, { label: 'mm', value: 'mm' }]"
            @update:model-value="settings.setUnit('precipitation', $event)"
          />
          <SegmentedControl
            :model-value="settings.units.distance"
            label="Distance"
            :options="[{ label: 'mi', value: 'mi' }, { label: 'km', value: 'km' }]"
            @update:model-value="settings.setUnit('distance', $event)"
          />
        </section>

        <section class="flex flex-col gap-3">
          <TuiHeader
            as="h3"
            label="Time"
            fill
          />
          <SegmentedControl
            :model-value="settings.clock"
            label="Clock"
            :options="[{ label: '12-hour', value: '12h' }, { label: '24-hour', value: '24h' }]"
            @update:model-value="settings.setClock($event)"
          />
          <p class="text-small text-muted">
            Times are always shown in the time zone of the place you are viewing.
          </p>
        </section>

        <!-- The reader's dark/paper mode is the suite's, not this app's: one cookie for every app
             on the domain (SuiteModeToggle, base layer). The header has the same control. -->
        <section class="flex flex-col gap-3">
          <TuiHeader
            as="h3"
            label="Display"
            fill
          />
          <div class="flex items-center justify-between gap-4">
            <span class="text-small text-dim">Mode</span>
            <SuiteModeToggle />
          </div>
          <p class="text-small text-muted">
            Used by every app on klonow.ski.
          </p>
        </section>
      </div>
    </template>
  </USlideover>
</template>
