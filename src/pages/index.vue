<template>
  <FlowGraph
    :edges="graph.edges"
    :layout="graph.layout"
    :nodes="graph.nodes"
  />
</template>

<script lang="ts" setup>
  import { profileGraph } from '@/common/profile'

  const graph = profileGraph()
</script>
