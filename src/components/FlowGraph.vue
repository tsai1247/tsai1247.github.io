<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import type { Edge, Node, NodeChange, VueFlowStore } from '@vue-flow/core'
import { getRectOfNodes, VueFlow } from '@vue-flow/core'
import type { LayoutFn } from '@/common/graph'

const props = withDefaults(defineProps<{
  nodes: Node[]
  edges: Edge[]
  /**
   * contain: scale the whole graph into one screen.
   * width: scale to the screen width only; the graph gets its own height and the page scrolls.
   */
  fit?: 'contain' | 'width'
  /** Computes positions from measured node sizes; runs after nodes render. */
  layout?: LayoutFn
}>(), { fit: 'contain', layout: undefined })

const PADDING = 16
// Clears the fixed theme toggle in the top-left corner.
const TOP_PADDING = 64
const height = ref('100vh')
// With a layout, hide the graph until nodes are measured and placed.
const ready = ref(!props.layout)
let flow: VueFlowStore | undefined


function refit () {
  if (!flow) {
    return
  }
  if (props.fit === 'contain') {
    height.value = '100vh'
    flow.fitView({ padding: 0.08, maxZoom: 1 })
    return
  }
  const rect = getRectOfNodes(flow.getNodes.value.filter(n => !n.hidden))
  const viewportWidth = window.innerWidth
  const zoom = Math.min(1, (viewportWidth - PADDING * 2) / rect.width)
  height.value = `${Math.ceil(rect.height * zoom + TOP_PADDING + PADDING)}px`
  flow.setViewport({
    x: (viewportWidth - rect.width * zoom) / 2 - rect.x * zoom,
    y: TOP_PADDING - rect.y * zoom,
    zoom,
  })
}

async function relayout () {
  if (!flow) {
    return
  }
  const nodes = flow.getNodes.value.filter(n => !n.hidden)
  if (props.layout) {
    if (nodes.some(n => !n.dimensions.width)) {
      return // not measured yet; nodes-initialized will call again
    }
    const positions = props.layout(nodes)
    for (const node of nodes) {
      const position = positions[node.id]
      if (position) {
        node.position = position
      }
    }
    await nextTick()
  }
  refit()
  ready.value = true
}

// Node sizes change after render (fonts, collapse summaries): re-layout once per frame.
let pending = 0
function onNodesChange (changes: NodeChange[]) {
  if (!props.layout || pending || !changes.some(c => c.type === 'dimensions')) {
    return
  }
  pending = requestAnimationFrame(() => {
    pending = 0
    relayout()
  })
}

function onPaneReady (instance: VueFlowStore) {
  flow = instance
  relayout()
  window.addEventListener('resize', refit)
}

watch(() => [props.nodes, props.edges, props.fit], () => nextTick(relayout))
onBeforeUnmount(() => {
  window.removeEventListener('resize', refit)
  cancelAnimationFrame(pending)
})
</script>

<template>
  <VueFlow
    class="flow-graph"
    :class="{ 'flow-hidden': !ready }"
    :edges="edges"
    :max-zoom="1"
    :min-zoom="0.2"
    :nodes="nodes"
    :nodes-connectable="false"
    :nodes-draggable="false"
    :pan-on-drag="false"
    :pan-on-scroll="false"
    :prevent-scrolling="false"
    :style="{ height }"
    :zoom-on-double-click="false"
    :zoom-on-pinch="false"
    :zoom-on-scroll="false"
    @nodes-change="onNodesChange"
    @nodes-initialized="relayout"
    @pane-ready="onPaneReady"
  >
    <template #node-special="nodeProps">
      <SpecialNode v-bind="nodeProps" />
    </template>

    <template #node-star="nodeProps">
      <StarNode v-bind="nodeProps" />
    </template>

    <template #node-caption="nodeProps">
      <CaptionNode v-bind="nodeProps" />
    </template>

    <template #edge-special="edgeProps">
      <SpecialEdge v-bind="edgeProps" />
    </template>
  </VueFlow>
</template>

<style>
@import '@vue-flow/core/dist/style.css';
@import '@vue-flow/core/dist/theme-default.css';

.flow-graph {
  width: 100%;
  min-height: 100vh;
}

.flow-hidden {
  visibility: hidden;
}

/* Handles are zero-size edge anchors positioned by each node; not interactive. */
.flow-graph .vue-flow__handle {
  width: 0;
  height: 0;
  min-width: 0;
  min-height: 0;
  border: 0;
  transform: none;
  opacity: 0;
  pointer-events: none;
}
</style>
