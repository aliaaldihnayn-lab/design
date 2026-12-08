/** Whether a caller may ask now, and how long to wait when not. */
export interface HelpRateDecision {
  allowed: boolean
  retryAfterSeconds: number
}

export interface HelpRateLimiter {
  take(address: string): HelpRateDecision
}

export interface HelpRateLimits {
  perMinute?: number
  perDay?: number
  globalPerDay?: number
  now?: () => number
}

const MINUTE_MS = 60_000
const DAY_MS = 86_400_000
/** Past this many addresses, ones whose day is over are forgotten. */
const PRUNE_AT = 5000

interface Window {
  start: number
  count: number
}

function fresh(window: Window | undefined, now: number, length: number): Window {
  return window && now - window.start < length ? window : { start: now, count: 0 }
}

/**
 * Limits kept in the memory of one function instance: per address a minute and a day, and a
 * daily total for everyone. Vercel reuses instances, so this holds back bursts and loops; a
 * shared store such as Upstash Redis would make the limits exact across instances.
 */
export function createHelpRateLimiter({
  perMinute = 6,
  perDay = 60,
  globalPerDay = 2000,
  now = Date.now
}: HelpRateLimits = {}): HelpRateLimiter {
  const minutes = new Map<string, Window>()
  const days = new Map<string, Window>()
  let total: Window = { start: now(), count: 0 }

  return {
    take(address) {
      const time = now()
      if (days.size > PRUNE_AT) {
        for (const [key, window] of days) if (time - window.start >= DAY_MS) days.delete(key)
        for (const [key, window] of minutes)
          if (time - window.start >= MINUTE_MS) minutes.delete(key)
      }
      total = fresh(total, time, DAY_MS)
      const minute = fresh(minutes.get(address), time, MINUTE_MS)
      const day = fresh(days.get(address), time, DAY_MS)
      const wait = (window: Window, length: number) =>
        Math.max(1, Math.ceil((window.start + length - time) / 1000))
      if (total.count >= globalPerDay)
        return { allowed: false, retryAfterSeconds: wait(total, DAY_MS) }
      if (day.count >= perDay) return { allowed: false, retryAfterSeconds: wait(day, DAY_MS) }
      if (minute.count >= perMinute)
        return { allowed: false, retryAfterSeconds: wait(minute, MINUTE_MS) }
      minute.count += 1
      day.count += 1
      total.count += 1
      minutes.set(address, minute)
      days.set(address, day)
      return { allowed: true, retryAfterSeconds: 0 }
    }
  }
}
