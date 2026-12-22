<script setup lang="ts">
import type { Edge, Node } from '@vue-flow/core'

const nodes: Node[] = [
  {
    id: 'avatar',
    type: 'special',
    position: { x: 0, y: 0 },
    data: { label: 'Profile', background: 'avatar', link: '/profile' },
  },
  {
    id: 'linkedIn',
    type: 'special',
    position: { x: 0, y: 200 },
    data: { label: 'LinkedIn', background: 'linkedIn', link: 'https://www.linkedin.com/in/wen-lung-tsai-357330209' },
  },
]

const edges: Edge[] = [
  {
    id: 'avatar->linkedIn',
    type: 'special',
    source: 'avatar',
    sourceHandle: 'c',
    target: 'linkedIn',
    targetHandle: 'c',
    data: { text: 'my linkedin' },
  },
]
</script>

<template>
  <FlowGraph
    :edges="edges"
    :nodes="nodes"
  />
</template>
