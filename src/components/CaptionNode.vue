<script setup lang="ts">
import type { NodeProps } from '@vue-flow/core'

// data: { text }
defineProps<NodeProps>()
defineEmits(['updateNodeInternals'])
</script>

<template>
  <div class="caption-node">
    {{ data.text }}
  </div>
</template>

<style scoped>
.caption-node {
  color: rgb(var(--v-theme-on-background));
  opacity: 0.55;
  font-size: 12px;
  letter-spacing: 0.15em;
  white-space: nowrap;
  pointer-events: none;
}
</style>
