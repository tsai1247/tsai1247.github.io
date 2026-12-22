<template>
  <SkySphere :mode="mode" :scene="scene" />
  <SkyModeSwitch v-model="mode" />
  <ObservatoryPanel v-if="observatory" />
</template>

<script lang="ts" setup>
  import type { SkyMode } from '@/common/sky'
  import { observatoryEnabled } from '@/common/clock'
  import { profileGraph } from '@/common/profile'

  const scene = profileGraph()
  // Hidden development entry: open the site with ?observatory.
  const observatory = observatoryEnabled()

  const MODE_KEY = 'skyMode'
  const stored = localStorage.getItem(MODE_KEY)
  const mode = ref<SkyMode>(stored === 'sky' || stored === 'both' ? stored : 'profile')
  watch(mode, value => localStorage.setItem(MODE_KEY, value))
</script>
