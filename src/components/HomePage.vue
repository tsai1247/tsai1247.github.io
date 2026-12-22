<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import type { Edge, Node, VueFlowStore } from '@vue-flow/core'
import { Position, VueFlow } from '@vue-flow/core'

// Positions are relative; fitView centers the graph in whatever viewport we get.
const nodes = ref<Node[]>([
  {
    id: 'avatar',
    type: 'special',
    position: { x: 0, y: 0 },
    data: {
      label: 'Pork',
      background: 'avatar',
    },
  },
  {
    id: 'linkedIn',
    type: 'special',
    position: { x: 0, y: 200 },
    data: {
      label: 'LinkedIn',
      background: 'linkedIn',
      url: 'https://www.linkedin.com/in/wen-lung-tsai-357330209',
      position: Position.Top,
    },
  },
])

const edges = ref<Edge[]>([
  {
    id: 'avatar->linkedIn',
    type: 'special',
    source: 'avatar',
    target: 'linkedIn',
    data: {
      text: 'my linkedin',
    },
  },
])

const FIT_OPTIONS = { padding: 0.3, maxZoom: 1 }
let flow: VueFlowStore | undefined

function refit () {
  flow?.fitView(FIT_OPTIONS)
}

function onPaneReady (instance: VueFlowStore) {
  flow = instance
  refit()
  window.addEventListener('resize', refit)
}

onBeforeUnmount(() => window.removeEventListener('resize', refit))
</script>

<template>
  <VueFlow
    class="home-flow"
    :edges="edges"
    :max-zoom="1"
    :min-zoom="0.4"
    :nodes="nodes"
    :nodes-draggable="false"
    :pan-on-drag="false"
    :pan-on-scroll="false"
    :zoom-on-double-click="false"
    :zoom-on-pinch="false"
    :zoom-on-scroll="false"
    @pane-ready="onPaneReady"
  >
    <template #node-special="specialNodeProps">
      <SpecialNode v-bind="specialNodeProps" />
    </template>

    <template #edge-special="specialEdgeProps">
      <SpecialEdge v-bind="specialEdgeProps" />
    </template>
  </VueFlow>
</template>

<style>
@import '@vue-flow/core/dist/style.css';
@import '@vue-flow/core/dist/theme-default.css';

.home-flow {
  width: 100%;
  height: 100vh;
}
</style>
