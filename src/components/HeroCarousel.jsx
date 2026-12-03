import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { useLang } from '../lib/lang.jsx'

// Exactly two slides. Each keeps its own intrinsic aspect ratio, so nothing is stretched or cropped.
const SLIDES = [
  {
    src: '/banner.jpg', w: 1600, h: 801,
    alt: ['2151 Kundiya Mrityunjay Maa Pitambara Mahayagya, Agra', 'आगरा में 2151 कुंडीय मृत्युंजय माँ पीतांबरा महायज्ञ'],
  },
  {
    src: '/posters/mahayagya-programme.jpeg', w: 896, h: 1200,
    alt: [
      'Invitation and full programme, 12 to 22 December 2026: 2151 Kundiya Mrityunjay Maa Pitambara Mahayagya at Prem JCB Tiraha, Shastripuram, Agra. Mangal Kalash Yatra on 13 December, daily schedule, organiser Maa Pitambara Yagya Mahotsav Samiti, and a QR code to scan for registration',
      'आमंत्रण एवं सम्पूर्ण कार्यक्रम विवरण, 12 से 22 दिसम्बर 2026: प्रेम जेसीबी तिराहा, शास्त्रीपुरम, आगरा में 2151 कुंडीय मृत्युंजय माँ पीताम्बरा महायज्ञ। 13 दिसम्बर को मंगल कलश यात्रा, दैनिक कार्यक्रम, आयोजक माँ पीताम्बरा यज्ञ महोत्सव समिति, और पंजीकरण हेतु स्कैन करने के लिए QR कोड',
    ],
  },
]
const COUNT = SLIDES.length
const DELAY = 4500 // ms each slide stays on screen
const SLIDE_MS = 600 // slide transition
const SWIPE_MIN = 45 // px
const POSTER_MAX = 'max(80svh, 440px)' // poster fits the screen height on desktop; on short landscape phones it stays readable and the page scrolls

// Frame height per slide, as a function of the frame's own width (cqw = 1% of the carousel width).
// The banner is full width; the poster is full width on phones and shrinks to fit the viewport height
// on desktop, where it is centred (object-contain) on the maroon backdrop.
const heightOf = ({ w, h }) => `min(${((h / w) * 100).toFixed(3)}cqw, ${POSTER_MAX})`
const FRAME_H = [`${((SLIDES[0].h / SLIDES[0].w) * 100).toFixed(3)}cqw`, heightOf(SLIDES[1])]

function HeroCarousel() {
  const { t } = useLang()
  const [index, setIndex] = useState(0)
  const [reduced, setReduced] = useState(false)
  const [dragging, setDragging] = useState(false)

  const track = useRef(null)
  const timer = useRef(0)
  const holds = useRef({ hover: false, focus: false, drag: false, hidden: false })
  const reducedRef = useRef(false)
  const indexRef = useRef(0)
  const drag = useRef(null)
  const easeRef = useRef('')
  indexRef.current = index

  // The single autoplay timer. Always cleared before being re-armed, so two can never run at once.
  const arm = useCallback(() => {
    clearTimeout(timer.current)
    const h = holds.current
    if (reducedRef.current || h.hover || h.focus || h.drag || h.hidden) return
    timer.current = setTimeout(() => setIndex((i) => (i + 1) % COUNT), DELAY)
  }, [])
  const hold = useCallback((key, on) => { holds.current[key] = on; arm() }, [arm])

  // Re-arm after every slide change (autoplay or manual), so a manual move always gets a full pause.
  useEffect(() => { arm() }, [index, reduced, arm])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => { reducedRef.current = mq.matches; setReduced(mq.matches) }
    const onVis = () => hold('hidden', document.hidden)
    sync(); onVis()
    mq.addEventListener('change', sync)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearTimeout(timer.current)
      mq.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [hold])

  const go = useCallback((i) => setIndex(((i % COUNT) + COUNT) % COUNT), [])
  const prev = useCallback(() => go(indexRef.current - 1), [go])
  const next = useCallback(() => go(indexRef.current + 1), [go])

  // ----- touch / pen / mouse swipe: the track follows the finger, then snaps -----
  const setTrack = (dx, animate) => {
    const el = track.current
    if (!el) return
    el.style.transition = animate ? easeRef.current : 'none'
    el.style.transform = `translate3d(calc(${-indexRef.current * 100}% + ${dx}px),0,0)`
  }
  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    drag.current = { id: e.pointerId, x: e.clientX, dx: 0, w: e.currentTarget.clientWidth }
    hold('drag', true)
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const onPointerMove = (e) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    d.dx = e.clientX - d.x
    if (!dragging && Math.abs(d.dx) > 6) setDragging(true)
    // resist when pulling past the ends of the two-slide track
    const atEdge = (indexRef.current === 0 && d.dx > 0) || (indexRef.current === COUNT - 1 && d.dx < 0)
    setTrack(atEdge ? d.dx * 0.35 : d.dx, false)
  }
  const endDrag = (e, cancelled) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    setDragging(false)
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    const far = Math.abs(d.dx) > Math.max(SWIPE_MIN, d.w * 0.12)
    const to = !cancelled && far ? indexRef.current + (d.dx < 0 ? 1 : -1) : indexRef.current
    const target = Math.min(COUNT - 1, Math.max(0, to)) // a swipe moves to the other slide; it never wraps past the ends
    setTrack(0, true)
    if (target !== indexRef.current) go(target)
    hold('drag', false)
  }

  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); prev() }
    else if (e.key === 'ArrowRight') { e.preventDefault(); next() }
  }

  const ease = reduced ? 'none' : `transform ${SLIDE_MS}ms cubic-bezier(.4,0,.2,1)`
  easeRef.current = ease
  const heightEase = reduced ? 'none' : `height ${SLIDE_MS}ms cubic-bezier(.4,0,.2,1)`

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t('Mahayagya banner and invitation', 'महायज्ञ बैनर एवं आमंत्रण')}
      onKeyDown={onKeyDown}
      onPointerEnter={(e) => e.pointerType === 'mouse' && hold('hover', true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && hold('hover', false)}
      onFocus={(e) => e.target.matches?.(':focus-visible') && hold('focus', true)}
      onBlur={() => hold('focus', false)}
    >
      {/* gold frame (the existing hero treatment) */}
      {/* container-type: the frame height below is in cqw, i.e. relative to the width inside this gold border */}
      <div className="rounded-2xl bg-gradient-to-br from-gold-300 to-gold-500 p-1 shadow-[0_20px_50px_-15px_rgba(0,0,0,.6)] sm:rounded-3xl sm:p-1.5" style={{ containerType: 'inline-size' }}>
        <div
          className="relative cursor-grab touch-pan-y select-none overflow-hidden rounded-xl bg-gradient-to-b from-maroon-950 to-maroon-900 active:cursor-grabbing sm:rounded-[1.25rem]"
          style={{ height: FRAME_H[index], transition: heightEase }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endDrag(e, false)}
          onPointerCancel={(e) => endDrag(e, true)}
          onLostPointerCapture={(e) => drag.current && endDrag(e, true)}
        >
          <ul ref={track} className="m-0 flex h-full list-none p-0" style={{ transform: `translate3d(${-index * 100}%,0,0)`, transition: ease, willChange: dragging ? 'transform' : undefined }} aria-live="off">
            {SLIDES.map((s, i) => (
              <li
                key={s.src}
                role="group"
                aria-roledescription="slide"
                aria-label={`${i + 1} / ${COUNT}`}
                aria-hidden={i !== index}
                inert={i !== index}
                className="h-full w-full shrink-0 grow-0 basis-full"
              >
                <img
                  src={s.src}
                  width={s.w}
                  height={s.h}
                  alt={t(s.alt[0], s.alt[1])}
                  draggable={false}
                  // banner is the LCP image; the poster downloads right after, without competing with it
                  {...(i === 0 ? { fetchPriority: 'high' } : { fetchPriority: 'low', decoding: 'async' })}
                  className="block h-full w-full object-contain"
                />
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* pagination dots live below the frame so they never cover the banner or the poster. No arrow buttons: swipe, dots and autoplay only. */}
      <div className="mt-2 flex items-center justify-center gap-3 sm:mt-3">
        <div className="flex items-center" role="group" aria-label={t('Choose slide', 'स्लाइड चुनें')}>
          {SLIDES.map((s, i) => (
            <button
              key={s.src}
              type="button"
              onClick={() => go(i)}
              aria-label={t(`Go to slide ${i + 1}`, `स्लाइड ${i + 1} पर जाएँ`)}
              aria-current={i === index}
              className="grid h-11 w-9 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-gold-300"
            >
              <span className={`block h-2.5 rounded-full transition-all duration-500 ${i === index ? 'w-7 bg-gold-400' : 'w-2.5 bg-white/35'}`} />
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

export default memo(HeroCarousel)
