// "Will you be able to attend?" for ONE event day. Each event page renders its own instance; the answer is
// always sent for that page's event id (the server derives the date from it).
//
//   YES -> short form (name, mobile, age, optional head-count) -> saved by the backend -> thank-you
//   NO  -> no form: a gentle message, the answer is recorded without any personal detail
//
// An RSVP is only a statement of intent. It does not book a Kund, reserve a seat or issue a QR pass.
import { useEffect, useRef, useState, useId } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Loader2, CalendarCheck, HeartHandshake } from 'lucide-react'
import { useLang } from '../lib/lang.jsx'
import { submitEventRsvp, describeError, newKey } from '../lib/db.js'
import { eventDateText } from '../lib/events.js'
import { validateRsvp, normalizeMobile, parseAge, rsvpSignature } from '../lib/rsvp.js'

const STORE = 'km_event_rsvp_v1'
const readStore = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {} } catch { return {} } }
const writeStore = (id, response) => {
  try {
    const all = readStore()
    if (response) all[id] = { response, at: Date.now() }; else delete all[id]
    localStorage.setItem(STORE, JSON.stringify(all))
  } catch { /* storage blocked: the answer is still on the server */ }
}

export default function EventRsvp({ event, tone = 'cream' }) {
  const { t } = useLang()
  const uid = useId()
  const [choice, setChoice] = useState(null) // null | 'YES' | 'NO': what the visitor tapped
  const [phase, setPhase] = useState(() => (readStore()[event.id] ? 'answered' : 'ask')) // ask | submitting | done | declined | answered
  const [saveState, setSaveState] = useState('idle') // for a NO: idle | saving | saved | failed
  const [values, setValues] = useState({ name: '', mobile: '', age: '' })
  const [touched, setTouched] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [thanksName, setThanksName] = useState('')
  const inFlight = useRef(false)
  const keyRef = useRef({ sig: '', key: '' })
  const nameRef = useRef(null)
  const doneRef = useRef(null)
  const errors = validateRsvp(values)
  const previous = readStore()[event.id]?.response

  // The key stays the same while a retry could double-save the same answer, and changes when the answer changes.
  const keyFor = (response, mobile) => {
    const sig = rsvpSignature(response, mobile)
    if (keyRef.current.sig !== sig) keyRef.current = { sig, key: newKey() }
    return keyRef.current.key
  }

  useEffect(() => { if (choice === 'YES') nameRef.current?.focus({ preventScroll: false }) }, [choice])
  useEffect(() => { if (phase === 'done' || phase === 'declined') doneRef.current?.focus() }, [phase])

  const msg = {
    name: { required: t('Please enter your full name.', 'कृपया अपना पूरा नाम लिखें।'), invalid: t("Use letters only (spaces, . ' - allowed), at least 2 letters.", "केवल अक्षर लिखें (स्पेस, . ' - चलेंगे), कम से कम 2 अक्षर।") },
    mobile: { required: t('Please enter your mobile number.', 'कृपया अपना मोबाइल नंबर लिखें।'), invalid: t('Enter a valid 10-digit Indian mobile number starting with 6, 7, 8 or 9.', 'कृपया 6, 7, 8 या 9 से शुरू होने वाला सही 10 अंकों का मोबाइल नंबर लिखें।') },
    age: { required: t('Please enter your age.', 'कृपया अपनी आयु लिखें।'), invalid: t('Age must be a number between 1 and 110.', 'आयु 1 से 110 के बीच की संख्या होनी चाहिए।') },
  }
  const set = (k) => (e) => { setValues((v) => ({ ...v, [k]: e.target.value })); setSubmitError('') }
  const blur = (k) => () => setTouched((x) => ({ ...x, [k]: true }))
  const errOf = (k) => (touched[k] ? errors[k] : undefined)

  const recordNo = async () => {
    setSaveState('saving')
    try {
      await submitEventRsvp({ eventId: event.id, response: 'NO' }, keyFor('NO'))
      setSaveState('saved')
    } catch { setSaveState('failed') }
  }

  const pickNo = () => {
    if (inFlight.current || phase === 'submitting') return
    setChoice('NO')
    setPhase('declined')
    writeStore(event.id, 'NO')
    recordNo()
  }
  const pickYes = () => { if (phase !== 'submitting') setChoice('YES') }

  const submit = async (e) => {
    e.preventDefault()
    if (inFlight.current) return // double tap / double Enter
    setTouched({ name: true, mobile: true, age: true })
    if (Object.keys(errors).length) {
      document.getElementById(`${uid}-${Object.keys(errors)[0]}`)?.focus()
      return
    }
    inFlight.current = true
    setPhase('submitting'); setSubmitError('')
    try {
      await submitEventRsvp({
        eventId: event.id, response: 'YES', name: values.name, mobile: normalizeMobile(values.mobile),
        age: parseAge(values.age),
      }, keyFor('YES', values.mobile))
      writeStore(event.id, 'YES')
      setThanksName(values.name.trim().split(/\s+/)[0])
      setPhase('done')
    } catch (err) {
      setSubmitError(describeError(err, t))
      setPhase('ask')
    } finally { inFlight.current = false }
  }

  const reset = () => { setChoice(null); setPhase('ask'); setSaveState('idle'); setSubmitError(''); writeStore(event.id, null) }
  const dateText = eventDateText(event, t)
  const submitting = phase === 'submitting'

  return (
    <section className="ev-rsvp mx-auto w-full max-w-3xl" data-tone={tone} aria-labelledby={`${uid}-h`} data-testid="rsvp" data-event={event.id}>
      <div className="ev-rsvp-card">
        <div className="ev-rsvp-head">
          <CalendarCheck aria-hidden size={18} className="shrink-0" />
          <span className="min-w-0">{dateText}</span>
        </div>

        {(phase === 'ask' || phase === 'submitting') && (
          <div className="px-4 pb-6 pt-5 sm:px-8 sm:pb-8 sm:pt-6">
            <h2 id={`${uid}-h`} className="ev-rsvp-title">{t('Will you be able to attend this event?', 'क्या आप इस कार्यक्रम में उपस्थित हो पाएंगे?')}</h2>
            <p className="mt-1.5 text-center text-[15px] leading-relaxed opacity-80">{t('Please confirm your attendance.', 'कृपया अपनी उपस्थिति की पुष्टि करें।')}</p>

            <div role="group" aria-labelledby={`${uid}-h`} className="mt-5 grid gap-3 sm:grid-cols-2">
              <button type="button" onClick={pickYes} aria-pressed={choice === 'YES'} disabled={submitting} className="ev-choice ev-choice-yes" data-testid="rsvp-yes">
                <span aria-hidden className="ev-choice-mark">✓</span>
                <span className="min-w-0">{t('Yes, certainly! I will attend.', 'हाँ, अवश्य! मैं उपस्थित रहूँगा/रहूँगी।')}</span>
              </button>
              <button type="button" onClick={pickNo} aria-pressed={choice === 'NO'} disabled={submitting} className="ev-choice ev-choice-no" data-testid="rsvp-no">
                <span aria-hidden className="ev-choice-mark">✕</span>
                <span className="min-w-0">{t('No, I will not be able to attend.', 'नहीं, मैं उपस्थित नहीं हो पाऊँगा/पाऊँगी।')}</span>
              </button>
            </div>

            {choice === 'YES' && (
              <form onSubmit={submit} noValidate className="mt-6 grid gap-4 border-t border-current/15 pt-6 sm:grid-cols-2" aria-label={t('Attendance details', 'उपस्थिति का विवरण')} data-testid="rsvp-form">
                <Field id={`${uid}-name`} label={t('Full name', 'पूरा नाम')} error={errOf('name') && msg.name[errors.name]} className="sm:col-span-2">
                  <input ref={nameRef} id={`${uid}-name`} name="name" type="text" autoComplete="name" value={values.name} onChange={set('name')} onBlur={blur('name')} maxLength={100} disabled={submitting}
                    aria-invalid={!!errOf('name')} aria-describedby={errOf('name') ? `${uid}-name-e` : undefined} aria-required="true" className="ev-input" placeholder={t('e.g. Ramesh Sharma', 'जैसे: रमेश शर्मा')} />
                </Field>
                <Field id={`${uid}-mobile`} label={t('Mobile number', 'मोबाइल नंबर')} error={errOf('mobile') && msg.mobile[errors.mobile]}>
                  <div className="flex">
                    <span aria-hidden className="grid place-items-center rounded-l-xl border border-r-0 border-[var(--rs-line)] bg-[var(--rs-chip)] px-3 text-sm font-bold">+91</span>
                    <input id={`${uid}-mobile`} name="mobile" type="tel" inputMode="numeric" autoComplete="tel-national" value={values.mobile} onChange={set('mobile')} onBlur={blur('mobile')} maxLength={16} disabled={submitting}
                      aria-invalid={!!errOf('mobile')} aria-describedby={errOf('mobile') ? `${uid}-mobile-e` : undefined} aria-required="true" className="ev-input !rounded-l-none" placeholder="98XXXXXXXX" />
                  </div>
                </Field>
                <Field id={`${uid}-age`} label={t('Age', 'आयु')} error={errOf('age') && msg.age[errors.age]}>
                  <input id={`${uid}-age`} name="age" type="text" inputMode="numeric" autoComplete="off" value={values.age} onChange={set('age')} onBlur={blur('age')} maxLength={3} disabled={submitting}
                    aria-invalid={!!errOf('age')} aria-describedby={errOf('age') ? `${uid}-age-e` : undefined} aria-required="true" className="ev-input" placeholder="45" />
                </Field>

                {submitError && <p role="alert" className="ev-error sm:col-span-2" data-testid="rsvp-error">{submitError}</p>}

                <div className="sm:col-span-2">
                  <button type="submit" disabled={submitting} aria-busy={submitting} className="ev-submit" data-testid="rsvp-submit">
                    {submitting ? <><Loader2 aria-hidden size={20} className="animate-spin" />{t('Submitting…', 'भेजा जा रहा है…')}</> : t('Confirm my attendance', 'मेरी उपस्थिति दर्ज करें')}
                  </button>
                  <p className="mt-3 text-center text-xs leading-relaxed opacity-70">
                    {t('Your details are seen only by the organising team. This only tells us you plan to attend: it is not a Kund booking or an entry pass.', 'आपका विवरण केवल आयोजन समिति देख सकेगी। इससे केवल आपकी उपस्थिति की सूचना मिलती है: यह कुंड बुकिंग या प्रवेश पत्र नहीं है।')}
                  </p>
                </div>
              </form>
            )}
          </div>
        )}

        {phase === 'done' && (
          <div ref={doneRef} tabIndex={-1} role="status" aria-live="polite" className="px-4 pb-8 pt-7 text-center outline-none sm:px-8" data-testid="rsvp-done">
            <CheckCircle2 aria-hidden size={46} className="mx-auto text-[var(--rs-ok)]" />
            <h2 id={`${uid}-h`} className="ev-rsvp-title mt-3">{t(`Thank you, ${thanksName}!`, `धन्यवाद, ${thanksName} जी!`)}</h2>
            <p className="mx-auto mt-2 max-w-xl text-[15px] leading-relaxed">
              {t(`Your attendance for ${dateText} has been recorded. May Maa Pitambara bless you and your family. Jai Maa Pitambara! 🙏`, `${dateText} के लिए आपकी उपस्थिति दर्ज हो गई है। माँ पीताम्बरा का आशीर्वाद आप और आपके परिवार पर बना रहे। जय माँ पीताम्बरा! 🙏`)}
            </p>
            <p className="mx-auto mt-3 max-w-xl text-xs leading-relaxed opacity-70">
              {t('This is only a confirmation of attendance. To register your family for the Kund sessions (14–21 December), use the separate registration.', 'यह केवल उपस्थिति की पुष्टि है। 14–21 दिसम्बर के कुंड सत्रों के लिए परिवार का पंजीकरण अलग से करें।')}
            </p>
            <div className="mt-5 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
              <Link to="/" className="ev-submit !w-auto px-7">{t('Back to home', 'मुख्य पृष्ठ पर लौटें')}</Link>
              <Link to="/register" className="ev-link">{t('Register family for Kund sessions', 'कुंड सत्रों हेतु परिवार का पंजीकरण')}</Link>
            </div>
            <button type="button" onClick={reset} className="ev-link mt-4">{t('Respond again', 'दोबारा उत्तर दें')}</button>
          </div>
        )}

        {phase === 'declined' && (
          <div ref={doneRef} tabIndex={-1} role="status" aria-live="polite" className="px-4 pb-8 pt-7 text-center outline-none sm:px-8" data-testid="rsvp-declined">
            <HeartHandshake aria-hidden size={44} className="mx-auto text-[var(--rs-accent)]" />
            <h2 id={`${uid}-h`} className="sr-only">{t('Your response', 'आपका उत्तर')}</h2>
            <p className="mx-auto mt-3 max-w-xl text-[17px] leading-relaxed sm:text-lg">
              {t("That's absolutely fine! Thank you for letting us know. May Maa Pitambara always bless you and your family. Jai Maa Pitambara! 🙏", 'कोई बात नहीं! आपकी सूचना के लिए धन्यवाद। माँ पीताम्बरा का आशीर्वाद आप और आपके परिवार पर सदैव बना रहे। जय माँ पीताम्बरा! 🙏')}
            </p>
            {saveState === 'failed' && (
              <p className="mx-auto mt-3 max-w-md text-xs leading-relaxed opacity-75">
                {t('We could not note your reply just now. That is fine, but you may ', 'अभी आपका उत्तर दर्ज नहीं हो सका। कोई बात नहीं, चाहें तो ')}
                <button type="button" onClick={recordNo} className="ev-link !inline underline">{t('try again', 'पुनः प्रयास करें')}</button>.
              </p>
            )}
            <div className="mt-5 flex justify-center">
              <Link to="/" className="ev-submit !w-auto px-8" data-testid="rsvp-home">{t('Back to home', 'मुख्य पृष्ठ पर लौटें')}</Link>
            </div>
            <button type="button" onClick={reset} className="ev-link mt-4 opacity-70">{t('I would like to change my answer', 'मैं अपना उत्तर बदलना चाहता/चाहती हूँ')}</button>
          </div>
        )}

        {phase === 'answered' && (
          <div className="px-4 pb-8 pt-7 text-center sm:px-8" data-testid="rsvp-answered">
            <h2 id={`${uid}-h`} className="ev-rsvp-title">{previous === 'YES' ? t('Your attendance is confirmed', 'आपकी उपस्थिति दर्ज है') : t('Thank you for letting us know', 'सूचना के लिए धन्यवाद')}</h2>
            <p className="mx-auto mt-2 max-w-xl text-[15px] leading-relaxed opacity-85">
              {previous === 'YES'
                ? t('You have already confirmed that you will attend. Jai Maa Pitambara! 🙏', 'आप पहले ही उपस्थिति की पुष्टि कर चुके हैं। जय माँ पीताम्बरा! 🙏')
                : t('You have already told us you cannot attend. May Maa Pitambara bless you and your family. 🙏', 'आप पहले ही बता चुके हैं कि आप उपस्थित नहीं हो पाएंगे। माँ पीताम्बरा का आशीर्वाद आप और आपके परिवार पर बना रहे। 🙏')}
            </p>
            <div className="mt-5 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
              <Link to="/" className="ev-submit !w-auto px-7">{t('Back to home', 'मुख्य पृष्ठ पर लौटें')}</Link>
              <button type="button" onClick={reset} className="ev-link">{t('Respond again', 'दोबारा उत्तर दें')}</button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function Field({ id, label, error, className = '', children }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1.5 block text-[13.5px] font-bold leading-snug">{label}</label>
      {children}
      {error && <p id={`${id}-e`} className="ev-error mt-1.5" role="alert">{error}</p>}
    </div>
  )
}
