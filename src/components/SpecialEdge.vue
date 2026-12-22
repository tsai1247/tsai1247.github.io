<script setup lang="ts">
  import { type EdgeProps, getStraightPath } from '@vue-flow/core'
  import { computed, inject, ref } from 'vue'
  import { SKY_HOVER } from '@/common/sky'

  // data: { variant: 'sky' (constellation line) | 'link' (avatar to constellation), group, order }
  const props = defineProps<EdgeProps>()

  const path = computed(() => getStraightPath(props)[0])

  const hovered = inject(SKY_HOVER, ref())
  const state = computed(() => hovered.value === undefined
    ? undefined
    : (hovered.value === props.data?.group ? 'edge-lit' : 'sky-dim'))
</script>

<script lang="ts">
  export default {
    inheritAttrs: false,
  }
</script>

<template>
  <!-- pathLength=1 lets the CSS draw-in animation work without measuring the line. -->
  <path
    :class="['vue-flow__edge-path', 'sky-edge', `edge-${data?.variant}`, state]"
    :d="path"
    fill="none"
    pathLength="1"
    :style="{ '--order': data?.order }"
  />
</template>

<style>
.sky-edge {
  transition: opacity 0.3s ease, stroke 0.3s ease, stroke-width 0.3s ease;
}

.vue-flow__edge-path.edge-sky {
  stroke: rgba(var(--v-theme-on-background), 0.5);
  stroke-width: 1.2;
  stroke-dasharray: 1;
}

.vue-flow__edge-path.edge-link {
  stroke: rgba(var(--v-theme-on-background), 0.22);
  stroke-width: 1;
  /* In pathLength units: a dotted line. */
  stroke-dasharray: 0.006 0.018;
}

.vue-flow__edge-path.edge-lit {
  stroke: rgba(var(--v-theme-on-background), 0.95);
  stroke-width: 1.8;
}

.vue-flow__edge-path.edge-link.edge-lit {
  stroke-width: 1.2;
  animation: link-flow 1.2s linear infinite;
}

.vue-flow__edge-path.sky-dim {
  opacity: 0.2;
}

/* Lines draw in after their constellation's stars appear. */
.flow-ready .vue-flow__edge-path.edge-sky {
  animation: edge-draw 1.1s ease-in-out calc(0.6s + var(--order, 0) * 0.22s) backwards;
}

.flow-ready .vue-flow__edge-path.edge-link:not(.edge-lit) {
  animation: edge-fade 1.2s ease-out calc(0.4s + var(--order, 0) * 0.22s) backwards;
}

@keyframes edge-draw {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}

@keyframes edge-fade {
  from { opacity: 0; }
}

@keyframes link-flow {
  to { stroke-dashoffset: -0.024; }
}

@media (prefers-reduced-motion: reduce) {
  .flow-ready .vue-flow__edge-path.edge-sky,
  .flow-ready .vue-flow__edge-path.edge-link,
  .vue-flow__edge-path.edge-link.edge-lit {
    animation: none;
  }
}
</style>
