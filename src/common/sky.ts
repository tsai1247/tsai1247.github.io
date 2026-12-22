import type { Constellation } from '@/common/constellations'
import type { TreeNode } from '@/common/graph'
import { TAIPEI } from '@/common/clock'
import { constellations, PICKABLE } from '@/common/constellations'

/**
 * Lays the profile tree out on the real sky. The root (avatar) sits on Polaris and each topic
 * branch becomes one real constellation, at its true position; every node of a branch sits on
 * a star of that constellation and the figure lines are the constellation's own.
 *
 * - Constellations are picked by branch size (see pickConstellation).
 * - Children are placed on stars next to their parent's star when possible.
 * - More nodes than stars: the extras are added as faint stars beside their parent.
 * - All other constellations are returned too, as unlabelled background figures.
 */

export type StarKind = 'topic' | 'leaf' | 'pending'

/** What the star chart labels: the profile, every constellation and named star, or both. */
export type SkyMode = 'profile' | 'sky' | 'both'

/** Polaris: right ascension and declination in degrees. */
export const POLARIS = { ra: 37.955, dec: 89.264 }

export interface SkyPoint {
  ra: number
  dec: number
  mag: number
  /** B-V colour index (blue < 0 < 0.6 white-yellow < 1.5 red). */
  bv: number
  /** "Chinese|English|designation|constellation", parts may be empty. */
  name?: string
}

/** A labelled star: one profile node. */
export interface SkyLabel extends SkyPoint {
  id: string
  kind: StarKind
  /** Constellation id, for hover highlighting. */
  group: string
  /** Entrance order of its constellation. */
  order: number
  data: Omit<TreeNode, 'children'> & { tooltip?: string }
}

export interface SkyFigure {
  id: string
  /** "Chinese Latin", e.g. "天琴座 Lyra". */
  name: string
  zh: string
  latin: string
  points: (SkyPoint & { kind?: StarKind })[]
  lines: [number, number][]
  /** Set for constellations that hold a profile branch. */
  order?: number
}

export interface SkyScene {
  avatar: SkyPoint & { data: Omit<TreeNode, 'children'> }
  labels: SkyLabel[]
  /** Profile constellations first, then the background ones. */
  figures: SkyFigure[]
  /** Avatar to each topic star. */
  links: { to: SkyPoint, group: string, order: number }[]
}

// Branches only use constellations that climb at least this high (degrees) for the default
// observer, so none is stuck near or below the horizon all night.
const MIN_PEAK_ALTITUDE = 25

/** Highest altitude a constellation reaches for the default observer (its centre's transit). */
function peakAltitude (c: Constellation) {
  const dec = c.sky.reduce((sum, [, d]) => sum + d, 0) / c.sky.length
  return 90 - Math.abs(TAIPEI.lat - dec)
}

// Angular distance of extra stars from their parent, in degrees.
const EXTRA_DEG = 2.5

interface TreeItem {
  id: string
  node: TreeNode
  parent?: string
  depth: number
}

/** Breadth-first list of one topic's subtree. */
function walk (topic: TreeNode, id: string): TreeItem[] {
  const items: TreeItem[] = [{ id, node: topic, depth: 1 }]
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!
    for (const [index, child] of (item.node.children ?? []).entries()) {
      items.push({ id: `${item.id}-${index}`, node: child, parent: item.id, depth: item.depth + 1 })
    }
  }
  return items
}

/**
 * First constellation (catalog order = most recognisable first) with enough stars and not
 * too many spare ones; otherwise the smallest that fits; otherwise the largest left.
 */
function pickConstellation (size: number, used: Set<string>): Constellation {
  const free = constellations.slice(0, PICKABLE)
    .filter(c => !used.has(c.id) && peakAltitude(c) >= MIN_PEAK_ALTITUDE)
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
      : (parentStar === undefined ? undefined : nearestFree(parentStar))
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
 * furthest apart (their labels are the largest).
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

/** Written / total nodes below `node`. */
function progress (node: TreeNode): { done: number, total: number } {
  let done = 0
  let total = 0
  for (const child of node.children ?? []) {
    const sub = progress(child)
    done += sub.done + (child.pending ? 0 : 1)
    total += sub.total + 1
  }
  return { done, total }
}

/** Short display form of a link: no scheme, no trailing slash. */
function displayLink (link: string) {
  return link.replace(/^(https?:\/\/(www\.)?|mailto:)/, '').replace(/\/$/, '')
}

const pointsOf = (c: Constellation): SkyPoint[] =>
  c.sky.map(([ra, dec, mag, bv], i) => ({ ra, dec, mag, bv, name: c.names[i] }))

export function buildSky (root: TreeNode): SkyScene {
  const { children: _, ...rootData } = root
  const labels: SkyLabel[] = []
  const figures: SkyFigure[] = []
  const links: SkyScene['links'] = []
  const used = new Set<string>()

  for (const [order, topic] of (root.children ?? []).entries()) {
    const items = walk(topic, `n-${order}`)
    const c = pickConstellation(items.length, used)
    used.add(c.id)
    const { starOf, extras } = assignStars(items, c)
    const figure: SkyFigure = { id: c.id, name: `${c.zh} ${c.en}`, zh: c.zh, latin: c.en, points: pointsOf(c), lines: [...c.lines], order }

    const indexOf = new Map(starOf)
    for (const [k, item] of extras.entries()) {
      // Beside the parent, fanned out so several extras do not stack.
      const parent = figure.points[indexOf.get(item.parent!)!]!
      const angle = (k * 2.4) % (2 * Math.PI)
      const dec = parent.dec + EXTRA_DEG * Math.sin(angle)
      const ra = parent.ra + EXTRA_DEG * Math.cos(angle) / Math.max(Math.cos(dec * Math.PI / 180), 0.05)
      indexOf.set(item.id, figure.points.length)
      figure.lines.push([indexOf.get(item.parent!)!, figure.points.length])
      figure.points.push({ ra, dec, mag: 4.5, bv: 0.6 })
    }

    for (const item of items) {
      const point = figure.points[indexOf.get(item.id)!]!
      const kind: StarKind = item.depth === 1 ? 'topic' : (item.node.pending ? 'pending' : 'leaf')
      point.kind = kind
      const { children: _children, ...fields } = item.node
      let tooltip = fields.detail ?? (fields.link ? displayLink(fields.link) : undefined)
      if (kind === 'topic') {
        const { done, total } = progress(item.node)
        tooltip ??= `已觀測 ${done} / ${total}`
        links.push({ to: point, group: c.id, order })
      }
      labels.push({ ...point, id: item.id, kind, group: c.id, order, data: { ...fields, tooltip } })
    }
    figures.push(figure)
  }

  for (const c of constellations) {
    if (!used.has(c.id)) {
      figures.push({ id: c.id, name: `${c.zh} ${c.en}`, zh: c.zh, latin: c.en, points: pointsOf(c), lines: c.lines })
    }
  }

  return { avatar: { ...POLARIS, mag: 1.97, bv: 0.64, name: '北極星|Polaris|α|UMi', data: rootData }, labels, figures, links }
}
