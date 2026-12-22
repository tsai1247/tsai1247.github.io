import type { GraphNode, XYPosition } from '@vue-flow/core'

/** One node of the profile tree. Ids are index paths: 'n', 'n-0', 'n-0-1', … */
export interface TreeNode {
  label: string
  sub?: string
  /** Shown on hover. Links default to their address. */
  detail?: string
  icon?: string
  /** '/path' navigates inside the site; anything else opens in a new tab. */
  link?: string
  /** Image key in src/assets (root node). */
  background?: string
  /** Not written yet: shown as a faint star marked "under observation". */
  pending?: boolean
  children?: TreeNode[]
}

export const PENDING_TEXT = '觀測研究中'

/** A placeholder node for content that is still to come. */
export const pending = (label = PENDING_TEXT): TreeNode => ({ label, pending: true })

/** Computes node positions from measured node sizes. */
export type LayoutFn = (nodes: GraphNode[]) => Record<string, XYPosition>
