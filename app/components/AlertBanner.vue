<script setup lang="ts">
import type { AlertsResult, WeatherAlert } from '#shared/types/weather'

const props = defineProps<{
  alerts: AlertsResult
  timezone: string
  /** A request for alerts is in flight and none have been loaded yet. */
  pending?: boolean
}>()

const format = useWeatherFormat()

const open = ref(false)
const active = ref<WeatherAlert | null>(null)

function show(alert: WeatherAlert) {
  active.value = alert
  open.value = true
}

function tone(alert: WeatherAlert): 'error' | 'warning' | 'info' {
  if (alert.severity === 'extreme' || alert.severity === 'severe') return 'error'
  return alert.severity === 'moderate' ? 'warning' : 'info'
}

function until(alert: WeatherAlert): string | null {
  const end = alert.ends ?? alert.expires
  return end ? `Until ${format.dateTime(end, props.timezone)}` : null
}

function summary(alert: WeatherAlert): string {
  return [until(alert), alert.sender ? `Issued by ${alert.sender}` : null].filter(Boolean).join(' · ')
}

/** NWS text is hard-wrapped; blank lines separate paragraphs. */
function paragraphs(text: string | null): string[] {
  return (text ?? '').split(/\n\s*\n/).map(part => part.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)
}
</script>

<template>
  <section
    v-if="alerts.alerts.length || (alerts.supported && alerts.status === 'unavailable')"
    aria-label="Weather alerts"
    class="space-y-2"
  >
    <UAlert
      v-for="alert in alerts.alerts"
      :key="alert.id"
      :color="tone(alert)"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :title="alert.event"
      :description="summary(alert)"
      orientation="horizontal"
      :actions="[{ label: 'Details', color: 'neutral', variant: 'outline', onClick: () => show(alert) }]"
    />

    <UAlert
      v-if="alerts.supported && alerts.status === 'unavailable' && pending"
      color="neutral"
      variant="subtle"
      icon="i-lucide-loader-circle"
      title="Checking for official alerts…"
      :ui="{ icon: 'animate-spin motion-reduce:animate-none' }"
    />

    <UAlert
      v-else-if="alerts.supported && alerts.status === 'unavailable'"
      color="neutral"
      variant="subtle"
      icon="i-lucide-cloud-off"
      title="Alerts could not be loaded"
      description="The National Weather Service did not respond. Check weather.gov for active alerts."
      orientation="horizontal"
      :actions="[{ label: 'weather.gov', color: 'neutral', variant: 'outline', to: 'https://www.weather.gov/', target: '_blank' }]"
    />

    <UModal
      v-model:open="open"
      :title="active?.event ?? 'Alert'"
      :description="active ? summary(active) : undefined"
      scrollable
    >
      <template #body>
        <div
          v-if="active"
          class="space-y-4 text-sm text-default"
        >
          <p
            v-if="active.headline"
            class="font-medium text-highlighted"
          >
            {{ active.headline }}
          </p>

          <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <template v-if="active.onset ?? active.effective">
              <dt class="text-muted">
                Starts
              </dt>
              <dd>{{ format.dateTime((active.onset ?? active.effective)!, timezone) }}</dd>
            </template>
            <template v-if="active.ends ?? active.expires">
              <dt class="text-muted">
                Ends
              </dt>
              <dd>{{ format.dateTime((active.ends ?? active.expires)!, timezone) }}</dd>
            </template>
            <template v-if="active.areaDescription">
              <dt class="text-muted">
                Area
              </dt>
              <dd>{{ active.areaDescription }}</dd>
            </template>
            <template v-if="active.severity !== 'unknown'">
              <dt class="text-muted">
                Severity
              </dt>
              <dd class="capitalize">
                {{ active.severity }}<span v-if="active.certainty"> · {{ active.certainty.toLowerCase() }}</span>
              </dd>
            </template>
          </dl>

          <div
            v-if="active.description"
            class="space-y-2"
          >
            <p
              v-for="(paragraph, index) in paragraphs(active.description)"
              :key="index"
            >
              {{ paragraph }}
            </p>
          </div>

          <div
            v-if="active.instruction"
            class="space-y-2 rounded-lg bg-elevated p-3"
          >
            <h3 class="font-semibold text-highlighted">
              What to do
            </h3>
            <p
              v-for="(paragraph, index) in paragraphs(active.instruction)"
              :key="index"
            >
              {{ paragraph }}
            </p>
          </div>
        </div>
      </template>

      <template #footer>
        <div class="flex w-full flex-wrap items-center justify-between gap-3">
          <p class="text-xs text-muted">
            Source: {{ alerts.source.name }}. Always follow official instructions.
          </p>
          <UButton
            v-if="active?.url"
            :to="active.url"
            target="_blank"
            label="Official forecast"
            trailing-icon="i-lucide-external-link"
            color="neutral"
            variant="outline"
            size="sm"
          />
        </div>
      </template>
    </UModal>
  </section>
</template>
