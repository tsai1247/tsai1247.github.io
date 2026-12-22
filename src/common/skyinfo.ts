import type { Observer } from '@/common/clock'
import type { SkyFigure, SkyLabel, SkyMode, SkyPoint, SkyScene } from '@/common/sky'
import type { Mat3, Vec3 } from '@/common/sphere'
import { PENDING_TEXT } from '@/common/graph'
import { constellationNotes } from '@/common/constellation-notes'
import { constellations } from '@/common/constellations'
import { equatorialToHorizon, normalize, riseSet, toCamera, toRaDec, toVec } from '@/common/sphere'

/**
 * Content of the star chart dialog: what was clicked (a profile node, a star or a
 * constellation) turned into one or more tabbed pages of facts.
 */

export type DialogTarget =
  | { kind: 'label', label: SkyLabel }
  | { kind: 'avatar' }
  | { kind: 'star', point: SkyPoint }
  | { kind: 'constellation', id: string }

export interface Fact { label: string, value: string }
export interface DialogLink { text: string, target: DialogTarget }

export interface DialogPage {
  tab: '個人' | '星座' | '星星'
  title: string
  subtitle?: string
  text?: string
  status?: string
  facts?: Fact[]
  /** Related nodes to open next (children, member stars, the parent constellation). */
  links?: DialogLink[]
  url?: string
}

export interface SkyContext {
  scene: SkyScene
  mode: SkyMode
  time: number
  observer: Observer
}

const COMPASS = ['北', '東北', '東', '東南', '南', '西南', '西', '西北']
const zhOfAbbr = new Map(constellations.map(c => [c.id, c.zh]))

export function parseStarName (name = '') {
  const [zh = '', en = '', desig = '', abbr = ''] = name.split('|')
  return { zh, en, desig, abbr }
}

function starTitle (point: SkyPoint) {
  const { zh, en, desig, abbr } = parseStarName(point.name)
  const designation = desig ? `${desig} ${abbr}` : ''
  if (zh) {
    return { title: zh, subtitle: [en, designation].filter(Boolean).join(' · ') }
  }
  if (en) {
    return { title: en, subtitle: designation }
  }
  return { title: designation || `${point.mag.toFixed(1)} 等星`, subtitle: '' }
}

/** Colour name and approximate surface temperature (Ballesteros 2012) from B-V. */
function colourOf (bv: number) {
  const kelvin = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62))
  const name = bv < 0 ? '藍白色' : (bv < 0.3 ? '白色' : (bv < 0.6 ? '黃白色' : (bv < 0.8 ? '黃色' : (bv < 1.4 ? '橙色' : '紅色'))))
  return `${name} · 約 ${Math.round(kelvin / 100) * 100} K`
}

function formatRa (ra: number) {
  const totalMinutes = Math.round(ra / 15 * 60)
  return `${Math.floor(totalMinutes / 60) % 24}h ${String(totalMinutes % 60).padStart(2, '0')}m`
}

function formatDec (dec: number) {
  const sign = dec < 0 ? '−' : '+'
  const total = Math.round(Math.abs(dec) * 60)
  return `${sign}${Math.floor(total / 60)}° ${String(total % 60).padStart(2, '0')}′`
}

const timeFormat = new Intl.DateTimeFormat('zh-TW', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })

/** Where it is now, and its next rising and setting, for the observer. */
function skyFacts (ra: number, dec: number, ctx: SkyContext): Fact[] {
  const toHorizon: Mat3 = equatorialToHorizon(ctx.time, ctx.observer.lat, ctx.observer.lon)
  const h = toCamera(toHorizon, toVec(ra, dec))
  const alt = Math.asin(Math.max(-1, Math.min(1, h[2]))) * 180 / Math.PI
  const az = (Math.atan2(h[1], h[0]) * 180 / Math.PI + 360) % 360
  const direction = COMPASS[Math.round(az / 45) % 8]!
  const facts: Fact[] = [{
    label: '現在',
    value: alt >= 0 ? `${direction}方 · 高度 ${Math.round(alt)}°` : `地平線下 · ${direction}方 ${Math.round(alt)}°`,
  }]
  const rs = riseSet(ra, dec, ctx.observer.lat, ctx.observer.lon, ctx.time)
  if (rs.kind === 'normal') {
    facts.push({ label: '升起', value: timeFormat.format(rs.rise) }, { label: '落下', value: timeFormat.format(rs.set) })
  } else {
    facts.push({ label: '升落', value: rs.kind === 'circumpolar' ? '永不落下' : '不會升起' })
  }
  return facts
}

function starPage (point: SkyPoint, ctx: SkyContext): DialogPage {
  const { abbr } = parseStarName(point.name)
  const { title, subtitle } = starTitle(point)
  const constellation = zhOfAbbr.get(abbr)
  return {
    tab: '星星',
    title,
    subtitle,
    facts: [
      { label: '視星等', value: point.mag.toFixed(2) },
      { label: '顏色', value: colourOf(point.bv) },
      { label: '赤經 · 赤緯', value: `${formatRa(point.ra)} · ${formatDec(point.dec)}` },
      ...skyFacts(point.ra, point.dec, ctx),
    ],
    links: constellation ? [{ text: constellation, target: { kind: 'constellation', id: abbr } }] : undefined,
  }
}

/** Month whose evenings (about 9 pm) find the constellation due south / highest. */
function bestMonth (ra: number) {
  // Local sidereal time at 9 pm is 9h on 21 March (month 3.7) and gains 2h a month.
  return Math.floor((((ra / 15 - 9) / 2 + 2.7) % 12 + 12) % 12) + 1
}

function constellationPage (figure: SkyFigure, ctx: SkyContext): DialogPage {
  const centre: Vec3 = normalize(figure.points.reduce<Vec3>((sum, p) => {
    const v = toVec(p.ra, p.dec)
    return [sum[0] + v[0], sum[1] + v[1], sum[2] + v[2]]
  }, [0, 0, 0]))
  const { ra, dec } = toRaDec(centre)
  const named = figure.points
    .filter(p => parseStarName(p.name).en || parseStarName(p.name).desig)
    .sort((a, b) => a.mag - b.mag)
  const brightest = named[0]
  return {
    tab: '星座',
    title: figure.zh,
    subtitle: `${figure.latin} · ${figure.id}`,
    text: constellationNotes[figure.id],
    facts: [
      ...(brightest ? [{ label: '最亮星', value: `${starTitle(brightest).title} · ${brightest.mag.toFixed(2)} 等` }] : []),
      { label: '連線星數', value: `${figure.points.length} 顆` },
      { label: '最佳觀賞', value: `${bestMonth(ra)} 月晚上` },
      ...skyFacts(ra, dec, ctx),
    ],
    links: named.slice(0, 4).map(p => ({ text: starTitle(p).title, target: { kind: 'star', point: p } })),
  }
}

/** Direct children of a profile node (labels one level below it). */
function childrenOf (id: string, scene: SkyScene) {
  const pattern = new RegExp(`^${id}-\\d+$`)
  return scene.labels.filter(l => pattern.test(l.id))
}

function personalPage (label: SkyLabel, scene: SkyScene): DialogPage {
  const d = label.data
  const children = childrenOf(label.id, scene)
  let status: string | undefined
  if (d.pending) {
    status = PENDING_TEXT
  } else if (label.kind === 'topic') {
    status = d.tooltip
  }
  // Topic text is the progress, shown as status; other tooltips are the detail or the link.
  const text = label.kind === 'topic' ? undefined : d.detail
  return {
    tab: '個人',
    title: d.label === PENDING_TEXT ? PENDING_TEXT : d.label,
    subtitle: d.sub,
    text,
    status: d.label === PENDING_TEXT ? undefined : status,
    links: children.map(child => ({ text: child.data.label, target: { kind: 'label', label: child } })),
    url: d.link,
  }
}

function figureOf (id: string, scene: SkyScene) {
  return scene.figures.find(f => f.id === id)
}

export function dialogPages (target: DialogTarget, ctx: SkyContext): DialogPage[] {
  const { scene } = ctx
  const personal = ctx.mode !== 'sky'
  switch (target.kind) {
    case 'label': {
      const { label } = target
      const figure = figureOf(label.group, scene)!
      const second = label.kind === 'topic' ? constellationPage(figure, ctx) : starPage(label, ctx)
      return [personalPage(label, scene), second]
    }
    case 'avatar': {
      const { data } = scene.avatar
      const topics = scene.labels.filter(l => l.kind === 'topic')
      return [
        {
          tab: '個人',
          title: data.label,
          subtitle: data.sub,
          text: data.detail,
          links: topics.map(t => ({ text: t.data.label, target: { kind: 'label', label: t } })),
        },
        starPage(scene.avatar, ctx),
      ]
    }
    case 'star': {
      const { abbr } = parseStarName(target.point.name)
      const figure = figureOf(abbr, scene)
      return figure ? [starPage(target.point, ctx), constellationPage(figure, ctx)] : [starPage(target.point, ctx)]
    }
    case 'constellation': {
      const figure = figureOf(target.id, scene)
      if (!figure) {
        return []
      }
      const topic = scene.labels.find(l => l.kind === 'topic' && l.group === figure.id)
      return personal && topic
        ? [personalPage(topic, scene), constellationPage(figure, ctx)]
        : [constellationPage(figure, ctx)]
    }
  }
}
