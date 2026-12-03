// 14 December 2026: Yagya Aarambh. Deep maroon + antique gold, mandala texture, mandap / havan motifs and a
// structured programme timeline. The poster gives the order of the rites but no clock times for them, so the
// timeline shows only the start time (10 AM) and the rites in their listed order.
import { useLang } from '../../lib/lang.jsx'
import { EVENT_INFO, MANTRAS, eventById } from '../../lib/events.js'
import EventRsvp from '../../components/EventRsvp.jsx'
import { EventFacts, OtherDays, useEventMeta } from '../../components/EventShared.jsx'
import { Flourish, Garland, IcoArani, IcoClock, IcoHavan, IcoMandap, IcoScroll, Lantern, MandalaTile, YajnaKund } from '../../components/eventArt.jsx'

const ev = eventById('14-december-2026')
// one icon per rite, in the order the posters list them
const ICONS = [IcoScroll, IcoMandap, IcoArani, IcoHavan]

export default function Event14() {
  const { t } = useLang()
  useEventMeta(ev)
  const mantras = [MANTRAS.gorakhnath, MANTRAS.ganesha, MANTRAS.hamTurant, MANTRAS.pitambara]
  return (
    <div className="ev-page ev-c" data-event-page={ev.id}>
      <MandalaTile className="ev-drift pointer-events-none absolute -left-32 top-[22%] -z-10 w-[26rem] opacity-[.14]" />
      <MandalaTile className="ev-drift pointer-events-none absolute -right-32 top-[58%] -z-10 w-[26rem] opacity-[.14]" />
      <div className="ev-c-frame">
        <Garland className="pointer-events-none absolute left-0 top-0 z-10 h-auto w-[58%] max-h-16 sm:max-h-20" swags={2} />
        <Garland className="pointer-events-none absolute right-0 top-0 z-10 h-auto w-[58%] max-h-16 -scale-x-100 sm:max-h-20" swags={2} />
        <Lantern className="pointer-events-none absolute left-1 top-[8.5rem] hidden h-28 w-auto sm:block lg:left-6" />
        <Lantern className="pointer-events-none absolute right-1 top-[8.5rem] hidden h-28 w-auto sm:block lg:right-6" />

        <div className="relative mx-auto max-w-4xl pt-12 sm:pt-16">
          <ul className="m-0 flex list-none flex-wrap justify-center gap-x-4 gap-y-1 p-0 text-center text-[11.5px] font-bold text-[#f2d27a] sm:text-sm">
            {mantras.map((m) => <li key={m.en} className="ev-text">॥ {t(m.en, m.hi)} ॥</li>)}
          </ul>

          <div className="mt-5 text-center">
            <p className="ev-display ev-c-gold text-[clamp(1.5rem,5.4vw,2.4rem)]">{t('Shri Invitation', 'श्री आमन्त्रण')}</p>
            <p className="ev-text mx-auto mt-1 max-w-xl text-[15px] font-semibold text-[#f6e7bd] sm:text-base">{t(EVENT_INFO.blessing.en, EVENT_INFO.blessing.hi)}</p>
          </div>

          {/* title panel: deity, name, havan */}
          <section className="ev-c-panel mt-6 grid items-center gap-4 p-4 sm:p-6 md:grid-cols-[auto_minmax(0,1fr)_auto]" aria-labelledby="ev14-title">
            <div className="order-2 mx-auto rounded-full bg-gradient-to-br from-[#f2d27a] via-[#b8801c] to-[#f2d27a] p-1 shadow-[0_10px_26px_-8px_rgba(0,0,0,.8)] md:order-1">
              <img src="/events/maa-pitambara.jpg" alt={t('Maa Pitambara', 'माँ पीताम्बरा')} width="244" height="244" decoding="async" className="size-[clamp(110px,30vw,170px)] rounded-full border-4 border-[#4a0f19] object-cover" />
            </div>
            <h1 id="ev14-title" className="ev-display order-1 text-center md:order-2">
              <span className="ev-c-gold block text-[clamp(1.3rem,5vw,2.2rem)]">{t(EVENT_INFO.nameLines[0].en, EVENT_INFO.nameLines[0].hi)}</span>
              <span className="ev-c-gold block text-[clamp(2.1rem,8.6vw,4.4rem)] leading-[1.2]">{t(EVENT_INFO.nameLines[1].en, EVENT_INFO.nameLines[1].hi)}</span>
            </h1>
            <YajnaKund className="order-3 mx-auto h-auto w-[clamp(120px,32vw,200px)]" />
          </section>

          {/* what this day is */}
          <p className="ev-display ev-c-gold mt-6 text-center text-[clamp(1.8rem,7.4vw,3.4rem)] leading-[1.2]" data-testid="event-title">{t(ev.title.en, ev.title.hi)}</p>

          {/* date banner */}
          <div className="ev-c-date mx-auto mt-4 max-w-2xl px-4 py-3 text-center sm:py-4">
            <p className="ev-display ev-c-gold text-[clamp(1.3rem,5.4vw,2.4rem)] leading-snug" data-testid="event-date">
              {t('Inauguration', 'शुभारम्भ')} : {ev.day} {t(ev.month.en, ev.month.hi)} {ev.year}
            </p>
            <p className="ev-text text-[clamp(.95rem,3.6vw,1.2rem)] font-bold text-[#f6e7bd]">({t(ev.weekday.en, ev.weekday.hi)}, {t(ev.tithi.en, ev.tithi.hi)})</p>
          </div>

          <div className="ev-c-band mx-auto mt-4 max-w-2xl px-4 py-3 text-center">
            <p className="ev-text text-[clamp(.98rem,3.8vw,1.3rem)] font-bold">{t('Venue', 'स्थान')} : {t(EVENT_INFO.venue.en, EVENT_INFO.venue.hi)}</p>
          </div>
          <p className="ev-text mt-4 text-center text-[clamp(.98rem,3.8vw,1.25rem)] font-bold text-[#f6e7bd]">
            {t('Yagyadhish', 'यज्ञाधीश')} : <span className="ev-c-gold font-extrabold">{t(EVENT_INFO.yagyadhish.en, EVENT_INFO.yagyadhish.hi)}</span>
          </p>

          {/* programme timeline */}
          <section className="mt-9" aria-labelledby="ev14-prog">
            <h2 id="ev14-prog" className="ev-display ev-c-gold text-center text-[clamp(1.4rem,5.4vw,2.2rem)]">{t('Programme', 'कार्यक्रम')}</h2>
            <Flourish className="mx-auto my-2 h-4 w-full max-w-xs text-[#e5b94a]" />
            <ol className="ev-c-timeline mt-5" data-testid="event-activities">
              <li className="ev-c-step">
                <span className="ev-c-node"><IcoClock className="size-7" /></span>
                <p className="ev-c-scroll ev-c-start m-0 text-[clamp(1.05rem,4.2vw,1.4rem)]" data-testid="event-time">
                  {t(ev.time.en, ev.time.hi)} <span className="block text-[.85em] font-semibold opacity-80">{t('Historic inauguration', 'ऐतिहासिक शुभारम्भ')}</span>
                </p>
              </li>
              {ev.activities.map((a, i) => {
                const Icon = ICONS[i]
                return (
                  <li key={a.hi} className="ev-c-step">
                    <span className="ev-c-node"><Icon className="size-7" /></span>
                    <p className="ev-c-scroll m-0 text-[clamp(1.02rem,4vw,1.3rem)]"><span className="sr-only">{i + 1}. </span>{t(a.en, a.hi)}</p>
                  </li>
                )
              })}
            </ol>
          </section>

          <div className="ev-c-band mx-auto mt-9 max-w-2xl px-4 py-3 text-center">
            <p className="ev-text text-[clamp(.98rem,3.8vw,1.25rem)] font-bold">{t('Presented by', 'निवेदक')} : {t(EVENT_INFO.organizer.en, EVENT_INFO.organizer.hi)}</p>
          </div>

          <EventFacts tone="c" className="mx-auto mt-8 max-w-3xl" />
          <div className="mt-10"><EventRsvp event={ev} tone="night" /></div>
          <div className="mx-auto mt-10 max-w-3xl pb-4"><OtherDays current={ev.id} tone="c" /></div>
        </div>
      </div>
    </div>
  )
}
