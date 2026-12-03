// Decorative SVG art for the event pages: pure vector, no image files, no external requests.
// Everything is aria-hidden: it is ornament only.
import { useId } from 'react'

const FLOWER = ['#f59e0b', '#ea580c', '#fbbf24', '#f97316']

// A swag of marigolds and mango leaves, hung across the top of a page. `flip` mirrors it.
export function Garland({ className = '', swags = 2 }) {
  const W = 300 * swags
  const items = []
  const per = 15 // flowers per swag
  for (let s = 0; s < swags; s++) {
    for (let i = 0; i <= per; i++) {
      const t = i / per
      const x = s * 300 + t * 300
      const y = 8 + 34 * Math.sin(Math.PI * t)
      const k = s * (per + 1) + i
      items.push({ x, y, k })
    }
  }
  return (
    <svg viewBox={`0 0 ${W} 62`} className={className} preserveAspectRatio="xMidYMin slice" aria-hidden focusable="false">
      <path d={Array.from({ length: swags }, (_, s) => `M${s * 300} 8 Q${s * 300 + 150} 76 ${s * 300 + 300} 8`).join(' ')} fill="none" stroke="#7c4a12" strokeWidth="1.4" />
      {items.map(({ x, y, k }) => (
        <g key={k} transform={`translate(${x} ${y})`}>
          {k % 3 === 1 && <ellipse cx="0" cy="9" rx="3.4" ry="9" fill="#2f8f3a" transform={`rotate(${k % 2 ? 18 : -18} 0 0)`} />}
          <circle r="7.2" fill={FLOWER[k % FLOWER.length]} />
          <circle r="4.6" fill="none" stroke="#fff7d6" strokeOpacity=".55" strokeWidth="1" />
          <circle r="2" fill="#b45309" />
        </g>
      ))}
    </svg>
  )
}

// Auspicious kalash: pot with a swastika, mango leaves and a coconut.
export function Kalash({ className = '' }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 140 190" className={className} aria-hidden focusable="false">
      <defs>
        <linearGradient id={`${id}p`} x1="0" x2="1">
          <stop offset="0" stopColor="#0f766e" /><stop offset=".45" stopColor="#14b8a6" /><stop offset="1" stopColor="#115e59" />
        </linearGradient>
        <linearGradient id={`${id}g`} x1="0" x2="1">
          <stop offset="0" stopColor="#b8801c" /><stop offset=".5" stopColor="#f2d27a" /><stop offset="1" stopColor="#b8801c" />
        </linearGradient>
        <radialGradient id={`${id}c`} cx=".35" cy=".3"><stop offset="0" stopColor="#a16207" /><stop offset="1" stopColor="#5a2d0c" /></radialGradient>
      </defs>
      {[-52, -26, 0, 26, 52].map((a, i) => (
        <path key={a} d="M70 74 C58 50 58 22 70 6 C82 22 82 50 70 74Z" fill={i % 2 ? '#2f9e44' : '#237a33'} stroke="#14532d" strokeWidth="1" transform={`rotate(${a} 70 74)`} />
      ))}
      <ellipse cx="70" cy="40" rx="19" ry="22" fill={`url(#${id}c)`} stroke="#3b1d08" strokeWidth="1" />
      <path d="M58 30c6 4 18 4 24 0M56 40c8 5 20 5 28 0M58 50c6 4 18 4 24 0" fill="none" stroke="#3b1d08" strokeOpacity=".45" />
      <path d="M52 66h36l-3 12H55z" fill="#dc2626" stroke="#7f1d1d" />
      <rect x="44" y="76" width="52" height="11" rx="5" fill={`url(#${id}g)`} stroke="#7a4f0b" />
      <path d="M50 87c-22 6-38 30-38 58 0 22 16 38 58 38s58-16 58-38c0-28-16-52-38-58z" fill={`url(#${id}p)`} stroke="#0b4f4a" strokeWidth="1.2" />
      <path d="M17 120c28 10 78 10 106 0M15 134c30 12 80 12 110 0" fill="none" stroke={`url(#${id}g)`} strokeWidth="5" />
      <path d="M12 150c30 14 86 14 116 0" fill="none" stroke="#f2d27a" strokeWidth="2" strokeDasharray="1 6" strokeLinecap="round" />
      <circle cx="70" cy="132" r="19" fill="#fff4d6" stroke="#b8801c" strokeWidth="2" />
      <path d="M70 120v24M58 132h24M70 120h7M82 132v7M70 144h-7M58 132v-7" fill="none" stroke="#c81e1e" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  )
}

export function Diya({ className = '' }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 80 70" className={className} aria-hidden focusable="false">
      <defs>
        <radialGradient id={`${id}f`} cx=".5" cy=".75"><stop offset="0" stopColor="#fff7c2" /><stop offset=".5" stopColor="#fbbf24" /><stop offset="1" stopColor="#ea580c" /></radialGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e7a33b" /><stop offset="1" stopColor="#8a4b0f" /></linearGradient>
      </defs>
      <ellipse cx="40" cy="28" rx="16" ry="30" fill="#fbbf24" opacity=".18" />
      <path className="ev-flicker" d="M40 6c8 10 12 17 12 24a12 12 0 0 1-24 0c0-7 4-14 12-24z" fill={`url(#${id}f)`} />
      <path d="M6 40h68c-2 16-14 26-34 26S8 56 6 40z" fill={`url(#${id}b)`} stroke="#6b3a0a" strokeWidth="1.2" />
      <path d="M6 40c12 5 56 5 68 0" fill="none" stroke="#fde68a" strokeWidth="2" />
    </svg>
  )
}

export function Lantern({ className = '' }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 70 150" className={className} aria-hidden focusable="false">
      <defs>
        <linearGradient id={`${id}l`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff3b0" /><stop offset="1" stopColor="#f59e0b" /></linearGradient>
      </defs>
      <path d="M35 0v26" stroke="#d4a017" strokeWidth="2.4" />
      <path d="M20 34c0-10 6-12 15-12s15 2 15 12z" fill="#c99a2e" stroke="#7a4f0b" />
      <path d="M16 34h38l6 68H10z" fill={`url(#${id}l)`} stroke="#b8801c" strokeWidth="2" opacity=".95" />
      <path d="M35 34v68M24 34l-4 68M46 34l4 68" stroke="#b8801c" strokeWidth="1.6" />
      <ellipse cx="35" cy="78" rx="7" ry="13" fill="#fff" opacity=".7" />
      <path d="M10 102h50l-5 12H15z" fill="#c99a2e" stroke="#7a4f0b" />
      <path d="M35 114v14M29 128h12l-6 16z" fill="#c99a2e" stroke="#7a4f0b" />
    </svg>
  )
}

// Havan kund: three stepped tiers, logs and a live flame.
export function YajnaKund({ className = '' }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 200 190" className={className} aria-hidden focusable="false">
      <defs>
        <radialGradient id={`${id}f`} cx=".5" cy=".8" r=".7"><stop offset="0" stopColor="#fffbe0" /><stop offset=".35" stopColor="#fde047" /><stop offset=".7" stopColor="#f97316" /><stop offset="1" stopColor="#b91c1c" /></radialGradient>
        <linearGradient id={`${id}s`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#f4e6c8" /><stop offset="1" stopColor="#c9a76a" /></linearGradient>
      </defs>
      <ellipse cx="100" cy="92" rx="70" ry="80" fill="#fb923c" opacity=".16" />
      <path className="ev-flicker" d="M100 6c24 30 42 52 42 82 0 28-18 44-42 44S58 116 58 88c0-14 6-26 14-36 2 12 8 18 14 18-6-26 0-46 14-64z" fill={`url(#${id}f)`} />
      <path className="ev-flicker ev-flicker-2" d="M100 56c12 16 22 28 22 44 0 16-10 26-22 26s-22-10-22-26c0-10 4-18 10-26 2 8 5 11 9 11-3-14-1-22 3-29z" fill="#fff6bd" opacity=".9" />
      <g stroke="#4a2410" strokeWidth="1.6">
        <path d="M46 126l94 20" stroke="#6b3a1a" strokeWidth="9" strokeLinecap="round" />
        <path d="M154 126l-94 20" stroke="#8a4b22" strokeWidth="9" strokeLinecap="round" />
      </g>
      <path d="M44 140h112l12 18H32z" fill={`url(#${id}s)`} stroke="#8a6a2a" strokeWidth="1.4" />
      <path d="M32 158h136l12 18H20z" fill={`url(#${id}s)`} stroke="#8a6a2a" strokeWidth="1.4" />
      <path d="M20 176h160v8H20z" fill="#b8801c" stroke="#7a4f0b" strokeWidth="1.2" />
      <path d="M52 149h96M40 167h120" stroke="#c81e1e" strokeWidth="2" strokeDasharray="3 5" opacity=".7" />
    </svg>
  )
}

/* ---------- small timeline icons (64 x 64), gold on transparent ---------- */
const IcoBase = ({ children, className = '' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">{children}</svg>
)
export const IcoClock = (p) => (<IcoBase {...p}><circle cx="32" cy="32" r="22" /><path d="M32 18v15l10 6" /><path d="M32 6v4M32 54v4M6 32h4M54 32h4" /></IcoBase>)
export const IcoScroll = (p) => (<IcoBase {...p}><path d="M14 12h32a4 4 0 0 1 4 4v34a4 4 0 0 0 4 4H20a6 6 0 0 1-6-6z" /><path d="M14 12a6 6 0 0 0-6 6v4h6" /><path d="M24 24h18M24 32h18M24 40h12" /></IcoBase>)
export const IcoMandap = (p) => (<IcoBase {...p}><path d="M8 20l24-12 24 12z" /><path d="M14 20v34M50 20v34M10 54h44" /><path d="M14 20c4 8 8 8 10 0M24 20c4 8 8 8 10 0M34 20c4 8 8 8 10 0" /><path d="M26 54V38a6 6 0 0 1 12 0v16" /></IcoBase>)
export const IcoArani = (p) => (<IcoBase {...p}><path d="M10 48L46 24" strokeWidth="5" /><path d="M10 24l36 24" strokeWidth="5" /><path d="M46 14c4 4 6 7 6 10a6 6 0 0 1-12 0c0-3 3-6 6-10z" fill="currentColor" fillOpacity=".25" /></IcoBase>)
export const IcoHavan = (p) => (<IcoBase {...p}><path d="M32 6c8 9 14 15 14 24a14 14 0 0 1-28 0c0-9 6-15 14-24z" fill="currentColor" fillOpacity=".22" /><path d="M32 26c4 4 6 7 6 10a6 6 0 0 1-12 0c0-3 2-6 6-10z" /><path d="M10 52h44M16 46l-4 6M48 46l4 6" /></IcoBase>)

/* ---------- ornaments ---------- */
// Thin divider with a centred lotus / diamond.
export function Flourish({ className = '', color = 'currentColor' }) {
  return (
    <svg viewBox="0 0 320 24" className={className} fill="none" stroke={color} strokeWidth="1.4" strokeLinecap="round" aria-hidden focusable="false">
      <path d="M4 12h118M198 12h118" />
      <path d="M122 12c8 0 12-6 20-6M198 12c-8 0-12-6-20-6M122 12c8 0 12 6 20 6M198 12c-8 0-12 6-20 6" />
      <path d="M160 3l9 9-9 9-9-9z" fill={color} fillOpacity=".25" />
      <circle cx="160" cy="12" r="2" fill={color} />
      <circle cx="132" cy="12" r="1.6" fill={color} /><circle cx="188" cy="12" r="1.6" fill={color} />
    </svg>
  )
}

// Corner bracket for ornate boxes. Rotate with CSS (rotate-90 etc.).
export function Corner({ className = '', color = 'currentColor' }) {
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" aria-hidden focusable="false">
      <path d="M3 45V12C3 7 7 3 12 3h33" />
      <path d="M10 45V18c0-5 3-8 8-8h27" strokeOpacity=".55" />
      <path d="M3 3l12 12" strokeOpacity=".6" />
      <circle cx="15" cy="15" r="3" fill={color} fillOpacity=".35" />
    </svg>
  )
}

// Concentric petals: used (very faintly) as a background texture, so one instance is enough.
export function MandalaTile({ className = '', stroke = '#e5b94a' }) {
  const ring = (n, r, len, w) => Array.from({ length: n }, (_, i) => <ellipse key={`${r}${i}`} cx="100" cy={100 - r} rx={w} ry={len} transform={`rotate(${(360 / n) * i} 100 100)`} />)
  return (
    <svg viewBox="0 0 200 200" className={className} fill="none" stroke={stroke} strokeWidth=".8" aria-hidden focusable="false">
      <circle cx="100" cy="100" r="96" strokeDasharray="2 4" /><circle cx="100" cy="100" r="90" />
      {ring(16, 72, 18, 7)}{ring(12, 50, 15, 8)}{ring(8, 28, 12, 7)}
      <circle cx="100" cy="100" r="9" fill={stroke} fillOpacity=".3" />
    </svg>
  )
}
