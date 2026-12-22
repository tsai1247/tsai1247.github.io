<script setup lang="ts">
import { BaseEdge, EdgeLabelRenderer, getStraightPath, type EdgeProps } from '@vue-flow/core'
import { computed } from 'vue'

// data: { text?, variant?: 'sky' (constellation line) | 'link' (avatar to constellation) }
const props = defineProps<EdgeProps>()

const path = computed(() => getStraightPath(props))

const STYLES: Record<string, Record<string, string>> = {
  sky: { stroke: 'rgba(var(--v-theme-on-background), 0.5)', strokeWidth: '1.2' },
  link: { stroke: 'rgba(var(--v-theme-on-background), 0.22)', strokeWidth: '1', strokeDasharray: '3 6' },
}
const edgeStyle = computed(() => STYLES[props.data?.variant ?? ''])
</script>

<script lang="ts">
export default {
  inheritAttrs: false,
}
</script>

<template>
  <BaseEdge
    :path="path[0]"
    :style="edgeStyle"
  />

  <EdgeLabelRenderer v-if="data?.text">
    <div
      class="nodrag nopan text-high-emphasis"
      :style="{
        pointerEvents: 'all',
        position: 'absolute',
        transform: `translate(-50%, -50%) translate(${path[1]}px,${path[2]}px)`,
      }"
    >
      {{ data.text }}
    </div>
  </EdgeLabelRenderer>
</template>
