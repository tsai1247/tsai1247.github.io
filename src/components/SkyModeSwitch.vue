<script setup lang="ts">
  import type { SkyMode } from '@/common/sky'

  const mode = defineModel<SkyMode>({ required: true })
  // No hover on touch screens: a tooltip opened by a tap would linger.
  const touch = window.matchMedia('(hover: none)').matches

  const MODES: { value: SkyMode, icon: string, label: string }[] = [
    { value: 'profile', icon: 'mdi-account-star-outline', label: '個人' },
    { value: 'sky', icon: 'mdi-star-four-points-outline', label: '星座' },
    { value: 'both', icon: 'mdi-eye-outline', label: '全部' },
  ]
</script>

<template>
  <v-btn-toggle
    v-model="mode"
    aria-label="顯示內容"
    class="sky-mode"
    density="comfortable"
    divided
    mandatory
    rounded="xl"
    variant="tonal"
  >
    <v-btn
      v-for="m in MODES"
      :key="m.value"
      :aria-label="m.label"
      :value="m.value"
    >
      <v-icon :icon="m.icon" />
      <v-tooltip
        v-if="!touch"
        activator="parent"
        location="bottom"
        :text="m.label"
      />
    </v-btn>
  </v-btn-toggle>
</template>

<style scoped>
.sky-mode {
  position: fixed;
  top: 12px;
  right: 12px;
  z-index: 10;
  background: rgba(var(--v-theme-surface), 0.6);
  backdrop-filter: blur(4px);
}
</style>
