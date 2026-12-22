import type { Edge, Node, XYPosition } from '@vue-flow/core'
import type { Constellation } from '@/common/constellations'
import type { LayoutFn, TreeNode } from '@/common/graph'
import { constellations } from '@/common/constellations'
import { summarize } from '@/common/graph'

/**
 * Lays the profile tree out as a star chart: the root (avatar) sits in the middle and each
 * topic branch becomes one real constellation. Every node of a branch sits on a star of that
 * constellation and the edges are the constellation's own figure lines.
 *
 * - Constellations are picked by branch size (see pickConstellation).
 * - Children are placed on stars next to their parent's star when possible.
 * - Stars without a node, and nodes inside a collapsed branch, are drawn as bare stars.
 * - More nodes than stars: the extras orbit their parent's star.
 */

export type SkyLayout = 'wide' | 'narrow'
export type StarVariant = 'topic' | 'leaf' | 'bare'
export type LabelSide = 'left' | 'right'

export const DOT_SIZE: Record<StarVariant, number> = { topic: 14, leaf: 9, bare: 5 }

export interface SkyOptions {
  collapsed?: ReadonlySet<string>
  onToggle?: (id: string) => void
}

const ROOT_ID = 'n'
// Graph units per unit of median star spacing, and the largest allowed constellation size.
const SPACING = 110
const MAX_SIZE: Record<SkyLayout, { w: number, h: number }> = {
  wide: { w: 520, h: 520 },
  narrow: { w: 290, h: 560 },
}
const EXTRA_DISTANCE = 70
const CAPTION_OFFSET = 36
// Space kept clear around each constellation for star labels.
const MARGIN = { x: 120, y: 50 }
const AVATAR_CLEARANCE = 90
const NARROW_GAP = 130

interface TreeItem {
  id: string
  node: TreeNode
  parent?: string
  depth: number
  visible: boolean
}

interface Rect { minX: number, minY: number, maxX: number, maxY: number }

/** Breadth-first list of one topic's subtree; `visible` is false below a collapsed node. */
function walk (topic: TreeNode, id: string, collapsed: ReadonlySet<string>): TreeItem[] {
  const items: TreeItem[] = [{ id, node: topic, depth: 1, visible: true }]
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!
    for (const [index, child] of (item.node.children ?? []).entries()) {
      items.push({
        id: `${item.id}-${index}`,
        node: child,
        parent: item.id,
        depth: item.depth + 1,
        visible: item.visible && !collapsed.has(item.id),
      })
    }
  }
  return items
}

/**
 * First constellation (catalog order = most recognisable first) with enough stars and not
 * too many spare ones; otherwise the smallest that fits; otherwise the largest left.
 */
function pickConstellation (size: number, used: Set<string>): Constellation {
  const free = constellations.filter(c => !used.has(c.id))
  return free.find(c => c.stars.length >= size && c.stars.length <= size * 1.6 + 2)
    ?? free.filter(c => c.stars.length >= size).sort((a, b) => a.stars.length - b.stars.length)[0]
    ?? [...free].sort((a, b) => b.stars.length - a.stars.length)[0]!
}

/** Maps tree node ids to star indices, starting the topic on `rootStar`; nodes left over
 *  (no free star) are returned as extras. */
function assignFrom (items: TreeItem[], c: Constellation, adjacency: number[][], rootStar: number) {
  const starOf = new Map<string, number>()
  const taken = new Set<number>()
  const extras: TreeItem[] = []

  function nearestFree (from: number): number | undefined {
    // Graph distance first, then straight-line distance (some figures are disconnected).
    const seen = new Set([from])
    const queue = [from]
    while (queue.length > 0) {
      const star = queue.shift()!
      for (const next of adjacency[star]!) {
        if (!taken.has(next)) {
          return next
        }
        if (!seen.has(next)) {
          seen.add(next)
          queue.push(next)
        }
      }
    }
    const [fx, fy] = c.stars[from]!
    let best: number | undefined
    let bestDistance = Infinity
    for (const [i, [x, y]] of c.stars.entries()) {
      const distance = Math.hypot(x - fx, y - fy)
      if (!taken.has(i) && distance < bestDistance) {
        best = i
        bestDistance = distance
      }
    }
    return best
  }

  for (const item of items) {
    const parentStar = item.parent === undefined ? undefined : starOf.get(item.parent)
    const star = item.parent === undefined
      ? rootStar
      : parentStar === undefined ? undefined : nearestFree(parentStar)
    if (star === undefined) {
      extras.push(item)
      continue
    }
    taken.add(star)
    starOf.set(item.id, star)
  }
  return { starOf, extras }
}

/**
 * Tries every star as the topic star and keeps the one whose topic + direct children end up
 * furthest apart (their labels are the ones usually shown). Depends only on the tree shape,
 * so collapsing never moves anything.
 */
function assignStars (items: TreeItem[], c: Constellation) {
  const adjacency = c.stars.map(() => [] as number[])
  for (const [a, b] of c.lines) {
    adjacency[a]!.push(b)
    adjacency[b]!.push(a)
  }
  const labelled = items.filter(item => item.depth <= 2).map(item => item.id)
  let best: ReturnType<typeof assignFrom> | undefined
  let bestScore = -Infinity
  for (const rootStar of c.stars.keys()) {
    const result = assignFrom(items, c, adjacency, rootStar)
    const points = labelled.flatMap(id => {
      const star = result.starOf.get(id)
      return star === undefined ? [] : [c.stars[star]!]
    })
    let closest = Infinity
    for (const [i, [x, y]] of points.entries()) {
      for (const [ox, oy] of points.slice(i + 1)) {
        closest = Math.min(closest, Math.hypot(x - ox, y - oy))
      }
    }
    // Small bonus for a well-connected topic star breaks ties.
    const score = closest + 0.01 * adjacency[rootStar]!.length
    if (score > bestScore) {
      best = result
      bestScore = score
    }
  }
  return best!
}

function bounds (points: Iterable<XYPosition>): Rect {
  const rect = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const { x, y } of points) {
    rect.minX = Math.min(rect.minX, x)
    rect.minY = Math.min(rect.minY, y)
    rect.maxX = Math.max(rect.maxX, x)
    rect.maxY = Math.max(rect.maxY, y)
  }
  return rect
}

function overlaps (a: Rect, b: Rect) {
  return a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY
}

function grow (r: Rect, dx: number, dy: number): Rect {
  return { minX: r.minX - dx, minY: r.minY - dy, maxX: r.maxX + dx, maxY: r.maxY + dy }
}

function shift (r: Rect, dx: number, dy: number): Rect {
  return { minX: r.minX + dx, minY: r.minY + dy, maxX: r.maxX + dx, maxY: r.maxY + dy }
}

/** Star positions in graph units, centred on (0, 0); portrait-rotated on narrow screens. */
function project (c: Constellation, layout: SkyLayout): XYPosition[] {
  let points = c.stars.map(([x, y]) => ({ x, y }))
  let rect = bounds(points)
  if (layout === 'narrow' && rect.maxX - rect.minX > rect.maxY - rect.minY) {
    points = points.map(({ x, y }) => ({ x: -y, y: x }))
    rect = bounds(points)
  }
  const w = Math.max(rect.maxX - rect.minX, 0.001)
  const h = Math.max(rect.maxY - rect.minY, 0.001)
  const max = MAX_SIZE[layout]
  const scale = Math.min(SPACING, max.w / w, max.h / h)
  const cx = (rect.minX + rect.maxX) / 2
  const cy = (rect.minY + rect.maxY) / 2
  return points.map(({ x, y }) => ({ x: (x - cx) * scale, y: (y - cy) * scale }))
}

type Placed = { kind: 'avatar' | 'caption' } | { kind: 'star', variant: StarVariant, side: LabelSide }

export function buildSky (root: TreeNode, layout: SkyLayout, { collapsed = new Set(), onToggle }: SkyOptions = {}) {
  const nodes: Node[] = []
  const edges: Edge[] = []
  const centers = new Map<string, XYPosition>()
  const kinds = new Map<string, Placed>()

  const { children: _, ...rootData } = root
  nodes.push({ id: ROOT_ID, type: 'special', position: { x: 0, y: 0 }, data: rootData })
  centers.set(ROOT_ID, { x: 0, y: 0 })
  kinds.set(ROOT_ID, { kind: 'avatar' })

  const used = new Set<string>()
  const placed: Rect[] = [grow(bounds([{ x: 0, y: 0 }]), AVATAR_CLEARANCE, AVATAR_CLEARANCE)]
  let narrowCursor = AVATAR_CLEARANCE + NARROW_GAP / 2
  const topics = root.children ?? []

  for (const [topicIndex, topic] of topics.entries()) {
    const topicId = `${ROOT_ID}-${topicIndex}`
    const items = walk(topic, topicId, collapsed)
    const constellation = pickConstellation(items.length, used)
    used.add(constellation.id)
    const { starOf, extras } = assignStars(items, constellation)

    // Local positions (constellation centred on 0,0).
    const local = project(constellation, layout)
    const localOf = new Map<string, XYPosition>()
    const nodeIdOfStar = local.map((_, i) => `${constellation.id}-${i}`)
    for (const [id, star] of starOf) {
      nodeIdOfStar[star] = id
    }
    for (const [i, p] of local.entries()) {
      localOf.set(nodeIdOfStar[i]!, p)
    }
    for (const [k, item] of extras.entries()) {
      const parent = localOf.get(item.parent!) ?? { x: 0, y: 0 }
      const angle = Math.atan2(parent.y, parent.x) + (k % 5 - 2) * 0.6
      localOf.set(item.id, {
        x: parent.x + EXTRA_DISTANCE * Math.cos(angle),
        y: parent.y + EXTRA_DISTANCE * Math.sin(angle),
      })
    }

    // Place the constellation: ring around the avatar (wide) or stacked (narrow).
    const box = bounds(localOf.values())
    let offset: XYPosition
    if (layout === 'narrow') {
      offset = { x: -(box.minX + box.maxX) / 2, y: narrowCursor - box.minY }
      narrowCursor += box.maxY - box.minY + CAPTION_OFFSET + NARROW_GAP
    } else {
      const angle = -Math.PI / 2 + topicIndex * 2 * Math.PI / topics.length
      const padded = grow(box, MARGIN.x, MARGIN.y)
      let distance = 0
      offset = { x: 0, y: 0 }
      do {
        distance += 20
        offset = { x: distance * Math.cos(angle) * 1.3, y: distance * Math.sin(angle) }
      } while (placed.some(r => overlaps(r, shift(padded, offset.x, offset.y))))
      placed.push(shift(padded, offset.x, offset.y))
    }

    // Nodes: every star, plus extras.
    const itemOf = new Map(items.map(item => [item.id, item]))
    for (const [id, p] of localOf) {
      const item = itemOf.get(id)
      const variant: StarVariant = item?.visible ? (item.depth === 1 ? 'topic' : 'leaf') : 'bare'
      const side: LabelSide = p.x >= 0 ? 'right' : 'left'
      const { children, ...fields } = item?.node ?? {}
      const toggle = variant !== 'bare' && children?.length
        ? {
            collapsed: collapsed.has(id),
            summary: collapsed.has(id) ? summarize(item!.node) : undefined,
            onToggle: () => onToggle?.(id),
          }
        : {}
      nodes.push({
        id,
        type: 'star',
        position: { x: 0, y: 0 },
        data: variant === 'bare' ? { variant, side } : { ...fields, ...toggle, variant, side },
      })
      centers.set(id, { x: p.x + offset.x, y: p.y + offset.y })
      kinds.set(id, { kind: 'star', variant, side })
    }

    const captionId = `${constellation.id}-name`
    nodes.push({
      id: captionId,
      type: 'caption',
      position: { x: 0, y: 0 },
      data: { text: `${constellation.zh} ${constellation.en}` },
    })
    centers.set(captionId, { x: (box.minX + box.maxX) / 2 + offset.x, y: box.maxY + CAPTION_OFFSET + offset.y })
    kinds.set(captionId, { kind: 'caption' })

    // Edges: the figure lines, extras to their parent, and a faint link from the avatar.
    const edge = (source: string, target: string, variant: 'sky' | 'link'): Edge => ({
      id: `${source}~${target}`,
      type: 'special',
      source,
      target,
      sourceHandle: 'c',
      targetHandle: 'c',
      data: { variant },
    })
    for (const [a, b] of constellation.lines) {
      edges.push(edge(nodeIdOfStar[a]!, nodeIdOfStar[b]!, 'sky'))
    }
    for (const item of extras) {
      edges.push(edge(item.parent!, item.id, 'sky'))
    }
    if (layout === 'wide') {
      // On narrow screens these would run through every constellation stacked below.
      edges.push(edge(ROOT_ID, topicId, 'link'))
    }
  }

  // Positions from measured sizes: the star dot (not the label) sits on the star.
  const layoutFn: LayoutFn = graphNodes => {
    const positions: Record<string, XYPosition> = {}
    for (const node of graphNodes) {
      const center = centers.get(node.id)
      const kind = kinds.get(node.id)
      if (!center || !kind) {
        continue
      }
      const { width, height } = node.dimensions
      if (kind.kind === 'star') {
        const dot = DOT_SIZE[kind.variant]
        const anchorX = kind.side === 'right' ? dot / 2 : width - dot / 2
        positions[node.id] = { x: center.x - anchorX, y: center.y - height / 2 }
      } else {
        positions[node.id] = { x: center.x - width / 2, y: center.y - height / 2 }
      }
    }
    return positions
  }

  return { nodes, edges, layout: layoutFn }
}
