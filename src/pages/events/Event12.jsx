// 12 December 2026: Prarambhik Anushthan. Cream + light-gold sunburst, maroon & gold frame, medallion portraits.
import { Clock } from 'lucide-react'
import { useLang } from '../../lib/lang.jsx'
import { EVENT_INFO, MANTRAS, eventById } from '../../lib/events.js'
import EventRsvp from '../../components/EventRsvp.jsx'
import { EventFacts, OtherDays, useEventMeta } from '../../components/EventShared.jsx'
import { Flourish } from '../../components/eventArt.jsx'

const ev = eventById('12-december-2026')

function Medallion({ src, alt, className = '' }) {
  return (
    <span className={`ev-a-medallion ${className}`}>
      <span className="aspect-square"><img src={src} alt={alt} width="244" height="244" loading="eager" decoding="async" /></span>
    </span>
  )
}

export default function Event12() {
  const { t } = useLang()
  useEventMeta(ev)
  return (
    <div className="ev-page ev-a" data-event-page={ev.id}>
      <div className="ev-a-frame">
        <div className="relative mx-auto max-w-5xl">
          <p className="ev-text text-center text-[12px] font-bold leading-relaxed sm:text-sm">
            ‼ {t(MANTRAS.ganesha.en, MANTRAS.ganesha.hi)} ‼ <span aria-hidden>·</span> ‼ {t(MANTRAS.pitambara.en, MANTRAS.pitambara.hi)} ‼
          </p>

          {/* invitation header: two portraits and the invitation words */}
          <div className="mt-5 grid grid-cols-2 items-start gap-x-3 gap-y-4 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-center md:gap-x-8">
            <figure className="m-0 flex flex-col items-center gap-2 text-center">
              <Medallion src="/events/maa-pitambara.jpg" alt={t('Maa Pitambara', 'माँ पीताम्बरा')} className="w-[clamp(100px,34vw,150px)] md:w-[clamp(140px,17vw,200px)]" />
              <figcaption className="ev-display text-base text-[#7a1a2d] sm:text-lg">{t('Maa Pitambara', 'माँ पीताम्बरा')}</figcaption>
            </figure>
            <div className="order-last col-span-2 text-center md:order-none md:col-span-1">
              <div className="ev-display text-[clamp(1.5rem,5vw,2.2rem)] text-[#7a1a2d]">{t('Shri', 'श्री')}</div>
              <h1 className="ev-display text-[clamp(2rem,8vw,3.6rem)] leading-tight text-[#5a1220]">{t('Invitation', 'आमन्त्रण')}</h1>
              <p className="ev-text mx-auto mt-2 max-w-md text-[15px] font-semibold text-[#6b2a1d] sm:text-base">{t(EVENT_INFO.blessing.en, EVENT_INFO.blessing.hi)}</p>
            </div>
            <figure className="m-0 flex flex-col items-center gap-1.5 text-center">
              <Medallion src="/events/swami-ramdas-ji.jpg" alt={t(EVENT_INFO.yagyadhish.en, EVENT_INFO.yagyadhish.hi)} className="w-[clamp(100px,34vw,150px)] md:w-[clamp(140px,17vw,200px)]" />
              <figcaption className="text-[12px] font-bold text-[#6b2a1d] sm:text-sm">{t('Yagyadhish', 'यज्ञाधीश')}
                <span className="ev-display block text-base leading-snug text-[#5a1220] sm:text-xl">{t(EVENT_INFO.yagyadhish.en, EVENT_INFO.yagyadhish.hi)}</span>
              </figcaption>
            </figure>
          </div>

          {/* title */}
          <div className="mt-7 text-center sm:mt-9">
            <p className="ev-display text-[clamp(1.35rem,5.4vw,2.5rem)] text-[#8a3b12]">{t(EVENT_INFO.nameLines[0].en, EVENT_INFO.nameLines[0].hi)}</p>
            <p className="ev-display ev-a-title-shadow text-[clamp(2rem,9vw,4.8rem)] leading-[1.2]">{t(EVENT_INFO.nameLines[1].en, EVENT_INFO.nameLines[1].hi)}</p>
            <Flourish className="mx-auto mt-3 h-5 w-full max-w-sm text-[#b8801c]" />
          </div>

          {/* date, prominent */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 sm:gap-x-7">
            <span className="ev-display ev-a-day text-[clamp(5.5rem,24vw,10rem)]" aria-hidden>{ev.day}</span>
            <div className="text-center sm:text-left">
              <p className="ev-display text-[clamp(1.7rem,7vw,3.2rem)] leading-tight text-[#5a1220]">{t(ev.month.en, ev.month.hi)} {ev.year}</p>
              <p className="ev-text text-[clamp(1.05rem,4vw,1.8rem)] font-bold text-[#8a3b12]">{t(ev.weekday.en, ev.weekday.hi)} · {t(ev.tithi.en, ev.tithi.hi)}</p>
            </div>
          </div>
          <p className="sr-only">{ev.day} {t(ev.month.en, ev.month.hi)} {ev.year}</p>
          <p className="mt-3 flex items-center justify-center gap-2 text-center text-[clamp(1.25rem,5vw,2rem)] font-extrabold text-[#5a1220]" data-testid="event-time">
            <Clock aria-hidden size={26} className="shrink-0 text-[#b8801c]" />{t(ev.time.en, ev.time.hi)}
          </p>

          {/* rites */}
          <section className="ev-a-panel mx-auto mt-8 max-w-3xl" aria-labelledby="ev12-rites">
            <h2 id="ev12-rites" className="ev-a-panel-head ev-display text-[clamp(1.2rem,4.6vw,1.8rem)]">
              <span aria-hidden>◆</span><span className="min-w-0">{t(ev.title.en, ev.title.hi)}</span><span aria-hidden>◆</span>
            </h2>
            <ol className="m-0 grid list-none gap-3 p-3 sm:p-5 md:grid-cols-2" data-testid="event-activities">
              {ev.activities.map((a, i) => (
                <li key={a.hi} className="ev-a-rite">
                  <span className="ev-a-rite-no" aria-hidden>{i + 1}</span>
                  <span className="ev-text text-[clamp(1.05rem,3.9vw,1.35rem)] font-bold leading-snug text-[#5a1220]">{t(a.en, a.hi)}</span>
                </li>
              ))}
            </ol>
          </section>

          <p className="ev-display mt-7 text-center text-[clamp(1.15rem,4.6vw,2rem)] leading-snug text-[#5a1220]">
            {t('Venue', 'स्थान')} : {t(EVENT_INFO.venue.en, EVENT_INFO.venue.hi)}
          </p>

          <EventFacts tone="a" className="mx-auto mt-8 max-w-3xl" />
          <div className="mt-10"><EventRsvp event={ev} tone="cream" /></div>
          <div className="mx-auto mt-10 max-w-3xl pb-4"><OtherDays current={ev.id} tone="a" /></div>
        </div>
      </div>
    </div>
  )
}
