'use client'

import { useEffect, useRef } from 'react'

const PATH = 'M8 44C70 44 92 14 150 14S250 66 300 66 400 14 450 14s86 30 142 30'

/**
 * Zeigt, WO man gerade ist: im Browser, am Computer oder in der App. Der
 * orange Punkt aus dem Logo fährt auf der Bahn von Bereich zu Bereich.
 */
export function ZoneTrack({ zones, current, progress }: { zones: string[]; current: number; progress: number }) {
  const done = useRef<SVGPathElement>(null)
  const dot = useRef<SVGCircleElement>(null)
  const at = useRef(0)

  useEffect(() => {
    const path = done.current
    const circle = dot.current
    if (!path || !circle) return
    const len = path.getTotalLength()
    const place = (p: number) => {
      at.current = p
      const pt = path.getPointAtLength(len * p)
      circle.setAttribute('cx', String(pt.x))
      circle.setAttribute('cy', String(pt.y))
      path.style.strokeDasharray = `${len * p} ${len}`
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      place(progress)
      return
    }
    const from = at.current
    const t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - t0) / 900))
      const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2
      place(from + (progress - from) * e)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [progress])

  return (
    <div>
      <svg viewBox="0 0 600 80" className="block w-full overflow-visible" aria-hidden="true">
        <path d={PATH} fill="none" stroke="var(--line)" strokeWidth="3" strokeLinecap="round" />
        <path ref={done} d={PATH} fill="none" stroke="var(--hero-line, #4f57f5)" strokeWidth="5" strokeDasharray="0 9999" />
        <circle ref={dot} cx="8" cy="44" r="14" fill="var(--output)" />
      </svg>
      <ol className="m-0 mt-2 p-0 list-none grid grid-cols-3">
        {zones.map((z, i) => (
          <li
            key={z}
            aria-current={i === current ? 'step' : undefined}
            className={`text-center text-[14px] leading-5 transition-colors duration-300 ${
              i === current ? 'text-ink font-semibold' : 'text-ink-faint'
            }`}
          >
            {z}
          </li>
        ))}
      </ol>
    </div>
  )
}
