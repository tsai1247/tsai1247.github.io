import type { TreeNode } from '@/common/graph'
import type { SkyLayout, SkyOptions } from '@/common/sky'
import { collapsibleIds } from '@/common/graph'
import { buildSky } from '@/common/sky'

/**
 * Content for the profile graph (/profile). Every node can have `children`, to any depth.
 * Fields: label, sub (second line), icon (mdi-*), link ('/path' in-site, else new tab).
 * Layout is automatic: each top-level branch becomes a real constellation, picked by size.
 * Everything marked TODO is a placeholder.
 */
export const profileTree: TreeNode = {
  label: 'Home',
  background: 'avatar',
  link: '/',
  children: [
    {
      label: '關於我',
      icon: 'mdi-account-outline',
      // TODO
      children: [
        { label: '一句話介紹自己' },
        { label: '興趣或目前在做的事' },
      ],
    },
    {
      label: '經歷',
      icon: 'mdi-briefcase-outline',
      // TODO
      children: [
        {
          label: '公司 A',
          sub: '職稱 · 2023 – 現在',
          children: [
            { label: '成果 1' },
            { label: '成果 2' },
          ],
        },
        {
          label: '公司 B',
          sub: '職稱 · 2021 – 2023',
          children: [
            { label: '成果 1' },
            { label: '成果 2' },
          ],
        },
      ],
    },
    {
      label: '技能',
      icon: 'mdi-tools',
      // TODO
      children: [
        { label: '分類 A', children: [{ label: '技能 1' }, { label: '技能 2' }] },
        { label: '分類 B', children: [{ label: '技能 3' }, { label: '技能 4' }] },
        { label: '分類 C', children: [{ label: '技能 5' }, { label: '技能 6' }] },
      ],
    },
    {
      label: '作品',
      icon: 'mdi-folder-star-outline',
      // TODO
      children: [
        { label: '作品 A', sub: '一句話說明', link: 'https://github.com/tsai1247' },
        { label: '作品 B', sub: '一句話說明', link: 'https://github.com/tsai1247' },
      ],
    },
    {
      label: '聯絡',
      icon: 'mdi-message-outline',
      children: [
        { label: 'LinkedIn', icon: 'mdi-linkedin', link: 'https://www.linkedin.com/in/wen-lung-tsai-357330209' },
        { label: 'GitHub', icon: 'mdi-github', link: 'https://github.com/tsai1247' },
        // TODO: add link: 'mailto:you@example.com'
        { label: 'Email', icon: 'mdi-email-outline' },
      ],
    },
  ],
}

export function profileGraph (layout: SkyLayout, options: SkyOptions) {
  return buildSky(profileTree, layout, options)
}

// Topics start expanded; everything deeper starts collapsed.
export const defaultCollapsed = () => new Set(collapsibleIds(profileTree, 2))
