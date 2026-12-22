<template>
  <SkySphere :scene="scene" />
</template>

<script lang="ts" setup>
  import { profileGraph } from '@/common/profile'

  const scene = profileGraph()
</script>
