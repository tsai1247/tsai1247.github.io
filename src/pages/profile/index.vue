<template>
  <FlowGraph
    :edges="graph.edges"
    :fit="narrow ? 'width' : 'contain'"
    :layout="graph.layout"
    :nodes="graph.nodes"
  />
</template>

<script lang="ts" setup>
  import { useDisplay } from 'vuetify'
  import { defaultCollapsed, profileGraph } from '@/common/profile'

  const { width } = useDisplay()

  // Below this width the constellations are stacked instead of ringed around the avatar.
  const narrow = computed(() => width.value < 900)

  const collapsed = ref(defaultCollapsed())

  function toggle (id: string) {
    const next = new Set(collapsed.value)
    if (!next.delete(id)) {
      next.add(id)
    }
    collapsed.value = next
  }

  const graph = computed(() => profileGraph(narrow.value ? 'narrow' : 'wide', {
    collapsed: collapsed.value,
    onToggle: toggle,
  }))
</script>
