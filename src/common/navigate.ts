import type { Router } from 'vue-router'

// Internal paths (starting with '/') use the router; anything else opens in a new tab.
export function navigate (router: Router, target: string | undefined) {
  if (!target) {
    return
  }
  if (target.startsWith('/')) {
    router.push(target)
    return
  }
  window.open(target, '_blank', 'noopener')
}
