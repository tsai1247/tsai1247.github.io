/**
 * Simulated observing time and place for the star chart. Real time by default; the hidden
 * observatory panel (open the site with `?observatory`) can shift it, speed it up or move
 * the observer.
 */

export interface Observer {
  name: string
  /** Degrees, north positive. */
  lat: number
  /** Degrees, east positive. */
  lon: number
}

export const TAIPEI: Observer = { name: '台北', lat: 25.033, lon: 121.565 }

export const skyClock = reactive({
  /** Simulated time (ms since epoch) at the moment `anchor` (performance.now()) was taken. */
  base: Date.now(),
  anchor: performance.now(),
  /** Simulated seconds per real second. */
  speed: 1,
  observer: { ...TAIPEI } as Observer,
})

/** Current simulated time in ms since epoch. */
export function simulatedNow (perfNow = performance.now()) {
  return skyClock.base + (perfNow - skyClock.anchor) * skyClock.speed
}

/** Jump to `time` (ms since epoch), keeping the current speed. */
export function setSimulatedTime (time: number) {
  skyClock.base = time
  skyClock.anchor = performance.now()
}

export function setSpeed (speed: number) {
  setSimulatedTime(simulatedNow())
  skyClock.speed = speed
}

export function resetClock () {
  skyClock.speed = 1
  setSimulatedTime(Date.now())
}

export const observatoryEnabled = () => new URLSearchParams(window.location.search).has('observatory')
