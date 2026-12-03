import { Link } from 'react-router-dom'
import { useLang } from '../../lib/lang.jsx'
import { EVENTS, eventPath } from '../../lib/events.js'
import { Btn } from '../../components/ui.jsx'

export default function EventNotFound() {
  const { t } = useLang()
  return (
    <main className="mx-auto max-w-xl px-4 py-16 text-center" data-testid="event-not-found">
      <h1 className="font-display text-3xl text-maroon-900">{t('This event page does not exist', 'यह कार्यक्रम पृष्ठ उपलब्ध नहीं है')}</h1>
      <p className="mt-3 text-stone-600">{t('Choose one of the event days:', 'कृपया कोई कार्यक्रम दिवस चुनें:')}</p>
      <ul className="mt-5 grid list-none gap-2 p-0">
        {EVENTS.map((e) => (
          <li key={e.id}><Link to={eventPath(e.id)} className="block rounded-2xl border border-gold-300 bg-white px-4 py-3 font-bold text-maroon-800 hover:bg-maroon-50">{e.day} {t(e.month.en, e.month.hi)} · {t(e.title.en, e.title.hi)}</Link></li>
        ))}
      </ul>
      <Btn as={Link} to="/" variant="maroon" className="mt-6">{t('Back to home', 'मुख्य पृष्ठ पर लौटें')}</Btn>
    </main>
  )
}
