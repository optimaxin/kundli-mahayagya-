// Pieces shared by the three event pages: the identical event facts, the navigation to the other days, and
// the page-title effect. The facts come from one place (EVENT_INFO) so the three pages can never disagree.
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { CalendarRange, Flame, MapPin, Landmark, UserRound, ArrowRight, Home } from 'lucide-react'
import { useLang } from '../lib/lang.jsx'
import { EVENT_INFO, EVENTS, eventPath, eventDateText } from '../lib/events.js'
import '../events.css'

export function useEventMeta(event) {
  const { t } = useLang()
  const title = `${t(event.title.en, event.title.hi)} · ${eventDateText(event, t)} · ${t(EVENT_INFO.name.en, EVENT_INFO.name.hi)}`
  useEffect(() => {
    const before = document.title
    document.title = title
    return () => { document.title = before }
  }, [title])
}

const FACT_TONE = {
  a: { box: 'border border-[#c99a2e]/60 bg-[#fffcee]/85 text-[#5a1220]', ico: 'bg-[#7a1a2d] text-[#fbe6a2]' },
  b: { box: 'border-2 border-[#7a1a2d] bg-[#fffbe6] text-[#4a0e1b]', ico: 'bg-[#7a1a2d] text-[#ffe27a]' },
  c: { box: 'border border-[#c99a2e]/60 bg-[#7a1a2d]/55 text-[#f6e7bd]', ico: 'bg-[#35090f] text-[#e5b94a] ring-1 ring-[#e5b94a]/70' },
}

// Event, venue, overall period, organiser and yagyadhish: shown identically on every event page.
export function EventFacts({ tone = 'a', className = '' }) {
  const { t } = useLang()
  const rows = [
    [Flame, t('Event', 'कार्यक्रम'), t(EVENT_INFO.name.en, EVENT_INFO.name.hi), 'event'],
    [MapPin, t('Venue', 'स्थान'), t(EVENT_INFO.venue.en, EVENT_INFO.venue.hi), 'venue'],
    [CalendarRange, t('Mahayagya period', 'महायज्ञ अवधि'), t(EVENT_INFO.period.en, EVENT_INFO.period.hi), 'period'],
    [UserRound, t('Yagyadhish', 'यज्ञाधीश'), t(EVENT_INFO.yagyadhish.en, EVENT_INFO.yagyadhish.hi), 'yagyadhish'],
    [Landmark, t('Organiser', 'आयोजक'), t(EVENT_INFO.organizer.en, EVENT_INFO.organizer.hi), 'organizer'],
  ]
  const c = FACT_TONE[tone]
  return (
    <dl className={`ev-facts sm:grid-cols-2 ${className}`} data-testid="event-facts">
      {rows.map(([Icon, label, value, key], i) => (
        <div key={key} className={`ev-fact ${c.box} ${i === 0 ? 'sm:col-span-2' : ''}`} data-fact={key}>
          <span className={`ev-fact-ico ${c.ico}`}><Icon size={20} aria-hidden /></span>
          <div className="min-w-0"><dt className="ev-fact-label">{label}</dt><dd className="ev-fact-value m-0">{value}</dd></div>
        </div>
      ))}
    </dl>
  )
}

const DAY_TONE = {
  a: 'bg-[#fffcee]/90 text-[#5a1220] border border-[#c99a2e]/70 hover:shadow-[0_12px_24px_-14px_rgba(90,17,34,.7)]',
  b: 'bg-[#fffbe6] text-[#4a0e1b] border-2 border-[#7a1a2d] hover:shadow-[0_12px_24px_-14px_rgba(90,17,34,.8)]',
  c: 'bg-[#7a1a2d]/60 text-[#f6e7bd] border border-[#c99a2e]/70 hover:shadow-[0_12px_24px_-14px_rgba(0,0,0,.9)]',
}

export function OtherDays({ current, tone = 'a' }) {
  const { t } = useLang()
  const others = EVENTS.filter((e) => e.id !== current)
  return (
    <nav aria-label={t('Other event days', 'अन्य कार्यक्रम दिवस')} data-testid="other-days">
      <div className="grid gap-3 sm:grid-cols-2">
        {others.map((e) => (
          <Link key={e.id} to={eventPath(e.id)} className={`ev-day-link ${DAY_TONE[tone]}`}>
            <span className="text-xs font-bold uppercase tracking-wide opacity-75">{e.day} {t(e.month.en, e.month.hi)} · {t(e.weekday.en, e.weekday.hi)}</span>
            <span className="flex items-center justify-between gap-2 font-bold leading-snug"><span className="min-w-0">{t(e.title.en, e.title.hi)}</span><ArrowRight size={18} aria-hidden className="shrink-0" /></span>
          </Link>
        ))}
      </div>
      <div className="mt-4 text-center">
        <Link to="/" className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-bold ${tone === 'c' ? 'text-[#f6e7bd]' : 'text-[#5a1220]'} underline underline-offset-4`}><Home size={16} aria-hidden />{t('Back to home', 'मुख्य पृष्ठ पर लौटें')}</Link>
      </div>
    </nav>
  )
}
