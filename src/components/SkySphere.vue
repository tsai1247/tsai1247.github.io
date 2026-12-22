<script setup lang="ts">
  import type { SkyLabel, SkyMode, SkyPoint, SkyScene, StarKind } from '@/common/sky'
  import type { Mat3, Vec3 } from '@/common/sphere'
  import type { DialogTarget } from '@/common/skyinfo'
  import { useTheme } from 'vuetify'
  import images from '@/common/images'
  import { simulatedNow, skyClock } from '@/common/clock'
  import { equatorialToHorizon, horizonView, multiply, normalize, rollView, slerp, starColor, toCamera, toVec } from '@/common/sphere'
  import { dialogPages, parseStarName } from '@/common/skyinfo'
  import { namedStars, starfield, starfieldNames } from '@/common/starfield'

  const props = withDefaults(defineProps<{
    scene: SkyScene
    /** profile: personal labels only; sky: every constellation and named star; both. */
    mode?: SkyMode
  }>(), { mode: 'profile' })
  const personal = computed(() => props.mode !== 'sky')
  const skyInfo = computed(() => props.mode !== 'profile')
  watch(personal, value => {
    if (!value) {
      leaveFocus()
      hovered.value = undefined
    }
  })

  // Half the larger screen side spans this many degrees at zoom 1.
  const HALF_FOV_DEG = 60
  const ZOOM_RANGE = [0.35, 4] as const
  // Points further than this behind the view plane are not drawn (stereographic blows up).
  const CLIP_Z = -0.15
  // Narrow screens get a smaller avatar and start zoomed in, so small figures (Lyra) have room.
  const NARROW = 600
  const avatarSize = ref(96)
  const startZoom = () => window.innerWidth < NARROW ? 1.4 : 1
  const LABEL_GAP = 8
  // Seconds: when each constellation starts to appear, and the spacing between them.
  const ENTER_START = 0.25
  const ENTER_STEP = 0.22

  const theme = useTheme()
  const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const root = ref<HTMLElement>()
  const canvas = ref<HTMLCanvasElement>()
  const avatarEl = ref<HTMLElement>()
  const labelEls: HTMLElement[] = []
  const captionEls: HTMLElement[] = []
  const hovered = ref<string>()
  // A constellation picked by clicking its topic: the view turns to it and shows its details.
  const focused = ref<string>()
  // Highlighted constellation: under the pointer, else the focused one.
  const highlight = computed(() => hovered.value ?? focused.value)
  // Phones: only topic names until a constellation is focused or the view is zoomed in.
  const compact = ref(false)
  // Details (sub-labels, captions, faint names) wait until the view is zoomed in, and until
  // stars are far enough apart on screen to hold them: smaller screens must zoom in further.
  const DETAIL_ZOOM = 1.6
  // Pixels per radian at the centre, about 17 px per degree: labels are nearly the same size
  // on every screen, so they need the same spacing between stars.
  const DETAIL_DENSITY = 950
  const zoomedIn = () => zoom >= DETAIL_ZOOM && pixelScale() >= DETAIL_DENSITY
  // Smallest zoom that counts as zoomed in on this screen (a hair over, against rounding).
  const detailZoom = () => Math.max(DETAIL_ZOOM, DETAIL_DENSITY / baseScale) * 1.01

  const avatarSrc = computed(() => props.scene.avatar.data.background
    ? images.assetsImages[props.scene.avatar.data.background]
    : undefined)
  const captions = computed(() => props.scene.figures.filter(f => f.order !== undefined))
  // Topics first, then links, then the rest: who keeps their spot when labels collide.
  const RANK: Record<StarKind, number> = { topic: 0, leaf: 2, pending: 3 }
  const labelOrder = computed(() => props.scene.labels
    .map((label, index) => ({ index, rank: RANK[label.kind] - (label.data.link ? 1 : 0) }))
    .sort((a, b) => a.rank - b.rank)
    .map(item => item.index))

  // ---- Precomputed world vectors ----

  function hash (i: number) {
    const x = Math.sin(i * 12.9898) * 43_758.5453
    return x - Math.floor(x)
  }

  interface Star { v: Vec3, mag: number, color: string, phase: number, speed: number }
  const toStar = (ra: number, dec: number, mag: number, bv: number, seed: number): Star => ({
    v: toVec(ra, dec),
    mag,
    color: starColor(bv),
    phase: hash(seed) * Math.PI * 2,
    speed: 1.2 + hash(seed + 0.5) * 2.4,
  })

  const background: Star[] = []
  const backgroundPoints: SkyPoint[] = []
  for (let i = 0; i < starfield.length; i += 4) {
    background.push(toStar(starfield[i]!, starfield[i + 1]!, starfield[i + 2]!, starfield[i + 3]!, i))
    backgroundPoints.push({ ra: starfield[i]!, dec: starfield[i + 1]!, mag: starfield[i + 2]!, bv: starfield[i + 3]!, name: starfieldNames[i / 4] })
  }

  const figures = computed(() => props.scene.figures.map((figure, f) => {
    const stars = figure.points.map((p, i) => ({ ...toStar(p.ra, p.dec, p.mag, p.bv, f * 100 + i), kind: p.kind }))
    const centre = normalize(stars.reduce<Vec3>((sum, s) => [sum[0] + s.v[0], sum[1] + s.v[1], sum[2] + s.v[2]], [0, 0, 0]))
    return { ...figure, stars, centre }
  }))
  const avatarVec = computed(() => toVec(props.scene.avatar.ra, props.scene.avatar.dec))
  const named = namedStars.map(([ra, dec, mag, zh, en]) => ({ v: toVec(ra, dec), mag, zh, en }))
  // Named stars that hold a profile label (skipped in "both", where the label already sits there).
  const namedOnLabels = computed(() => {
    const taken = [avatarVec.value, ...props.scene.labels.map(label => toVec(label.ra, label.dec))]
    return new Set(named.filter(star => taken.some(v =>
      star.v[0] * v[0] + star.v[1] * v[1] + star.v[2] * v[2] > Math.cos(0.5 * Math.PI / 180))))
  })
  /** Constellation names drawn on the canvas this frame, for taps. */
  const nameBoxes: { id: string, x: number, y: number, w: number, h: number }[] = []

  const labelVecs = computed(() => props.scene.labels.map(l => toVec(l.ra, l.dec)))
  const arcs = computed(() => props.scene.links.map(link => {
    const to = toVec(link.to.ra, link.to.dec)
    return { ...link, points: Array.from({ length: 49 }, (_, i) => slerp(avatarVec.value, to, i / 48)) }
  }))

  // ---- Time and place readout ----

  const readout = ref('')
  const timeFormat = new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  })
  function updateReadout () {
    readout.value = `${timeFormat.format(simulatedNow())} · ${skyClock.observer.name}`
  }
  let readoutTimer = 0

  // ---- View state ----
  // The view is an azimuth / altitude in the observer's horizon frame; the sky turns under it
  // with (simulated) time.

  const RAD = Math.PI / 180
  let toHorizon: Mat3 = equatorialToHorizon(simulatedNow(), skyClock.observer.lat, skyClock.observer.lon)
  let viewAz = 0
  let viewAlt = 30 * RAD
  // Rotation about the view axis (two-finger twist), radians, clockwise on screen.
  let viewRoll = 0
  const viewMatrix = () => multiply(rollView(viewRoll), horizonView(viewAz, viewAlt))
  let camera: Mat3 = multiply(viewMatrix(), toHorizon)

  function updateCamera () {
    toHorizon = equatorialToHorizon(simulatedNow(), skyClock.observer.lat, skyClock.observer.lon)
    camera = multiply(viewMatrix(), toHorizon)
  }

  /** Altitude (radians) of an equatorial vector right now. */
  const altitudeOf = (v: Vec3) => Math.asin(Math.max(-1, Math.min(1, toCamera(toHorizon, v)[2])))
  const azimuthOf = (v: Vec3) => {
    const h = toCamera(toHorizon, v)
    return Math.atan2(h[1], h[0])
  }

  /**
   * Initial view: toward the avatar and the topics above the horizon near it, high enough to
   * show some sky and low enough to keep the horizon in view.
   */
  function homeView () {
    // Narrow screens hold less: lean harder on the avatar so it stays in view.
    const targets = Array.from({ length: window.innerWidth < NARROW ? 4 : 2 }, () => avatarVec.value)
    for (const arc of arcs.value) {
      const v = arc.points[arc.points.length - 1]!
      const a = avatarVec.value
      if (altitudeOf(v) > 0 && a[0] * v[0] + a[1] * v[1] + a[2] * v[2] > Math.cos(70 * RAD)) {
        targets.push(v)
      }
    }
    let x = 0
    let y = 0
    let alt = 0
    for (const v of targets) {
      x += Math.cos(azimuthOf(v))
      y += Math.sin(azimuthOf(v))
      alt += altitudeOf(v)
    }
    return { az: Math.atan2(y, x), alt: Math.min(50 * RAD, Math.max(18 * RAD, alt / targets.length)), roll: 0 }
  }

  let zoom = startZoom()
  let width = 0
  let height = 0
  let baseScale = 1
  let velocity = { x: 0, y: 0 }
  interface ViewTarget { az: number, alt: number, zoom: number, roll: number }
  let recenter: { from: ViewTarget, to: ViewTarget, start: number } | undefined
  let startTime = 0
  let raf = 0

  const pixelScale = () => baseScale * zoom

  function resize () {
    const el = root.value
    const c = canvas.value
    if (!el || !c) {
      return
    }
    width = el.clientWidth
    avatarSize.value = width < NARROW ? 64 : 96
    compact.value = width < NARROW
    height = el.clientHeight
    baseScale = Math.max(width, height) / 2 / (2 * Math.tan(HALF_FOV_DEG * Math.PI / 360))
    const dpr = window.devicePixelRatio || 1
    c.width = Math.round(width * dpr)
    c.height = Math.round(height * dpr)
    c.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0)
    for (const el of labelEls) {
      delete el.dataset.w
    }
  }

  /** Screen position and depth of a world vector, or undefined when behind the viewer. */
  function project (v: Vec3): [number, number, number] | undefined {
    const c = toCamera(camera, v)
    if (c[2] < CLIP_Z) {
      return undefined
    }
    const k = 2 * pixelScale() / (1 + c[2])
    return [width / 2 + k * c[0], height / 2 - k * c[1], c[2]]
  }

  const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
  const radiusOf = (mag: number) => Math.min(4.8, Math.max(0.75, (6.2 - mag) * 0.6)) * zoom ** 0.35

  function twinkle (star: Star, t: number) {
    if (reducedMotion) {
      return 1
    }
    // Two beating waves give an irregular flicker; faint stars flicker more.
    const amount = star.mag > 3 ? 0.55 : 0.3
    const wave = (0.5 + 0.5 * Math.sin(t * star.speed + star.phase)) * (0.6 + 0.4 * Math.sin(t * star.speed * 2.3 + star.phase * 1.7))
    return 1 - amount * wave
  }

  function hexToRgb (hex: string) {
    const n = Number.parseInt(hex.slice(1), 16)
    return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`
  }

  // ---- Drawing ----

  function draw (t: number) {
    const ctx = canvas.value?.getContext('2d')
    if (!ctx) {
      return
    }
    const dark = theme.global.current.value.dark
    const primary = hexToRgb(theme.global.current.value.colors.primary)
    const ink = dark ? '205, 218, 255' : '25, 40, 75'
    const enter = (order: number) => reducedMotion ? 1 : clamp01((t - ENTER_START - order * ENTER_STEP) / 0.7)
    const fieldAlpha = reducedMotion ? 1 : clamp01(t / 1.2)
    ctx.clearRect(0, 0, width, height)

    // Background stars.
    for (const star of background) {
      const p = project(star.v)
      if (!p || p[0] < -10 || p[1] < -10 || p[0] > width + 10 || p[1] > height + 10) {
        continue
      }
      const r = radiusOf(star.mag)
      const alpha = fieldAlpha * twinkle(star, t) * Math.min(1, 1.4 - star.mag * 0.14)
      drawStar(ctx, p[0], p[1], r, dark ? star.color : ink, alpha, dark && star.mag < 1.8)
    }

    // Constellation figures: background ones faint and behind the ground; profile ones bright
    // and drawn over the ground, so they stay visible below the horizon.
    ctx.lineCap = 'round'
    const drawFigure = (figure: (typeof figures.value)[number]) => {
      const mine = personal.value && figure.order !== undefined
      // Slightly softer below the horizon, to read as "under the ground".
      const below = mine && altitudeOf(figure.centre) < 0 ? 0.75 : 1
      const shown = (mine ? enter(figure.order!) : fieldAlpha) * below
      if (shown <= 0) {
        return
      }
      const dim = highlight.value !== undefined && highlight.value !== figure.id
      const lit = highlight.value === figure.id
      const points = figure.stars.map(s => project(s.v))
      const draw = mine && !reducedMotion ? clamp01((t - ENTER_START - 0.35 - figure.order! * ENTER_STEP) / 1.1) : 1
      const plain = skyInfo.value ? 0.34 : 0.13
      // A focused or hovered background constellation lights up like a profile one.
      ctx.strokeStyle = `rgba(${ink}, ${(mine ? (lit ? 0.95 : (dim ? 0.15 : 0.55)) : (lit ? 0.7 : (dim ? plain * 0.4 : plain))) * shown})`
      ctx.lineWidth = mine ? (lit ? 1.8 : 1.2) : (lit ? 1.3 : 0.8)
      ctx.beginPath()
      for (const [a, b] of figure.lines) {
        const pa = points[a]
        const pb = points[b]
        if (pa && pb) {
          ctx.moveTo(pa[0], pa[1])
          ctx.lineTo(pa[0] + (pb[0] - pa[0]) * draw, pa[1] + (pb[1] - pa[1]) * draw)
        }
      }
      ctx.stroke()

      if (mine) {
        for (const [i, star] of figure.stars.entries()) {
          const p = points[i]
          if (p) {
            drawFigureStar(ctx, p[0], p[1], star, t, shown * (dim ? 0.3 : 1), dark ? star.color : ink, primary, dark)
          }
        }
      } else {
        const c = project(figure.centre)
        const roomy = !compact.value || zoomedIn()
        ctx.textAlign = 'center'
        if (skyInfo.value && c && c[2] > 0.1) {
          // Constellation view: every name, with the Latin name when there is room.
          const text = roomy ? figure.name : figure.zh
          ctx.font = '13px Roboto, sans-serif'
          const w = ctx.measureText(text).width
          const box = { id: figure.id, x: c[0] - w / 2, y: c[1] - 14, w, h: 18 }
          if (underOverlay(box)) {
            return
          }
          ctx.fillStyle = `rgba(${ink}, ${(dim ? 0.25 : 0.62) * fieldAlpha})`
          ctx.font = '13px Roboto, sans-serif'
          ctx.fillText(text, c[0], c[1])
          nameBoxes.push(box)
        } else if (c && c[2] > 0.3 && zoomedIn()) {
          // Background names only when there is room for them.
          ctx.fillStyle = `rgba(${ink}, ${(dim ? 0.08 : 0.28) * fieldAlpha})`
          ctx.font = '12px Roboto, sans-serif'
          ctx.fillText(figure.zh, c[0], c[1])
          const w = ctx.measureText(figure.zh).width
          nameBoxes.push({ id: figure.id, x: c[0] - w / 2, y: c[1] - 13, w, h: 16 })
        }
      }
    }
    nameBoxes.length = 0
    const isMine = (figure: (typeof figures.value)[number]) => personal.value && figure.order !== undefined
    for (const figure of figures.value) {
      if (!isMine(figure)) {
        drawFigure(figure)
      }
    }
    if (skyInfo.value) {
      drawStarNames(ctx, ink, fieldAlpha)
    }
    drawGround(ctx, dark, ink)
    for (const figure of figures.value) {
      if (isMine(figure)) {
        drawFigure(figure)
      }
    }

    // Avatar to topics: dotted great-circle arcs, over the ground too.
    for (const arc of personal.value ? arcs.value : []) {
      const lit = highlight.value === arc.group
      const shown = enter(arc.order)
      ctx.setLineDash([2, 7])
      ctx.lineDashOffset = lit && !reducedMotion ? -t * 18 : 0
      ctx.strokeStyle = `rgba(${ink}, ${(lit ? 0.7 : 0.25) * shown})`
      ctx.lineWidth = lit ? 1.4 : 1
      ctx.beginPath()
      let pen = false
      for (const v of arc.points) {
        const p = project(v)
        if (p && p[2] > 0) {
          if (pen) {
            ctx.lineTo(p[0], p[1])
          } else {
            ctx.moveTo(p[0], p[1])
          }
          pen = true
        } else {
          pen = false
        }
      }
      ctx.stroke()
      ctx.setLineDash([])
    }
  }

  // ---- Ground: everything below the horizon, drawn as a mesh of small patches so the
  //      stereographic curve stays exact at any view angle ----

  const COMPASS: [number, string, boolean][] = [
    [0, '北', true], [45, '東北', false], [90, '東', true], [135, '東南', false],
    [180, '南', true], [225, '西南', false], [270, '西', true], [315, '西北', false],
  ]
  const AZ_STEP = 5 * RAD
  const ALT_STEP = 6 * RAD
  // Ground patches may reach further behind the viewer than stars: they must cover the corners.
  const GROUND_CLIP = -0.7

  function projectHorizon (view: Mat3, az: number, alt: number): [number, number] | undefined {
    const v: Vec3 = [Math.cos(alt) * Math.cos(az), Math.cos(alt) * Math.sin(az), Math.sin(alt)]
    const c = toCamera(view, v)
    if (c[2] < GROUND_CLIP) {
      return undefined
    }
    const k = 2 * pixelScale() / (1 + c[2])
    return [width / 2 + k * c[0], height / 2 - k * c[1]]
  }

  function drawGround (ctx: CanvasRenderingContext2D, dark: boolean, ink: string) {
    const view = viewMatrix()
    const azSteps = Math.round(2 * Math.PI / AZ_STEP)
    const altSteps = Math.round(Math.PI / 2 / ALT_STEP)
    const grid: ([number, number] | undefined)[][] = []
    for (let j = 0; j <= altSteps; j++) {
      const row: ([number, number] | undefined)[] = []
      for (let i = 0; i <= azSteps; i++) {
        row.push(projectHorizon(view, i * AZ_STEP, -j * ALT_STEP))
      }
      grid.push(row)
    }

    // Translucent, so stars and labels below the horizon still show faintly.
    ctx.fillStyle = dark ? 'rgba(6, 10, 9, 0.86)' : 'rgba(118, 138, 124, 0.78)'
    ctx.beginPath()
    for (let j = 0; j < altSteps; j++) {
      for (let i = 0; i < azSteps; i++) {
        const quad = [grid[j]![i], grid[j]![i + 1], grid[j + 1]![i + 1], grid[j + 1]![i]]
        if (quad.every(Boolean)) {
          ctx.moveTo(quad[0]![0], quad[0]![1])
          for (const q of quad.slice(1)) {
            ctx.lineTo(q![0], q![1])
          }
          ctx.closePath()
        }
      }
    }
    // Patches overlap slightly at shared edges; nonzero fill keeps them seamless.
    ctx.fill('nonzero')

    // Horizon line with a soft glow above it.
    const horizon = grid[0]!
    const strokeHorizon = () => {
      ctx.beginPath()
      let pen = false
      for (const p of horizon) {
        if (p) {
          if (pen) {
            ctx.lineTo(p[0], p[1])
          } else {
            ctx.moveTo(p[0], p[1])
          }
          pen = true
        } else {
          pen = false
        }
      }
      ctx.stroke()
    }
    ctx.lineCap = 'round'
    ctx.strokeStyle = dark ? 'rgba(120, 150, 210, 0.10)' : 'rgba(255, 255, 255, 0.35)'
    ctx.lineWidth = 26
    strokeHorizon()
    ctx.strokeStyle = `rgba(${ink}, ${dark ? 0.55 : 0.5})`
    ctx.lineWidth = 1.2
    strokeHorizon()

    // Compass points just below the horizon.
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const [deg, name, major] of COMPASS) {
      const p = projectHorizon(view, deg * RAD, -2.5 * RAD)
      if (p && p[0] > -40 && p[0] < width + 40 && p[1] > -40 && p[1] < height + 40) {
        ctx.font = major ? '600 15px Roboto, sans-serif' : '12px Roboto, sans-serif'
        ctx.fillStyle = `rgba(${ink}, ${major ? 0.85 : 0.5})`
        ctx.fillText(name, p[0], p[1])
      }
    }
    ctx.textBaseline = 'alphabetic'
  }

  /** Names of the brightest stars, beside each star. */
  function drawStarNames (ctx: CanvasRenderingContext2D, ink: string, alpha: number) {
    const roomy = !compact.value || zoomedIn()
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    for (const star of named) {
      if (personal.value && namedOnLabels.value.has(star)) {
        continue
      }
      const p = project(star.v)
      if (!p || p[2] < 0.1) {
        continue
      }
      const x = p[0] + radiusOf(star.mag) + 6
      ctx.font = '12px Roboto, sans-serif'
      const w = ctx.measureText(star.zh).width
      if (underOverlay({ x, y: p[1] - 8, w, h: 16 })) {
        continue
      }
      ctx.fillStyle = `rgba(${ink}, ${0.85 * alpha})`
      ctx.fillText(star.zh, x, p[1])
      if (roomy) {
        ctx.font = '11px Roboto, sans-serif'
        ctx.fillStyle = `rgba(${ink}, ${0.5 * alpha})`
        ctx.fillText(star.en, x + w + 5, p[1])
      }
    }
    ctx.textBaseline = 'alphabetic'
  }

  function drawStar (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, alpha: number, glow: boolean) {
    if (glow) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4)
      g.addColorStop(0, `rgba(${rgb}, ${0.45 * alpha})`)
      g.addColorStop(1, `rgba(${rgb}, 0)`)
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, r * 4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = `rgba(${rgb}, ${alpha})`
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  function drawFigureStar (ctx: CanvasRenderingContext2D, x: number, y: number, star: Star & { kind?: StarKind }, t: number, alpha: number, rgb: string, primary: string, glow: boolean) {
    const r = radiusOf(star.mag)
    if (star.kind === 'pending') {
      // Not observed yet: a hollow, slowly pulsing ring.
      const pulse = reducedMotion ? 1 : 0.55 + 0.45 * Math.sin(t * 2 + star.phase)
      ctx.strokeStyle = `rgba(${rgb}, ${alpha * pulse})`
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(x, y, Math.max(r, 4), 0, Math.PI * 2)
      ctx.stroke()
      return
    }
    const labelled = star.kind !== undefined
    // Glow reads as a halo on the night sky but as a smudge on the light one.
    drawStar(ctx, x, y, labelled ? Math.max(r, 3.5) : r, rgb, alpha * twinkle(star, t), glow)
    if (star.kind === 'topic') {
      ctx.strokeStyle = `rgba(${primary}, ${0.6 * alpha})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x, y, Math.max(r, 3.5) + 4, 0, Math.PI * 2)
      ctx.stroke()
    }
  }

  // ---- DOM overlay: avatar, labels and captions, placed without overlapping ----

  interface Box { x: number, y: number, w: number, h: number }
  /** Profile overlays placed last frame; canvas names keep clear of them. */
  const overlayBoxes: Box[] = []
  const underOverlay = (box: Box) => personal.value && overlayBoxes.some(t => hits(box, t))
  const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

  function place (el: HTMLElement | undefined, box: Box | undefined, below = false) {
    if (!el) {
      return
    }
    el.classList.toggle('sky-below', below)
    if (box) {
      el.style.transform = `translate(${box.x}px, ${box.y}px)`
      el.style.visibility = 'visible'
    } else {
      el.style.visibility = 'hidden'
    }
  }

  function measure (el: HTMLElement) {
    if (!el.dataset.w) {
      el.dataset.w = String(el.offsetWidth)
      el.dataset.h = String(el.offsetHeight)
    }
    return { w: Number(el.dataset.w), h: Number(el.dataset.h) }
  }

  function layoutDom () {
    layoutPointers()
    if (!personal.value) {
      for (const el of [avatarEl.value, ...labelEls, ...captionEls]) {
        place(el, undefined)
      }
      return
    }
    const taken: Box[] = overlayBoxes
    taken.length = 0
    const onScreen = (b: Box) => b.x + b.w > 0 && b.y + b.h > 0 && b.x < width && b.y < height
    // Details are not cut off at the screen edge: they move to another side or wait.
    const inside = (b: Box) => b.x >= 4 && b.y >= 4 && b.x + b.w <= width - 4 && b.y + b.h <= height - 4
    const detailed = (group: string) => zoomedIn() || focused.value === group

    const a = project(avatarVec.value)
    if (a && a[2] > 0) {
      const size = avatarSize.value
      const box = { x: a[0] - size / 2, y: a[1] - size / 2, w: size, h: size }
      taken.push(box)
      place(avatarEl.value, box, altitudeOf(avatarVec.value) < 0)
    } else {
      place(avatarEl.value, undefined)
    }

    for (const index of labelOrder.value) {
      const label = props.scene.labels[index]!
      const el = labelEls[index]
      if (!el) {
        continue
      }
      const topic = label.kind === 'topic'
      const p = project(labelVecs.value[index]!)
      if (!p || p[2] < 0.05 || (!topic && !detailed(label.group))) {
        place(el, undefined)
        continue
      }
      const { w, h } = measure(el)
      const g = LABEL_GAP + (label.kind === 'topic' ? 6 : 2)
      const [x, y] = p
      const candidates: Box[] = [
        { x: x + g, y: y - h / 2, w, h },
        { x: x - g - w, y: y - h / 2, w, h },
        { x: x + g / 2, y: y - g / 2 - h, w, h },
        { x: x + g / 2, y: y + g / 2, w, h },
        { x: x - g / 2 - w, y: y - g / 2 - h, w, h },
        { x: x - g / 2 - w, y: y + g / 2, w, h },
      ]
      // Topics always show; others give way when there is no free spot.
      const box = candidates.find(c => inside(c) && !taken.some(t => hits(c, t)))
        ?? (topic ? candidates.find(c => !taken.some(t => hits(c, t))) ?? candidates[0] : undefined)
      if (box && onScreen(box)) {
        taken.push(box)
        place(el, box, altitudeOf(labelVecs.value[index]!) < 0)
      } else {
        place(el, undefined)
      }
    }

    for (const [i, figure] of captions.value.entries()) {
      const el = captionEls[i]
      if (!el) {
        continue
      }
      if (!detailed(figure.id)) {
        place(el, undefined)
        continue
      }
      const full = figures.value.find(f => f.id === figure.id)!
      const points = full.stars.map(s => project(s.v)).filter(p => p && p[2] > 0) as [number, number, number][]
      if (points.length < full.stars.length / 2) {
        place(el, undefined)
        continue
      }
      const { w, h } = measure(el)
      const cx = points.reduce((s, p) => s + p[0], 0) / points.length
      const bottom = Math.max(...points.map(p => p[1]))
      const box = { x: cx - w / 2, y: bottom + 24, w, h }
      if (taken.some(t => hits(box, t)) || !inside(box)) {
        place(el, undefined)
      } else {
        taken.push(box)
        place(el, box, altitudeOf(full.centre) < 0)
      }
    }
  }

  // ---- Edge pointers: profile topics out of view get an arrow at the screen edge ----

  const topics = computed(() => props.scene.labels.filter(label => label.kind === 'topic'))
  const pointerEls: HTMLElement[] = []
  const POINTER_SIZE = 36
  // Clear of the corner controls: theme / mode switch at the top, readout / home at the bottom.
  const POINTER_INSET = { x: 18, top: 76, bottom: 76 }

  function layoutPointers () {
    for (const [i, topic] of topics.value.entries()) {
      const el = pointerEls[i]
      if (!el) {
        continue
      }
      const v = toVec(topic.ra, topic.dec)
      const p = project(v)
      const onScreen = p && p[0] >= 0 && p[0] <= width && p[1] >= 0 && p[1] <= height
      // Hidden while a constellation is focused: the view is locked on it.
      if (!personal.value || onScreen || focused.value !== undefined) {
        el.style.visibility = 'hidden'
        continue
      }
      // Direction from the screen centre, also for points behind the viewer.
      const c = toCamera(camera, v)
      let dx = c[0]
      let dy = -c[1]
      if (Math.hypot(dx, dy) < 1e-6) {
        dy = 1
      }
      const half = POINTER_SIZE / 2
      const left = POINTER_INSET.x + half
      const right = width - POINTER_INSET.x - half
      const top = POINTER_INSET.top + half
      const bottom = height - POINTER_INSET.bottom - half
      const cx = width / 2
      const cy = height / 2
      // Walk from the centre along the direction to the inset rectangle.
      const tx = dx > 0 ? (right - cx) / dx : (dx < 0 ? (left - cx) / dx : Infinity)
      const ty = dy > 0 ? (bottom - cy) / dy : (dy < 0 ? (top - cy) / dy : Infinity)
      const k = Math.min(tx, ty)
      el.style.transform = `translate(${cx + dx * k - half}px, ${cy + dy * k - half}px)`
      el.style.visibility = 'visible'
      const arrow = el.firstElementChild as HTMLElement | null
      if (arrow) {
        arrow.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`
      }
    }
  }

  /** Turn to a topic without zooming. */
  function lookAtTopic (topic: SkyLabel) {
    const v = toVec(topic.ra, topic.dec)
    flyTo({ az: azimuthOf(v), alt: altitudeOf(v), zoom, roll: viewRoll })
  }

  // ---- Animation loop ----

  function frame (now: number) {
    if (!startTime) {
      startTime = now
    }
    const t = (now - startTime) / 1000
    if (recenter) {
      const k = clamp01((now - recenter.start) / 700)
      const ease = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
      // Shortest way round in azimuth and roll.
      const shortest = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * ease
      viewAz = shortest(recenter.from.az, recenter.to.az)
      viewRoll = shortest(recenter.from.roll, recenter.to.roll)
      viewAlt = recenter.from.alt + (recenter.to.alt - recenter.from.alt) * ease
      zoom = recenter.from.zoom + (recenter.to.zoom - recenter.from.zoom) * ease
      if (k >= 1) {
        recenter = undefined
      }
    } else if (!dragging && (Math.abs(velocity.x) > 1e-5 || Math.abs(velocity.y) > 1e-5)) {
      // Glide after a flick.
      turnRad(velocity.x, velocity.y)
      velocity = { x: velocity.x * 0.92, y: velocity.y * 0.92 }
    }
    updateCamera()
    draw(t)
    layoutDom()
    raf = requestAnimationFrame(frame)
  }

  // ---- Input: drag to turn the sphere, wheel / pinch to zoom ----

  const pointers = new Map<number, { x: number, y: number }>()
  let dragging = false
  let moved = 0
  let suppressClick = false

  /** Sky follows the pointer: right turns the view left (west to east), down tilts it up. */
  function turnRad (screenDx: number, screenDy: number) {
    // Undo the roll: screen motion back into the upright view's left/right and up/down.
    const c = Math.cos(viewRoll)
    const s = Math.sin(viewRoll)
    const dx = screenDx * c + screenDy * s
    const dy = -screenDx * s + screenDy * c
    // Past the zenith the view is upside down, so horizontal drags reverse.
    viewAz -= dx * Math.sign(Math.cos(viewAlt) || 1)
    viewAlt += dy
    // Keep the altitude in (-π, π] so it can wrap over the zenith and nadir indefinitely.
    viewAlt = Math.atan2(Math.sin(viewAlt), Math.cos(viewAlt))
  }

  function turn (dx: number, dy: number) {
    const s = pixelScale()
    turnRad(dx / s, dy / s)
    recenter = undefined
  }

  function setZoom (value: number) {
    // A focused constellation holds its zoom until it is left.
    if (focused.value !== undefined) {
      return
    }
    zoom = Math.min(ZOOM_RANGE[1], Math.max(ZOOM_RANGE[0], value))
  }

  function onPointerDown (e: PointerEvent) {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.size === 1) {
      moved = 0
      velocity = { x: 0, y: 0 }
    }
  }

  function onPointerMove (e: PointerEvent) {
    const prev = pointers.get(e.pointerId)
    if (!prev) {
      return
    }
    const next = { x: e.clientX, y: e.clientY }
    if (pointers.size === 2) {
      const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)![1]
      const before = Math.hypot(prev.x - other.x, prev.y - other.y)
      const after = Math.hypot(next.x - other.x, next.y - other.y)
      if (before > 0) {
        setZoom(zoom * after / before)
      }
      // Two-finger twist turns the sky about the screen centre.
      const twist = Math.atan2(next.y - other.y, next.x - other.x) - Math.atan2(prev.y - other.y, prev.x - other.x)
      viewRoll += Math.atan2(Math.sin(twist), Math.cos(twist))
      recenter = undefined
      dragging = true
    } else {
      const dx = next.x - prev.x
      const dy = next.y - prev.y
      moved += Math.hypot(dx, dy)
      if (!dragging && moved > 4) {
        dragging = true
        root.value?.setPointerCapture(e.pointerId)
      }
      if (dragging) {
        turn(dx, dy)
        const s = pixelScale()
        velocity = { x: dx / s, y: dy / s }
      }
    }
    pointers.set(e.pointerId, next)
  }

  function onPointerUp (e: PointerEvent) {
    pointers.delete(e.pointerId)
    if (pointers.size > 0) {
      return
    }
    if (dragging) {
      // The click that ends a drag must not follow a link.
      suppressClick = true
      setTimeout(() => (suppressClick = false))
    }
    if (reducedMotion) {
      velocity = { x: 0, y: 0 }
    }
    dragging = false
  }

  function onClickCapture (e: MouseEvent) {
    if (suppressClick) {
      e.stopPropagation()
      e.preventDefault()
    }
  }

  // Opened on click, not pointerup: a touch's click would otherwise land in the new dialog.
  function onCanvasClick (e: MouseEvent) {
    const rect = root.value!.getBoundingClientRect()
    const hit = hitTest(e.clientX - rect.left, e.clientY - rect.top)
    if (hit) {
      approach(hit)
    } else {
      // A tap on the open sky leaves the focused constellation.
      leaveFocus()
    }
  }

  // Safari (macOS trackpad) reports pinch and twist as gesture events, with cumulative scale
  // and rotation (degrees, clockwise). Touch screens are handled by pointer events instead.
  interface SafariGesture extends UIEvent { scale: number, rotation: number }
  let gestureStart: { zoom: number, roll: number } | undefined
  function onGestureStart (e: Event) {
    e.preventDefault()
    gestureStart = { zoom, roll: viewRoll }
  }
  function onGestureChange (e: Event) {
    e.preventDefault()
    if (!gestureStart || pointers.size >= 2) {
      return
    }
    const g = e as SafariGesture
    setZoom(gestureStart.zoom * g.scale)
    viewRoll = gestureStart.roll + g.rotation * RAD
    recenter = undefined
  }
  function onGestureEnd (e: Event) {
    e.preventDefault()
    gestureStart = undefined
  }

  function onWheel (e: WheelEvent) {
    e.preventDefault()
    setZoom(zoom * Math.exp(-e.deltaY * 0.0015))
  }

  const KEY_STEP = 0.08
  function onKeydown (e: KeyboardEvent) {
    const s = pixelScale()
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [KEY_STEP, 0],
      ArrowRight: [-KEY_STEP, 0],
      ArrowUp: [0, KEY_STEP],
      ArrowDown: [0, -KEY_STEP],
    }
    const move = moves[e.key]
    if (move) {
      e.preventDefault()
      turn(move[0] * s, move[1] * s)
    } else if (e.key === '+' || e.key === '=') {
      setZoom(zoom * 1.2)
    } else if (e.key === '-') {
      setZoom(zoom / 1.2)
    }
  }

  function flyTo (to: ViewTarget) {
    velocity = { x: 0, y: 0 }
    recenter = { from: { az: viewAz, alt: viewAlt, zoom, roll: viewRoll }, to, start: performance.now() }
  }

  function goHome () {
    focused.value = undefined
    zoomBeforeFocus = undefined
    flyTo({ ...homeView(), zoom: startZoom() })
  }

  // Zoom to return to when the focus is left (kept across a switch between constellations).
  let zoomBeforeFocus: number | undefined

  /** Leave the focused constellation, back to the zoom from before it. */
  function leaveFocus () {
    if (focused.value === undefined) {
      return
    }
    focused.value = undefined
    if (zoomBeforeFocus !== undefined) {
      const back = { ...(recenter?.to ?? { az: viewAz, alt: viewAlt, roll: viewRoll }), zoom: zoomBeforeFocus }
      flyTo(back)
    }
    zoomBeforeFocus = undefined
  }

  /** Turn to a constellation and zoom until it fills about two thirds of the shorter side. */
  function focusGroup (group: string) {
    const figure = figures.value.find(f => f.id === group)
    if (!figure) {
      return
    }
    if (focused.value === undefined) {
      zoomBeforeFocus = recenter?.to.zoom ?? zoom
    }
    focused.value = group
    const c = figure.centre
    let spread = 0
    for (const s of figure.stars) {
      spread = Math.max(spread, Math.acos(Math.min(1, s.v[0] * c[0] + s.v[1] * c[1] + s.v[2] * c[2])))
    }
    // Radius on screen = 2 * scale * zoom * tan(angle / 2); leave room for the labels.
    const target = (compact.value ? 0.42 : 0.3) * Math.min(width, height) / (2 * baseScale * Math.tan(Math.max(spread, 2 * RAD) / 2))
    flyTo({
      az: azimuthOf(c),
      alt: altitudeOf(c),
      zoom: Math.min(ZOOM_RANGE[1], Math.max(compact.value ? 2.4 : 1, target)),
      roll: viewRoll,
    })
  }

  // ---- Introduction dialog ----

  const dialogOpen = ref(false)
  // Opened targets, newest last: links inside the dialog push, the back button pops.
  const dialogStack = ref<DialogTarget[]>([])
  const dialogTime = ref(0)
  const pages = computed(() => {
    const target = dialogStack.value[dialogStack.value.length - 1]
    return target
      ? dialogPages(target, { scene: props.scene, mode: props.mode, time: dialogTime.value, observer: skyClock.observer })
      : []
  })

  function openDialog (target: DialogTarget, fresh = true) {
    dialogTime.value = simulatedNow()
    dialogStack.value = fresh ? [target] : [...dialogStack.value, target]
    dialogOpen.value = true
  }

  function openLinked (target: DialogTarget) {
    openDialog(target, false)
  }

  function dialogBack () {
    dialogStack.value = dialogStack.value.slice(0, -1)
  }

  function onLabelActivate (label: SkyLabel) {
    approach({ kind: 'label', label })
  }

  /**
   * Zoomed out, a tap first flies to what was tapped (its constellation, or the star itself);
   * once there, the next tap opens its dialog.
   */
  function approach (target: DialogTarget) {
    let group: string | undefined
    let at: Vec3 | undefined
    if (target.kind === 'label') {
      group = target.label.group
    } else if (target.kind === 'constellation') {
      group = target.id
    } else if (target.kind === 'star') {
      group = parseStarName(target.point.name).abbr || undefined
      at = toVec(target.point.ra, target.point.dec)
    } else {
      // The avatar sits on a star (Polaris): approach its constellation.
      group = parseStarName(props.scene.avatar.name).abbr || undefined
      at = avatarVec.value
    }
    if (zoomedIn() || (group !== undefined && focused.value === group)) {
      openDialog(target)
    } else if (group !== undefined && figures.value.some(f => f.id === group)) {
      focusGroup(group)
    } else if (at) {
      flyTo({ az: azimuthOf(at), alt: altitudeOf(at), zoom: Math.min(ZOOM_RANGE[1], detailZoom()), roll: viewRoll })
    } else {
      openDialog(target)
    }
  }

  /** What sits under a tap on the canvas: the nearest star, else a constellation name. */
  function hitTest (x: number, y: number): DialogTarget | undefined {
    const reach = window.matchMedia('(pointer: coarse)').matches ? 22 : 12
    let best: { point: SkyPoint, d: number } | undefined
    const consider = (v: Vec3, point: SkyPoint) => {
      const p = project(v)
      if (!p) {
        return
      }
      // Brighter stars win a near tie.
      const d = Math.hypot(p[0] - x, p[1] - y) - radiusOf(point.mag)
      if (d < reach && (!best || d < best.d)) {
        best = { point, d }
      }
    }
    for (const [i, star] of background.entries()) {
      consider(star.v, backgroundPoints[i]!)
    }
    for (const figure of figures.value) {
      for (const [i, star] of figure.stars.entries()) {
        consider(star.v, figure.points[i]!)
      }
    }
    if (best) {
      return { kind: 'star', point: best.point }
    }
    const box = nameBoxes.find(b => x >= b.x - 6 && x <= b.x + b.w + 6 && y >= b.y - 6 && y <= b.y + b.h + 6)
    return box ? { kind: 'constellation', id: box.id } : undefined
  }

  onMounted(() => {
    const home = homeView()
    viewAz = home.az
    viewAlt = home.alt
    updateCamera()
    resize()
    window.addEventListener('resize', resize)
    root.value?.addEventListener('wheel', onWheel, { passive: false })
    root.value?.addEventListener('gesturestart', onGestureStart)
    root.value?.addEventListener('gesturechange', onGestureChange)
    root.value?.addEventListener('gestureend', onGestureEnd)
    // Re-measure labels once web fonts have loaded.
    document.fonts?.ready.then(() => {
      for (const el of [...labelEls, ...captionEls]) {
        delete el.dataset.w
      }
    })
    raf = requestAnimationFrame(frame)
    updateReadout()
    readoutTimer = window.setInterval(updateReadout, 250)
  })

  onBeforeUnmount(() => {
    cancelAnimationFrame(raf)
    clearInterval(readoutTimer)
    window.removeEventListener('resize', resize)
    root.value?.removeEventListener('wheel', onWheel)
    root.value?.removeEventListener('gesturestart', onGestureStart)
    root.value?.removeEventListener('gesturechange', onGestureChange)
    root.value?.removeEventListener('gestureend', onGestureEnd)
  })

  const dimmed = (group: string) => highlight.value !== undefined && highlight.value !== group
</script>

<template>
  <div
    ref="root"
    aria-label="星圖"
    class="sky-root"
    :class="{ 'sky-light': !theme.global.current.value.dark }"
    role="application"
    tabindex="0"
    @click.capture="onClickCapture"
    @keydown="onKeydown"
    @pointercancel="onPointerUp"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
  >
    <canvas
      ref="canvas"
      class="sky-canvas"
      @click="onCanvasClick"
    />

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

    <button
      ref="avatarEl"
      :aria-label="scene.avatar.data.label"
      class="sky-pos sky-avatar"
      :style="{ width: `${avatarSize}px`, height: `${avatarSize}px` }"
      type="button"
      @click="approach({ kind: 'avatar' })"
    >
      <v-img
        v-if="avatarSrc"
        class="rounded-circle sky-enter"
        cover
        eager
        :height="avatarSize"
        :src="avatarSrc"
        :style="{ '--order': -1 }"
        :width="avatarSize"
      />
    </button>

    <div
      v-for="(label, i) in scene.labels"
      :key="label.id"
      :ref="el => { if (el) labelEls[i] = el as HTMLElement }"
      class="sky-pos"
      @mouseenter="hovered = label.group"
      @mouseleave="hovered = undefined"
    >
      <div
        class="sky-enter sky-fade"
        :class="{ 'sky-dim': dimmed(label.group) }"
        :style="{ '--order': label.order }"
      >
        <StarLabel
          :label="label as SkyLabel"
          @activate="onLabelActivate(label as SkyLabel)"
        />
      </div>
    </div>

    <div
      v-for="(figure, i) in captions"
      :key="figure.id"
      :ref="el => { if (el) captionEls[i] = el as HTMLElement }"
      class="sky-pos sky-caption sky-fade"
      :class="{ 'sky-dim': dimmed(figure.id), 'caption-lit': hovered === figure.id }"
      role="button"
      tabindex="0"
      @click="approach({ kind: 'constellation', id: figure.id })"
      @keydown.enter="approach({ kind: 'constellation', id: figure.id })"
      @mouseenter="hovered = figure.id"
      @mouseleave="hovered = undefined"
    >
      <div
        class="sky-enter"
        :style="{ '--order': figure.order }"
      >
        {{ figure.name }}
      </div>
    </div>

    <button
      v-for="(topic, i) in topics"
      :key="topic.id"
      :ref="el => { if (el) pointerEls[i] = el as HTMLElement }"
      :aria-label="topic.data.label"
      class="sky-pointer"
      :title="topic.data.label"
      type="button"
      @click="lookAtTopic(topic as SkyLabel)"
      @pointerdown.stop
    >
      <span class="sky-pointer-arrow" />
      <v-icon
        color="primary"
        :icon="topic.data.icon"
        size="16"
      />
    </button>

    <div class="sky-readout">
      {{ readout }}
    </div>

    <v-btn
      aria-label="回到頭像"
      class="sky-home"
      icon="mdi-crosshairs-gps"
      size="small"
      variant="tonal"
      @click="goHome"
      @pointerdown.stop
    />

    <SkyDialog
      v-model="dialogOpen"
      :can-go-back="dialogStack.length > 1"
      :pages="pages"
      @back="dialogBack"
      @open="openLinked"
    />
  </div>
</template>

<style scoped>
.sky-root {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: radial-gradient(ellipse at 50% 40%, #121a3a 0%, #070b1c 55%, #020309 100%);
  touch-action: none;
  user-select: none;
  outline: none;
}

.sky-root:active {
  cursor: grabbing;
}

.sky-light {
  background: radial-gradient(ellipse at 50% 40%, #eef5fc 0%, #d4e4f3 55%, #b9d0e8 100%);
}

.sky-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.sky-pos {
  position: absolute;
  top: 0;
  left: 0;
  visibility: hidden;
  will-change: transform;
}

.sky-avatar {
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  border-radius: 50%;
  animation: halo 6s ease-in-out infinite;
}

.sky-light .sky-avatar {
  animation-name: halo-light;
}

@keyframes halo-light {
  0%, 100% { box-shadow: 0 0 18px 4px rgba(255, 255, 255, 0.6); }
  50% { box-shadow: 0 0 34px 10px rgba(255, 255, 255, 0.95); }
}

@keyframes halo {
  0%, 100% { box-shadow: 0 0 18px 2px rgba(var(--v-theme-on-background), 0.15); }
  50% { box-shadow: 0 0 34px 8px rgba(var(--v-theme-on-background), 0.32); }
}

.sky-caption {
  color: rgb(var(--v-theme-on-background));
  opacity: 0.6;
  font-size: 14px;
  letter-spacing: 0.15em;
  white-space: nowrap;
  cursor: pointer;
  transition: opacity 0.3s ease, letter-spacing 0.4s ease;
}

.caption-lit {
  opacity: 1;
  letter-spacing: 0.25em;
}

.sky-below {
  opacity: 0.85;
}

.sky-readout {
  position: absolute;
  left: 16px;
  bottom: 20px;
  color: rgb(var(--v-theme-on-background));
  opacity: 0.7;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.05em;
  pointer-events: none;
}

.sky-pointer {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 50%;
  background: rgba(var(--v-theme-surface), 0.7);
  backdrop-filter: blur(4px);
  color: rgb(var(--v-theme-on-surface));
  visibility: hidden;
  cursor: pointer;
  will-change: transform;
}

.sky-pointer:hover,
.sky-pointer:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px rgba(190, 246, 59, 0.7);
}

/* A small triangle just outside the circle, turned toward the topic. */
.sky-pointer-arrow {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.sky-pointer-arrow::after {
  content: '';
  position: absolute;
  top: 50%;
  right: -9px;
  margin-top: -6px;
  border-top: 6px solid transparent;
  border-bottom: 6px solid transparent;
  border-left: 8px solid rgba(var(--v-theme-on-surface), 0.85);
}

.sky-home {
  position: absolute;
  right: 16px;
  bottom: 16px;
}

/* Entrance: each constellation after the previous one (--order). Fill backwards only, so
   hover dimming (opacity) still applies afterwards. */
.sky-enter {
  animation: sky-enter 0.9s ease-out calc(0.25s + var(--order, 0) * 0.22s) backwards;
}

@keyframes sky-enter {
  from {
    opacity: 0;
    transform: scale(0.6);
    filter: blur(4px);
  }
}

.sky-fade {
  transition: opacity 0.3s ease;
}

.sky-dim {
  opacity: 0.25;
}

/* Shooting stars. */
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

  8%, 100% {
    opacity: 0;
    translate: -320px 230px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .sky-enter,
  .sky-avatar {
    animation: none;
  }

  .meteor {
    display: none;
  }
}
</style>
