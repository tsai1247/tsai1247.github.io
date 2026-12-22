<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'

// Zero-size edge anchor at the node's centre (styled in FlowGraph.vue). Edges use handle 'c'.
</script>

<template>
  <Handle
    id="c"
    :position="Position.Top"
    :style="{ top: '50%', left: '50%' }"
    type="source"
  />
</template>
