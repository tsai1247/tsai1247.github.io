<script setup lang="ts">
  import type { CoordinateExtent, Edge, Node, NodeChange, NodeMouseEvent, VueFlowStore } from '@vue-flow/core'
  import type { LayoutFn } from '@/common/graph'
  import { getRectOfNodes, VueFlow } from '@vue-flow/core'
  import { nextTick, onBeforeUnmount, provide, ref, watch } from 'vue'
  import { SKY_HOVER } from '@/common/sky'

  const props = withDefaults(defineProps<{
    nodes: Node[]
    edges: Edge[]
    /** Computes positions from measured node sizes; runs after nodes render. */
    layout?: LayoutFn
  }>(), { layout: undefined })

  const PADDING = 24
  // Clears the fixed theme toggle in the top-left corner.
  const TOP_PADDING = 64
  // Below this, the whole graph would be unreadable: start at this zoom on the avatar instead.
  const MIN_START_ZOOM = 0.75
  // How far past the graph the view may be panned.
  const PAN_MARGIN = 240

  // With a layout, hide the graph until nodes are measured and placed.
  const ready = ref(!props.layout)
  const minZoom = ref(0.3)
  const extent = ref<CoordinateExtent>([[-Infinity, -Infinity], [Infinity, Infinity]])
  const hovered = ref<string>()
  provide(SKY_HOVER, hovered)
  let flow: VueFlowStore | undefined

  /** Initial view: the whole graph if it fits readably, else the avatar at a readable zoom. */
  function refit () {
    if (!flow) {
      return
    }
    const rect = getRectOfNodes(flow.getNodes.value.filter(n => !n.hidden))
    const vw = window.innerWidth
    const vh = window.innerHeight
    const fitZoom = Math.min(1, (vw - PADDING * 2) / rect.width, (vh - TOP_PADDING - PADDING) / rect.height)
    minZoom.value = Math.min(0.5, fitZoom * 0.9)
    extent.value = [
      [rect.x - PAN_MARGIN, rect.y - PAN_MARGIN],
      [rect.x + rect.width + PAN_MARGIN, rect.y + rect.height + PAN_MARGIN],
    ]
    if (fitZoom >= MIN_START_ZOOM) {
      flow.setViewport({
        x: (vw - rect.width * fitZoom) / 2 - rect.x * fitZoom,
        y: TOP_PADDING + (vh - TOP_PADDING - PADDING - rect.height * fitZoom) / 2 - rect.y * fitZoom,
        zoom: fitZoom,
      })
    } else {
      const avatar = flow.findNode('n')
      const cx = avatar ? avatar.position.x + avatar.dimensions.width / 2 : 0
      const cy = avatar ? avatar.position.y + avatar.dimensions.height / 2 : 0
      flow.setViewport({ x: vw / 2 - cx * MIN_START_ZOOM, y: vh / 2 - cy * MIN_START_ZOOM, zoom: MIN_START_ZOOM })
    }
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
    if (!ready.value) {
      refit()
    }
    ready.value = true
  }

  // Node sizes change after render (fonts load): re-layout once per frame.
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

  function onNodeEnter ({ node }: NodeMouseEvent) {
    hovered.value = node.data?.group
  }
  function onNodeLeave () {
    hovered.value = undefined
  }

  watch(() => [props.nodes, props.edges], () => nextTick(relayout))
  onBeforeUnmount(() => {
    window.removeEventListener('resize', refit)
    cancelAnimationFrame(pending)
  })
</script>

<template>
  <div class="sky-root">
    <div
      aria-hidden="true"
      class="meteors"
    >
      <span
        v-for="i in 3"
        :key="i"
        class="meteor"
      />
    </div>
    <VueFlow
      class="flow-graph"
      :class="{ 'flow-hidden': !ready, 'flow-ready': ready }"
      :edges="edges"
      :max-zoom="1.6"
      :min-zoom="minZoom"
      :nodes="nodes"
      :nodes-connectable="false"
      :nodes-draggable="false"
      pan-on-drag
      :translate-extent="extent"
      :zoom-on-double-click="false"
      zoom-on-pinch
      zoom-on-scroll
      @node-mouse-enter="onNodeEnter"
      @node-mouse-leave="onNodeLeave"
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
  </div>
</template>

<style>
@import '@vue-flow/core/dist/style.css';
@import '@vue-flow/core/dist/theme-default.css';

.sky-root {
  position: relative;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}

.flow-graph {
  width: 100%;
  height: 100%;
}

.flow-graph .vue-flow__pane {
  cursor: grab;
}

.flow-graph .vue-flow__pane.dragging {
  cursor: grabbing;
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

/* Entrance: each constellation fades in after the previous one (--order).
   Fill backwards only, so hover dimming (opacity) still applies afterwards. */
.flow-ready .sky-enter {
  animation: sky-enter 0.9s ease-out calc(0.25s + var(--order, 0) * 0.22s) backwards;
}

@keyframes sky-enter {
  from {
    opacity: 0;
    transform: scale(0.6);
    filter: blur(4px);
  }

  to {
    opacity: 1;
    transform: none;
    filter: none;
  }
}

/* Hovering a constellation dims the others. */
.sky-fade {
  transition: opacity 0.3s ease;
}

.sky-dim {
  opacity: 0.25;
}

/* Shooting stars behind the graph. */
.meteors {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.meteor {
  position: absolute;
  width: 140px;
  height: 1.5px;
  border-radius: 1px;
  background: linear-gradient(90deg, rgba(var(--v-theme-on-background), 0.9), transparent);
  opacity: 0;
  transform: rotate(-35deg);
  animation: meteor 11s linear infinite;
}

.meteor:nth-child(1) {
  top: 12%;
  left: 78%;
  animation-delay: 3s;
}

.meteor:nth-child(2) {
  top: 30%;
  left: 52%;
  animation-delay: 8s;
  animation-duration: 15s;
}

.meteor:nth-child(3) {
  top: 6%;
  left: 30%;
  animation-delay: 13s;
  animation-duration: 19s;
}

@keyframes meteor {
  0% {
    opacity: 0;
    translate: 0 0;
  }

  2% {
    opacity: 1;
  }

  8% {
    opacity: 0;
    translate: -320px 230px;
  }

  100% {
    opacity: 0;
    translate: -320px 230px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .flow-ready .sky-enter {
    animation: none;
  }

  .meteor {
    display: none;
  }
}
</style>
