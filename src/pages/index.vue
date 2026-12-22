<template>
  <SkySphere :scene="scene" />
  <ObservatoryPanel v-if="observatory" />
</template>

<script lang="ts" setup>
  import { observatoryEnabled } from '@/common/clock'
  import { profileGraph } from '@/common/profile'

  const scene = profileGraph()
  // Hidden development entry: open the site with ?observatory.
  const observatory = observatoryEnabled()
</script>
