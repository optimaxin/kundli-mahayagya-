import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { AlertTriangle, ArrowLeft, Check, Download, Loader2, LockKeyhole, Printer, RefreshCw, Search, ShieldCheck, UserCheck, X } from 'lucide-react'
import { useLang } from '../lib/lang.jsx'
import { Btn, Field, KundTag, inputCls } from './ui.jsx'
import {
  EVENT, ApiError, describeError, downloadRecoveredPass, fmtDate, fmtTime, recoveryPass, recoveryReissue, recoverySearch, recoveryVerify,
} from '../lib/db.js'

// Staff-only "Find / Recover Pass" (volunteer help desk). A mobile number only finds MASKED bookings; the QR pass is
// shown only after the volunteer has checked a photo ID and the family's details matched on the server. This screen
// never creates a booking or touches Kund seats. Shared by the gate-volunteer page (kind="staff", every active
// volunteer) and the admin/supervisor console (kind="admin").
//
// Steps: search -> results -> verify -> pass.   The server enforces everything; this UI only guides the volunteer.

const ID_TYPES = [
  ['AADHAAR', 'Aadhaar', 'आधार'], ['VOTER_ID', 'Voter ID', 'वोटर आईडी'], ['DRIVING_LICENCE', 'Driving licence', 'ड्राइविंग लाइसेंस'],
  ['PAN', 'PAN card', 'पैन कार्ड'], ['PASSPORT', 'Passport', 'पासपोर्ट'], ['OTHER', 'Other photo ID', 'अन्य फ़ोटो आईडी'],
]
const slotName = (slot, t) => { const s = EVENT.sessions[String(slot).toLowerCase()]; return s ? t(s.en, s.hi) : slot }
const hhmm = (v) => String(v).slice(0, 5)

function Panel({ children, className = '', ...rest }) {
  return <div className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${className}`} {...rest}>{children}</div>
}

function StatusBadge({ status }) {
  const { t } = useLang()
  const ok = status === 'CONFIRMED'
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${ok ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>{ok ? t('Confirmed', 'पुष्ट') : t('Cancelled', 'रद्द')}</span>
}

export default function PassRecovery({ kind = 'staff' }) {
  const { t, lang } = useLang()
  const [step, setStep] = useState('search') // search | results | verify | pass
  const [mobile, setMobile] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [results, setResults] = useState(null)
  const [pick, setPick] = useState(null)
  const [grant, setGrant] = useState(null) // { grant, booking_number, recoverable, can_reissue, reason }
  const [shown, setShown] = useState(null) // response of /pass or /reissue
  const [newPass, setNewPass] = useState(null) // { token, qr_payload } after a reissue (shown once)
  const top = useRef(null)
  useEffect(() => { top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, [step])

  const reset = () => { setStep('search'); setMobile(''); setResults(null); setPick(null); setGrant(null); setShown(null); setNewPass(null); setErr('') }
  const fail = (x) => {
    setErr(describeError(x, t))
    if (x instanceof ApiError && ['RECOVERY_EXPIRED', 'RECOVERY_INVALID'].includes(x.code)) { setGrant(null); setShown(null); setNewPass(null); setStep(results ? 'results' : 'search') }
  }

  const doSearch = async (e) => {
    e.preventDefault()
    if (mobile.length !== 10 || busy) return
    setBusy(true); setErr('')
    try { const r = await recoverySearch(kind, mobile); setResults(r.results); setStep('results') } catch (x) { fail(x) } finally { setBusy(false) }
  }

  return (
    <div ref={top} className="scroll-mt-20 space-y-3" data-testid="pass-recovery">
      <div className="rounded-2xl bg-gradient-to-r from-maroon-900 to-maroon-700 p-4 text-white shadow-lg print:hidden">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/15 text-gold-300"><LockKeyhole size={22} /></span>
          <div className="min-w-0">
            <h2 className="font-display text-xl leading-tight">{t('Find / Recover Pass', 'प्रवेश पत्र खोजें / वापस पाएँ')}</h2>
            <p className="text-xs text-maroon-100">{t('Help a family that lost its pass. The pass is shown only after you check their ID.', 'जिस परिवार का प्रवेश पत्र खो गया है उसकी सहायता करें। पहचान जाँचने के बाद ही पास दिखेगा।')}</p>
          </div>
        </div>
      </div>

      {err && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 print:hidden"><AlertTriangle size={18} className="mt-0.5 shrink-0" />{err}</div>}

      {step === 'search' && (
        <Panel>
          <form onSubmit={doSearch} className="space-y-4">
            <Field label={t('Registered mobile number', 'पंजीकृत मोबाइल नंबर')} hint={t('The number used when the family registered. +91 is added for you.', 'परिवार ने पंजीकरण में जो नंबर दिया था। +91 अपने-आप जुड़ जाएगा।')}>
              <div className="flex gap-2">
                <span className="grid min-h-12 place-items-center rounded-xl bg-maroon-50 px-3.5 font-bold text-maroon-800">+91</span>
                <input className={inputCls()} inputMode="numeric" autoComplete="off" autoFocus value={mobile} placeholder="98XXXXXXXX" aria-label={t('Registered mobile number', 'पंजीकृत मोबाइल नंबर')}
                  onChange={(e) => { setMobile(e.target.value.replace(/\D/g, '').replace(/^(91|0)(?=\d{10})/, '').slice(0, 10)); setErr('') }} />
              </div>
            </Field>
            <Btn type="submit" className="w-full" disabled={mobile.length !== 10 || busy} data-testid="recovery-search">
              {busy ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} />} {busy ? t('Searching…', 'खोज रहे हैं…') : t('Search', 'खोजें')}
            </Btn>
          </form>
        </Panel>
      )}

      {step === 'results' && results && (
        <div className="space-y-3">
          <button type="button" onClick={reset} className="flex min-h-11 items-center gap-1.5 text-sm font-bold text-maroon-800"><ArrowLeft size={16} />{t('New search', 'नई खोज')}</button>
          {results.length === 0 ? (
            <Panel className="text-center" data-testid="recovery-empty">
              <p className="font-bold text-maroon-900">{t('No booking found for this number.', 'इस नंबर पर कोई बुकिंग नहीं मिली।')}</p>
              <p className="mt-1 text-sm text-slate-600">{t('Check the number with the family; they may have registered with a different one.', 'परिवार से नंबर दोबारा पूछें; हो सकता है पंजीकरण किसी अन्य नंबर से हुआ हो।')}</p>
              <Btn variant="ghost" className="mt-4" onClick={reset}>{t('Try another number', 'दूसरा नंबर आज़माएँ')}</Btn>
            </Panel>
          ) : (
            <>
              <p className="text-sm text-slate-600">{results.length > 1 ? t(`${results.length} bookings found. Choose the one the family is asking about.`, `${results.length} बुकिंग मिलीं। जिसके बारे में परिवार पूछ रहा है उसे चुनें।`) : t('1 booking found.', '1 बुकिंग मिली।')}</p>
              {results.map((b) => (
                <Panel key={b.ref} data-testid="recovery-result">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-display text-xl text-maroon-800">{b.booking_number_masked}</div>
                      <div className="text-sm font-semibold text-slate-700">{b.coordinator_name_masked} · {b.member_count} {t('members', 'सदस्य')}</div>
                    </div>
                    <StatusBadge status={b.status} />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">{b.members_masked.map((m, i) => <span key={i} className="rounded-full bg-maroon-50 px-2.5 py-1 text-xs font-semibold text-maroon-800">{m}</span>)}</div>
                  <ul className="mt-3 space-y-1 text-sm text-slate-700">
                    {b.sessions.map((s, i) => (
                      <li key={i} className="flex flex-wrap items-center gap-x-2"><span className="font-semibold">{fmtDate(s.event_date, lang, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                        <span>{slotName(s.slot, t)} · {fmtTime(hhmm(s.start_time))}–{fmtTime(hhmm(s.end_time))}</span>
                        {s.status !== 'CONFIRMED' && <span className="text-xs font-bold text-red-600">{t('Cancelled', 'रद्द')}</span>}</li>
                    ))}
                  </ul>
                  <div className="mt-1 text-xs text-slate-500">{t('Booked on', 'बुकिंग की तारीख')} {fmtDate(b.booked_on, lang, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                  {b.status === 'CONFIRMED'
                    ? <Btn className="mt-3 w-full" onClick={() => { setPick(b); setErr(''); setStep('verify') }} data-testid="recovery-select"><ShieldCheck size={18} />{t('Verify identity & recover pass', 'पहचान जाँचें व पास पाएँ')}</Btn>
                    : <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{t('This booking is cancelled, so its pass cannot be recovered.', 'यह बुकिंग रद्द है, इसलिए इसका प्रवेश पत्र नहीं मिल सकता।')}</p>}
                </Panel>
              ))}
            </>
          )}
        </div>
      )}

      {step === 'verify' && pick && (
        <VerifyStep kind={kind} pick={pick} setErr={setErr} fail={fail}
          onBack={() => { setErr(''); setStep('results') }}
          onVerified={async (v) => {
            setGrant(v); setErr('')
            try { setShown(await recoveryPass(kind, v.grant)); setStep('pass') } catch (x) { fail(x) }
          }} />
      )}

      {step === 'pass' && grant && shown && (
        <PassStep kind={kind} grant={grant} shown={shown} newPass={newPass} setErr={setErr} fail={fail} onDone={reset}
          onReissued={(r) => { setNewPass(r); setShown({ recoverable: true, pass: r.pass, can_reissue: grant.can_reissue }) }} />
      )}
    </div>
  )
}

function VerifyStep({ kind, pick, setErr, fail, onBack, onVerified }) {
  const { t } = useLang()
  const [idChecked, setIdChecked] = useState(false)
  const [idType, setIdType] = useState('AADHAAR')
  const [f, setF] = useState({ coordinator_name: '', member_name: '', city: '', pincode: '' })
  const [busy, setBusy] = useState(false)
  const [miss, setMiss] = useState(null) // { attemptsLeft }
  const filled = Object.values(f).filter((v) => v.trim()).length
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setMiss(null); setErr('') }

  const submit = async (e) => {
    e.preventDefault()
    if (!idChecked || filled < 2 || busy) return
    setBusy(true); setErr(''); setMiss(null)
    try {
      const body = { ref: pick.ref, id_checked: true, id_type: idType }
      for (const [k, v] of Object.entries(f)) if (v.trim()) body[k] = v.trim()
      const r = await recoveryVerify(kind, body)
      if (r.verified) await onVerified(r)
      else setMiss({ attemptsLeft: r.attempts_left })
    } catch (x) { fail(x) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-3">
      <button type="button" onClick={onBack} className="flex min-h-11 items-center gap-1.5 text-sm font-bold text-maroon-800"><ArrowLeft size={16} />{t('Back to results', 'परिणामों पर लौटें')}</button>
      <Panel>
        <div className="flex items-center justify-between gap-3"><div className="font-display text-xl text-maroon-800">{pick.booking_number_masked}</div><StatusBadge status={pick.status} /></div>
        <div className="text-sm font-semibold text-slate-700">{pick.coordinator_name_masked} · {pick.member_count} {t('members', 'सदस्य')}</div>
      </Panel>
      <form onSubmit={submit} className="space-y-4 rounded-2xl border-2 border-gold-300 bg-gold-50/40 p-4 shadow-sm sm:p-5" data-testid="recovery-verify">
        <div>
          <h3 className="flex items-center gap-2 font-display text-lg text-maroon-900"><UserCheck size={20} />{t('Identity verification', 'पहचान सत्यापन')}</h3>
          <p className="mt-1 text-sm text-slate-600">{t('Ask the person for these details. Do not read them out to them. At least two must match the booking.', 'व्यक्ति से ये विवरण पूछें। उन्हें पढ़कर न बताएँ। बुकिंग से कम से कम दो का मिलान होना चाहिए।')}</p>
        </div>
        <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-slate-300 bg-white p-3">
          <input type="checkbox" className="mt-1 size-5 shrink-0 accent-maroon-700" checked={idChecked} onChange={(e) => { setIdChecked(e.target.checked); setErr('') }} data-testid="recovery-idcheck" />
          <span className="text-sm font-semibold text-maroon-950">{t('I have checked a photo ID of the person asking for this pass.', 'मैंने इस पास की माँग करने वाले व्यक्ति का फ़ोटो पहचान पत्र जाँच लिया है।')}</span>
        </label>
        <Field label={t('Photo ID shown', 'दिखाया गया फ़ोटो आईडी')}>
          <select className={inputCls()} value={idType} onChange={(e) => setIdType(e.target.value)}>{ID_TYPES.map(([v, en, hi]) => <option key={v} value={v}>{t(en, hi)}</option>)}</select>
        </Field>
        <Field label={t('Booking holder’s full name', 'बुकिंग करने वाले का पूरा नाम')}><input className={inputCls()} autoComplete="off" value={f.coordinator_name} onChange={set('coordinator_name')} maxLength={100} /></Field>
        <Field label={t('Full name of any one family member', 'परिवार के किसी एक सदस्य का पूरा नाम')}><input className={inputCls()} autoComplete="off" value={f.member_name} onChange={set('member_name')} maxLength={100} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('City', 'शहर')}><input className={inputCls()} autoComplete="off" value={f.city} onChange={set('city')} maxLength={100} /></Field>
          <Field label={t('Pincode', 'पिनकोड')}><input className={inputCls()} inputMode="numeric" autoComplete="off" value={f.pincode} onChange={(e) => { setF((x) => ({ ...x, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })); setMiss(null); setErr('') }} /></Field>
        </div>
        {miss && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700" data-testid="recovery-mismatch">
            <div className="flex items-center gap-2"><X size={18} />{t('The details do not match this booking. Do not show or give the pass.', 'विवरण इस बुकिंग से मेल नहीं खाते। पास न दिखाएँ और न दें।')}</div>
            <div className="mt-1 text-xs font-medium">{t(`Attempts left for this booking: ${miss.attemptsLeft}`, `इस बुकिंग के लिए शेष प्रयास: ${miss.attemptsLeft}`)}</div>
          </div>
        )}
        <Btn type="submit" variant="maroon" className="w-full" disabled={!idChecked || filled < 2 || busy} data-testid="recovery-verify-submit">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <ShieldCheck size={18} />} {busy ? t('Checking…', 'जाँच रहे हैं…') : t('Verify', 'सत्यापित करें')}
        </Btn>
        {(!idChecked || filled < 2) && <p className="text-center text-xs text-slate-500">{t('Tick the ID box and fill in at least two details.', 'आईडी का बॉक्स चुनें और कम से कम दो विवरण भरें।')}</p>}
      </form>
    </div>
  )
}

function PassStep({ kind, grant, shown, newPass, setErr, fail, onDone, onReissued }) {
  const { t, lang } = useLang()
  const p = shown.pass
  const [qr, setQr] = useState('')
  const [busy, setBusy] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [ask, setAsk] = useState(false)
  useEffect(() => {
    let alive = true
    if (shown.recoverable && p.qr_payload) QRCode.toDataURL(p.qr_payload, { width: 560, margin: 2, errorCorrectionLevel: 'M' }).then((u) => alive && setQr(u))
    else setQr('')
    return () => { alive = false }
  }, [shown.recoverable, p.qr_payload])

  const download = async () => {
    setBusy('dl'); setErr('')
    try { await downloadRecoveredPass(kind, grant.grant, p.booking_number) } catch (x) { fail(x) } finally { setBusy('') }
  }
  const downloadLocal = () => { // after a reissue the new pass is only in memory: save the QR we already drew
    const a = document.createElement('a'); a.href = qr; a.download = `mahayagya-pass-${p.booking_number}.png`; a.click()
  }
  const reissue = async () => {
    setBusy('re'); setErr('')
    try { const r = await recoveryReissue(kind, grant.grant); setAsk(false); setConfirm(false); onReissued(r) } catch (x) { fail(x) } finally { setBusy('') }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800 print:hidden"><Check size={18} />{t('Identity verified', 'पहचान सत्यापित')} · {p.booking_number}</div>

      <Panel className="rec-print" data-testid="recovery-pass">
        <div className="text-center">
          <div className="text-xs font-bold uppercase tracking-wider text-maroon-700">{EVENT[lang === 'hi' ? 'nameHi' : 'nameEn']}</div>
          <div className="font-display text-2xl text-maroon-900" data-testid="recovery-booking-number">{p.booking_number}</div>
          <div className="text-sm font-semibold text-slate-700">{p.coordinator_name} · {p.city}</div>
        </div>
        {shown.recoverable && qr && (
          <div className="mx-auto mt-3 w-full max-w-[18rem] rounded-2xl border border-slate-200 bg-white p-2"><img src={qr} alt={t('QR pass', 'QR प्रवेश पत्र')} className="w-full" data-testid="recovery-qr" /></div>
        )}
        {!shown.recoverable && (
          <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" data-testid="recovery-not-recoverable">
            <div className="flex items-center gap-2 font-bold"><AlertTriangle size={18} />{t('The original QR cannot be retrieved', 'मूल QR वापस नहीं मिल सकता')}</div>
            <p className="mt-1">{shown.reason === 'PASS_REVOKED' ? t('The family’s pass was revoked.', 'परिवार का पास रद्द किया जा चुका है।') : t('For security the system keeps only a one-way fingerprint of each QR, not the QR itself, so the existing pass cannot be shown again.', 'सुरक्षा के लिए सिस्टम हर QR का केवल एक तरफ़ा फ़िंगरप्रिंट रखता है, QR स्वयं नहीं, इसलिए मौजूदा पास दोबारा नहीं दिखाया जा सकता।')}</p>
          </div>
        )}
        {newPass && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-center text-xs font-bold text-amber-900 print:hidden" data-testid="recovery-reissued">{t('New pass issued. It is shown only now: download or print it before you close this screen. The old pass no longer works.', 'नया पास जारी हुआ। यह केवल अभी दिखेगा: स्क्रीन बंद करने से पहले डाउनलोड या प्रिंट करें। पुराना पास अब काम नहीं करेगा।')}</p>}
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('Members', 'सदस्य')} ({p.member_count})</dt>
            <dd className="mt-1 space-y-0.5 font-semibold text-slate-800">{p.members.map((m) => <div key={m.member_number}>{m.member_number}. {m.full_name}</div>)}</dd></div>
          <div><dt className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('Sessions & Kund', 'सत्र व कुंड')}</dt>
            <dd className="mt-1 space-y-1 text-slate-800">{p.reservations.map((r) => (
              <div key={r.session_id}><span className="font-semibold">{fmtDate(r.event_date, lang, { day: 'numeric', month: 'short' })} · {slotName(r.slot, t)}</span> <KundTag k={r.kund_number} className="font-bold text-maroon-800" />
                {r.status !== 'CONFIRMED' && <span className="ml-1 text-xs font-bold text-red-600">{t('Cancelled', 'रद्द')}</span>}</div>
            ))}</dd></div>
        </dl>
        {p.expires_at && <p className="mt-3 text-center text-xs text-slate-500">{t('Valid until', 'मान्य')} {fmtDate(String(p.expires_at).slice(0, 10), lang, { day: 'numeric', month: 'short', year: 'numeric' })}</p>}
      </Panel>

      {shown.recoverable && qr && (
        <div className="grid grid-cols-2 gap-2 print:hidden">
          <Btn variant="ghost" className="px-3" onClick={newPass ? downloadLocal : download} disabled={busy === 'dl'} data-testid="recovery-download">{busy === 'dl' ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}{t('Download', 'डाउनलोड')}</Btn>
          <Btn variant="ghost" className="px-3" onClick={() => window.print()} data-testid="recovery-print"><Printer size={18} />{t('Print', 'प्रिंट')}</Btn>
        </div>
      )}

      {!shown.recoverable && (
        <div className="print:hidden">
          {shown.can_reissue ? (
            !ask
              ? <Btn variant="maroon" className="w-full" onClick={() => setAsk(true)} data-testid="recovery-reissue-open"><RefreshCw size={18} />{t('Reissue pass…', 'पास दोबारा जारी करें…')}</Btn>
              : (
                <Panel className="space-y-3 border-amber-300">
                  <p className="text-sm text-slate-700">{t('A new QR will be issued for the SAME booking: same booking number, members and Kund seats. The old QR stops working.', 'उसी बुकिंग के लिए नया QR जारी होगा: वही बुकिंग नंबर, सदस्य और कुंड। पुराना QR काम करना बंद कर देगा।')}</p>
                  <label className="flex min-h-11 items-start gap-3 text-sm font-semibold text-maroon-950"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-maroon-700" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} data-testid="recovery-reissue-confirm" />{t('I understand the old pass will stop working.', 'मैं समझता/समझती हूँ कि पुराना पास बंद हो जाएगा।')}</label>
                  <div className="grid grid-cols-2 gap-2">
                    <Btn variant="ghost" className="px-3" onClick={() => { setAsk(false); setConfirm(false) }}>{t('Cancel', 'रद्द करें')}</Btn>
                    <Btn variant="maroon" className="px-3" disabled={!confirm || busy === 're'} onClick={reissue} data-testid="recovery-reissue-go">{busy === 're' ? <Loader2 size={18} className="animate-spin" /> : <RefreshCw size={18} />}{t('Reissue', 'जारी करें')}</Btn>
                  </div>
                </Panel>
              )
          ) : <p className="rounded-xl bg-slate-50 p-3 text-sm font-semibold text-slate-700">{t('Please ask a supervisor to reissue this pass.', 'कृपया सुपरवाइज़र से यह पास दोबारा जारी करवाएँ।')}</p>}
        </div>
      )}

      <Btn variant="ghost" className="w-full print:hidden" onClick={onDone} data-testid="recovery-done"><Check size={18} />{t('Done: clear this screen', 'पूरा हुआ: स्क्रीन साफ़ करें')}</Btn>
      <style>{'@media print { body * { visibility: hidden !important; } .rec-print, .rec-print * { visibility: visible !important; } .rec-print { position: absolute; left: 0; top: 0; width: 100%; border: 0; box-shadow: none; } }'}</style>
    </div>
  )
}
