// 13 December 2026: Mangal Kalash Yatra. Rich yellow-gold, maroon banner, kalash, marigold garland and diyas.
// The poster lists no programme for this day, so none is shown: only the yatra, the date, time and place.
import { CalendarDays, Clock, MapPin } from 'lucide-react'
import { useLang } from '../../lib/lang.jsx'
import { EVENT_INFO, MANTRAS, eventById } from '../../lib/events.js'
import EventRsvp from '../../components/EventRsvp.jsx'
import { EventFacts, OtherDays, useEventMeta } from '../../components/EventShared.jsx'
import { Corner, Diya, Flourish, Garland, Kalash, MandalaTile } from '../../components/eventArt.jsx'

const ev = eventById('13-december-2026')

export default function Event13() {
  const { t } = useLang()
  useEventMeta(ev)
  return (
    <div className="ev-page ev-b" data-event-page={ev.id}>
      <div className="ev-b-frame">
        <Garland className="pointer-events-none absolute inset-x-0 top-0 z-10 h-auto w-full max-h-16 sm:max-h-20" swags={3} />
        <MandalaTile className="ev-drift pointer-events-none absolute -left-24 top-[30%] -z-10 w-72 opacity-30 md:-left-16 md:w-96" stroke="#7a1a2d" />
        <MandalaTile className="ev-drift pointer-events-none absolute -right-24 top-[55%] -z-10 w-72 opacity-30 md:-right-16 md:w-96" stroke="#7a1a2d" />

        <div className="relative mx-auto max-w-5xl px-3 pb-6 pt-14 sm:px-8 sm:pt-20">
          <p className="ev-text text-center text-[12px] font-bold sm:text-sm">
            ॥ {t(MANTRAS.ganesha.en, MANTRAS.ganesha.hi)} ॥ <span aria-hidden className="mx-1">✦</span> ॥ {t(MANTRAS.pitambara.en, MANTRAS.pitambara.hi)} ॥
          </p>

          <div className="mt-3 text-center">
            <p className="ev-display text-[clamp(1.2rem,4.8vw,2.1rem)] text-[#7a1a2d]">{t(EVENT_INFO.nameLines[0].en, EVENT_INFO.nameLines[0].hi)}</p>
            <h1 className="ev-display ev-b-title text-[clamp(2rem,8.6vw,4.6rem)] leading-[1.2]">{t(EVENT_INFO.nameLines[1].en, EVENT_INFO.nameLines[1].hi)}</h1>
            <p className="ev-text mt-1 text-[clamp(.95rem,3.4vw,1.25rem)] font-bold">{t('Yagyadhish', 'यज्ञाधीश')} <span aria-hidden>·</span> {t(EVENT_INFO.yagyadhish.en, EVENT_INFO.yagyadhish.hi)}</p>
          </div>

          {/* maroon ornate banner with the event name */}
          <section className="ev-b-banner mx-auto mt-6 max-w-4xl px-5 py-7 text-center sm:px-12 sm:py-10" aria-labelledby="ev13-title">
            <Corner className="absolute left-2 top-2 h-9 w-9 text-[#f2d27a] sm:h-12 sm:w-12" />
            <Corner className="absolute right-2 top-2 h-9 w-9 rotate-90 text-[#f2d27a] sm:h-12 sm:w-12" />
            <Corner className="absolute bottom-2 left-2 h-9 w-9 -rotate-90 text-[#f2d27a] sm:h-12 sm:w-12" />
            <Corner className="absolute bottom-2 right-2 h-9 w-9 rotate-180 text-[#f2d27a] sm:h-12 sm:w-12" />
            <h2 id="ev13-title" className="ev-display ev-b-gold text-[clamp(2.2rem,10.5vw,5.2rem)] leading-[1.2]">{t(ev.title.en, ev.title.hi)}</h2>
            <Flourish className="mx-auto my-2 h-4 w-full max-w-xs text-[#f2d27a]" />
            <p className="ev-text text-[clamp(1.05rem,4.2vw,1.9rem)] font-bold text-[#fff1c8]" data-testid="event-subtitle">{t(ev.subtitle.en, ev.subtitle.hi)}</p>
          </section>

          {/* date + kalash */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-4 sm:gap-x-8">
            <Kalash className="w-[clamp(84px,24vw,150px)] drop-shadow-[0_10px_14px_rgba(80,30,0,.45)]" />
            <span className="ev-display ev-b-day text-[clamp(5.5rem,26vw,11rem)]" aria-hidden>{ev.day}</span>
            <div className="text-center sm:text-left">
              <p className="ev-display text-[clamp(1.5rem,6vw,2.8rem)] leading-tight text-[#4a0e1b]">{t(ev.month.en, ev.month.hi)} {ev.year}</p>
              <p className="ev-text text-[clamp(1rem,3.8vw,1.6rem)] font-bold text-[#6b1530]">{t(ev.weekday.en, ev.weekday.hi)} · {t(ev.tithi.en, ev.tithi.hi)}</p>
              <p className="mt-3"><span className="ev-b-pill text-[clamp(1.05rem,4vw,1.5rem)]" data-testid="event-time"><Clock aria-hidden size={20} className="mr-2 shrink-0" />{t(ev.time.en, ev.time.hi)}</span></p>
            </div>
          </div>
          <p className="sr-only">{ev.day} {t(ev.month.en, ev.month.hi)} {ev.year}</p>

          {/* what this day is */}
          <section className="ev-b-card mx-auto mt-9 max-w-3xl px-4 py-6 text-center sm:px-10 sm:py-8" aria-labelledby="ev13-about">
            <h2 id="ev13-about" className="ev-display text-[clamp(1.35rem,5.2vw,2.2rem)] text-[#7a1a2d]">{t(ev.subtitle.en, ev.subtitle.hi)}</h2>
            <Flourish className="mx-auto my-2 h-4 w-full max-w-[16rem] text-[#b87a0c]" />
            <ul className="m-0 mt-4 grid list-none gap-3 p-0 text-left sm:grid-cols-3">
              {[
                [CalendarDays, t('Date', 'तिथि'), `${ev.day} ${t(ev.month.en, ev.month.hi)} ${ev.year}, ${t(ev.weekday.en, ev.weekday.hi)}`],
                [Clock, t('Time', 'समय'), t(ev.time.en, ev.time.hi)],
                [MapPin, t('Venue', 'स्थान'), t(EVENT_INFO.venue.en, EVENT_INFO.venue.hi)],
              ].map(([Icon, label, value]) => (
                <li key={label} className="flex items-start gap-3 rounded-2xl border border-[#c98a0c]/60 bg-white/70 p-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#7a1a2d] text-[#ffe27a]"><Icon size={19} aria-hidden /></span>
                  <span className="min-w-0"><span className="block text-[12px] font-extrabold uppercase tracking-wide text-[#8a5a06]">{label}</span><span className="ev-text block font-bold leading-snug text-[#4a0e1b]">{value}</span></span>
                </li>
              ))}
            </ul>
            <p className="ev-text mt-5 text-sm font-bold text-[#6b1530] sm:text-base">{t('Mahayagya', 'महायज्ञ')} : {t(EVENT_INFO.period.en, EVENT_INFO.period.hi)}</p>
            <div className="mt-5 flex items-end justify-center gap-4 sm:gap-8" aria-hidden>
              <Diya className="h-10 w-12 sm:h-14 sm:w-16" />
              <Kalash className="h-16 w-12 sm:h-24 sm:w-[4.5rem]" />
              <Kalash className="h-20 w-[3.7rem] sm:h-28 sm:w-[5.2rem]" />
              <Kalash className="h-16 w-12 sm:h-24 sm:w-[4.5rem]" />
              <Diya className="h-10 w-12 sm:h-14 sm:w-16" />
            </div>
          </section>

          <EventFacts tone="b" className="mx-auto mt-8 max-w-3xl" />
          <div className="mt-10"><EventRsvp event={ev} tone="gold" /></div>
          <div className="mx-auto mt-10 max-w-3xl"><OtherDays current={ev.id} tone="b" /></div>
        </div>
      </div>
    </div>
  )
}
