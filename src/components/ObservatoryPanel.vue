<script setup lang="ts">
  import { resetClock, setSimulatedTime, setSpeed, simulatedNow, skyClock, TAIPEI } from '@/common/clock'

  // Development tool: shift the simulated time and place of the star chart.
  const SPEEDS = [0, 1, 60, 600, 3600]

  const open = ref(true)
  const editing = ref(false)
  const timeText = ref('')
  const lat = ref(skyClock.observer.lat)
  const lon = ref(skyClock.observer.lon)

  /** datetime-local value (browser time zone) for a timestamp. */
  function toLocalInput (time: number) {
    const d = new Date(time)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  function refresh () {
    if (!editing.value) {
      timeText.value = toLocalInput(simulatedNow())
    }
  }
  const timer = window.setInterval(refresh, 500)
  refresh()
  onBeforeUnmount(() => clearInterval(timer))

  function applyTime () {
    const time = new Date(timeText.value).getTime()
    if (!Number.isNaN(time)) {
      setSimulatedTime(time)
    }
    editing.value = false
  }

  function applyPlace () {
    const la = Number(lat.value)
    const lo = Number(lon.value)
    if (Number.isFinite(la) && Number.isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180) {
      skyClock.observer = { name: `${la.toFixed(2)}, ${lo.toFixed(2)}`, lat: la, lon: lo }
    }
  }

  function useTaipei () {
    skyClock.observer = { ...TAIPEI }
    lat.value = TAIPEI.lat
    lon.value = TAIPEI.lon
  }
</script>

<template>
  <v-card
    v-if="open"
    class="observatory"
    density="compact"
    elevation="8"
  >
    <div class="d-flex align-center px-3 pt-2">
      <v-icon
        class="mr-2"
        icon="mdi-telescope"
        size="18"
      />
      <span class="text-subtitle-2">觀測站</span>
      <v-spacer />
      <v-btn
        aria-label="關閉觀測站"
        density="compact"
        icon="mdi-close"
        size="small"
        variant="text"
        @click="open = false"
      />
    </div>
    <v-card-text class="pt-2">
      <div class="d-flex align-center ga-2">
        <v-text-field
          v-model="timeText"
          density="compact"
          hide-details
          label="時間"
          type="datetime-local"
          variant="outlined"
          @blur="applyTime"
          @focus="editing = true"
          @keydown.enter="applyTime"
        />
        <v-btn
          prepend-icon="mdi-clock-outline"
          size="small"
          variant="tonal"
          @click="resetClock"
        >
          現在
        </v-btn>
      </div>

      <v-btn-toggle
        class="mt-3"
        color="primary"
        density="compact"
        divided
        mandatory
        :model-value="skyClock.speed"
        variant="outlined"
        @update:model-value="setSpeed"
      >
        <v-btn
          v-for="speed in SPEEDS"
          :key="speed"
          :aria-label="speed === 0 ? '暫停' : `${speed} 倍速`"
          size="small"
          :value="speed"
        >
          <v-icon
            v-if="speed === 0"
            icon="mdi-pause"
          />
          <template v-else>
            {{ speed }}×
          </template>
        </v-btn>
      </v-btn-toggle>

      <div class="d-flex align-center ga-2 mt-3">
        <v-text-field
          v-model.number="lat"
          density="compact"
          hide-details
          label="緯度"
          step="0.1"
          type="number"
          variant="outlined"
          @change="applyPlace"
        />
        <v-text-field
          v-model.number="lon"
          density="compact"
          hide-details
          label="經度"
          step="0.1"
          type="number"
          variant="outlined"
          @change="applyPlace"
        />
        <v-btn
          size="small"
          variant="tonal"
          @click="useTaipei"
        >
          台北
        </v-btn>
      </div>
    </v-card-text>
  </v-card>
</template>

<style scoped>
.observatory {
  position: fixed;
  left: 12px;
  bottom: 48px;
  z-index: 20;
  width: min(360px, calc(100vw - 24px));
  background: rgba(var(--v-theme-surface), 0.88);
  backdrop-filter: blur(6px);
}
</style>
