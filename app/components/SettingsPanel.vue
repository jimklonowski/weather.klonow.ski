<script setup lang="ts">
const settings = useSettingsStore()
const colorMode = useColorMode()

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

const theme = computed({
  get: () => colorMode.preference as 'system' | 'light' | 'dark',
  set: (value) => {
    colorMode.preference = value
  }
})
</script>

<template>
  <USlideover
    title="Settings"
    description="Saved in this browser only. No account needed."
  >
    <UButton
      icon="i-lucide-settings-2"
      color="neutral"
      variant="ghost"
      aria-label="Settings"
    />

    <template #body>
      <div class="space-y-8">
        <section class="space-y-3">
          <h3 class="text-xs font-semibold tracking-wide text-muted uppercase">
            Units
          </h3>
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

        <section class="space-y-3">
          <h3 class="text-xs font-semibold tracking-wide text-muted uppercase">
            Time
          </h3>
          <SegmentedControl
            :model-value="settings.clock"
            label="Clock"
            :options="[{ label: '12-hour', value: '12h' }, { label: '24-hour', value: '24h' }]"
            @update:model-value="settings.setClock($event)"
          />
          <p class="text-sm text-muted">
            Times are always shown in the time zone of the place you are viewing.
          </p>
        </section>

        <section class="space-y-3">
          <h3 class="text-xs font-semibold tracking-wide text-muted uppercase">
            Appearance
          </h3>
          <ClientOnly>
            <SegmentedControl
              v-model="theme"
              label="Theme"
              :options="[{ label: 'System', value: 'system' }, { label: 'Light', value: 'light' }, { label: 'Dark', value: 'dark' }]"
            />
          </ClientOnly>
        </section>
      </div>
    </template>
  </USlideover>
</template>
