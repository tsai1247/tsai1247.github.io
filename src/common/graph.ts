import type { GraphNode, XYPosition } from '@vue-flow/core'

/** One node of the profile tree. Ids are index paths: 'n', 'n-0', 'n-0-1', … */
export interface TreeNode {
  label: string
  sub?: string
  icon?: string
  /** '/path' navigates inside the site; anything else opens in a new tab. */
  link?: string
  /** Image key in src/assets (root node). */
  background?: string
  children?: TreeNode[]
}

/** Computes node positions from measured node sizes. */
export type LayoutFn = (nodes: GraphNode[]) => Record<string, XYPosition>

/** "A（a1、a2）、B" — every label below `node`, nested in parentheses. */
export function summarize (node: TreeNode): string {
  return (node.children ?? [])
    .map(child => child.children?.length ? `${child.label}（${summarize(child)}）` : child.label)
    .join('、')
}

/** Ids of nodes with children at `minDepth` or deeper (for a default collapsed set). */
export function collapsibleIds (root: TreeNode, minDepth: number): string[] {
  const ids: string[] = []
  function visit (node: TreeNode, id: string, depth: number) {
    if (!node.children?.length) {
      return
    }
    if (depth >= minDepth) {
      ids.push(id)
    }
    node.children.forEach((child, i) => visit(child, `${id}-${i}`, depth + 1))
  }
  visit(root, 'n', 0)
  return ids
}
