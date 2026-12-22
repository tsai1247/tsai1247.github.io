import type { TreeNode } from '@/common/graph'
import type { SkyLayout, SkyOptions } from '@/common/sky'
import { collapsibleIds, pending } from '@/common/graph'
import { buildSky } from '@/common/sky'

/**
 * Content for the home page star chart. Every node can have `children`, to any depth.
 * Fields: label, sub (second line), icon (mdi-*), link ('/path' in-site, else new tab).
 * Layout is automatic: each top-level branch becomes a real constellation, picked by size.
 * `pending()` marks content not written yet; it renders as "觀測研究中".
 */
export const profileTree: TreeNode = {
  label: 'tsai1247',
  background: 'avatar',
  children: [
    {
      label: '關於我',
      icon: 'mdi-account-outline',
      children: [pending(), pending()],
    },
    {
      label: '經歷',
      icon: 'mdi-briefcase-outline',
      // e.g. { label: '公司', sub: '職稱 · 2023 – 現在', children: [{ label: '成果' }] }
      children: [pending(), pending()],
    },
    {
      label: '技能',
      icon: 'mdi-tools',
      // e.g. { label: '分類', children: [{ label: '技能' }] }
      children: [pending(), pending(), pending()],
    },
    {
      label: '作品',
      icon: 'mdi-folder-star-outline',
      // e.g. { label: '作品', sub: '一句話說明', link: 'https://github.com/...' }
      children: [pending(), pending()],
    },
    {
      label: '聯絡',
      icon: 'mdi-message-outline',
      children: [
        { label: 'LinkedIn', icon: 'mdi-linkedin', link: 'https://www.linkedin.com/in/wen-lung-tsai-357330209' },
        { label: 'GitHub', icon: 'mdi-github', link: 'https://github.com/tsai1247' },
        // When ready: { label: 'Email', icon: 'mdi-email-outline', link: 'mailto:...' }
        { ...pending('Email'), icon: 'mdi-email-outline' },
      ],
    },
  ],
}

export function profileGraph (layout: SkyLayout, options: SkyOptions) {
  return buildSky(profileTree, layout, options)
}

// Topics start expanded; everything deeper starts collapsed.
export const defaultCollapsed = () => new Set(collapsibleIds(profileTree, 2))
