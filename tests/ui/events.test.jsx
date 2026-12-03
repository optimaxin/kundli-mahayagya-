import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { openApp, EVENT_PATHS } from './helpers.jsx'

vi.mock('../../src/lib/db.js', async (orig) => ({ ...(await orig()), submitEventRsvp: vi.fn() }))
import { submitEventRsvp, ApiError } from '../../src/lib/db.js'

beforeEach(() => { submitEventRsvp.mockReset(); submitEventRsvp.mockResolvedValue({ received: true }) })

const text = (el) => (el.textContent || '').replace(/\s+/g, ' ')
const VENUE_HI = 'प्रेम जेसीबी तिराहा, शास्त्रीपुरम, आगरा'

async function fillYes(user, { name = 'सीता देवी', mobile = '9876543210', age = '38' } = {}) {
  await user.click(await screen.findByTestId('rsvp-yes'))
  await user.type(screen.getByLabelText('पूरा नाम'), name)
  await user.type(screen.getByLabelText('मोबाइल नंबर'), mobile)
  await user.type(screen.getByLabelText('आयु'), age)
}

describe('three event routes', () => {
  it.each([
    ['/events/12-december-2026', 'प्रारम्भिक अनुष्ठान', 'प्रातः 10 बजे से', 'शनिवार'],
    ['/events/13-december-2026', 'मंगल कलश यात्रा', 'प्रातः 11 बजे से', 'रविवार'],
    ['/events/14-december-2026', 'यज्ञ आरम्भ', 'प्रातः 10 बजे से', 'सोमवार'],
  ])('%s renders its own title, time and weekday (Hindi)', async (path, title, time, weekday) => {
    openApp(path)
    expect((await screen.findAllByText(title)).length).toBeGreaterThan(0)
    expect(text(document.body)).toContain(time)
    expect(text(document.body)).toContain(weekday)
  })

  it('12 Dec lists the four rites', async () => {
    openApp(EVENT_PATHS[0])
    await screen.findAllByText('प्रारम्भिक अनुष्ठान')
    for (const a of ['प्रायश्चित कर्म', 'दशविध स्नान', 'नान्दी मुख श्राद्ध', 'सामूहिक उपनयन संस्कार (जनेऊ)']) expect(text(document.body)).toContain(a)
  })
  it('14 Dec lists the four ceremonies', async () => {
    openApp(EVENT_PATHS[2])
    await screen.findAllByText('यज्ञ आरम्भ')
    for (const a of ['पंचांग पूजन', 'मण्डप प्रवेश एवं वेदी पूजन', 'अरणि मंथन द्वारा अग्नि प्राकट्य', 'नित्य हवन प्रारम्भ']) expect(text(document.body)).toContain(a)
  })
  it('13 Dec shows the Matri Shakti subtitle and none of the other days rites', async () => {
    openApp(EVENT_PATHS[1])
    expect(text(await screen.findByTestId('event-subtitle'))).toContain('मातृ शक्ति विशाल कलश शोभायात्रा')
    expect(text(document.body)).not.toContain('दशविध स्नान')
    expect(text(document.body)).not.toContain('पंचांग पूजन')
  })

  it.each(EVENT_PATHS)('%s shows the shared event information', async (path) => {
    openApp(path)
    const facts = text(await screen.findByTestId('event-facts'))
    for (const v of ['2151 कुंडीय मृत्युंजय माँ पीताम्बरा महायज्ञ', VENUE_HI, '12–22 दिसम्बर 2026', 'माँ पीताम्बरा यज्ञ महोत्सव समिति, आगरा']) expect(facts).toContain(v)
  })

  it('unknown event day shows the not-found page', async () => {
    openApp('/events/15-december-2026')
    expect(await screen.findByTestId('event-not-found')).toBeTruthy()
  })
})

describe('language', () => {
  it('shows English when the language is English, with the same facts', async () => {
    openApp(EVENT_PATHS[0], 'en')
    const facts = text(await screen.findByTestId('event-facts'))
    expect(facts).toContain('Prem JCB Tiraha, Shastripuram, Agra')
    expect(facts).toContain('Maa Pitambara Yagya Mahotsav Samiti, Agra')
    expect(screen.getByText('Will you be able to attend this event?')).toBeTruthy()
    expect(text(screen.getByTestId('rsvp-yes'))).toContain('Yes, certainly! I will attend.')
  })
  it('the Hindi RSVP wording is exactly the brief', async () => {
    openApp(EVENT_PATHS[2])
    expect(await screen.findByText('क्या आप इस कार्यक्रम में उपस्थित हो पाएंगे?')).toBeTruthy()
    expect(screen.getByText('कृपया अपनी उपस्थिति की पुष्टि करें।')).toBeTruthy()
    expect(text(screen.getByTestId('rsvp-yes'))).toContain('हाँ, अवश्य! मैं उपस्थित रहूँगा/रहूँगी।')
    expect(text(screen.getByTestId('rsvp-no'))).toContain('नहीं, मैं उपस्थित नहीं हो पाऊँगा/पाऊँगी।')
  })
})

describe('RSVP: YES', () => {
  it('the form is hidden until YES is chosen, then asks name, mobile and age only (no date field)', async () => {
    const user = userEvent.setup()
    openApp(EVENT_PATHS[1])
    await screen.findByTestId('rsvp-yes')
    expect(screen.queryByTestId('rsvp-form')).toBeNull()
    await user.click(screen.getByTestId('rsvp-yes'))
    const form = screen.getByTestId('rsvp-form')
    expect(within(form).getByLabelText('पूरा नाम')).toBeTruthy()
    expect(within(form).getByLabelText('मोबाइल नंबर')).toBeTruthy()
    expect(within(form).getByLabelText('आयु')).toBeTruthy()
    expect(form.querySelector('input[type=date], input[name=date], input[name=event_date]')).toBeNull()
    expect(form.querySelector('input[name=members]')).toBeNull() // no head-count question
    expect(form.querySelectorAll('input')).toHaveLength(3)
  })

  it('shows validation messages and sends nothing for an empty or invalid form', async () => {
    const user = userEvent.setup()
    openApp(EVENT_PATHS[1])
    await user.click(await screen.findByTestId('rsvp-yes'))
    await user.click(screen.getByTestId('rsvp-submit'))
    expect(screen.getByText('कृपया अपना पूरा नाम लिखें।')).toBeTruthy()
    expect(screen.getByText('कृपया अपना मोबाइल नंबर लिखें।')).toBeTruthy()
    expect(screen.getByText('कृपया अपनी आयु लिखें।')).toBeTruthy()
    await user.type(screen.getByLabelText('पूरा नाम'), 'रमेश शर्मा')
    await user.type(screen.getByLabelText('मोबाइल नंबर'), '12345')
    await user.type(screen.getByLabelText('आयु'), '200')
    await user.click(screen.getByTestId('rsvp-submit'))
    expect(screen.getByText(/सही 10 अंकों/)).toBeTruthy()
    expect(screen.getByText('आयु 1 से 110 के बीच की संख्या होनी चाहिए।')).toBeTruthy()
    expect(submitEventRsvp).not.toHaveBeenCalled()
  })

  it('submits for THIS page event id with a normalised mobile, then shows the thank-you', async () => {
    const user = userEvent.setup()
    openApp(EVENT_PATHS[2])
    await fillYes(user, { name: 'रमेश शर्मा', mobile: '+91 98765 43210', age: '४५' })
    await user.click(screen.getByTestId('rsvp-submit'))
    expect(text(await screen.findByTestId('rsvp-done'))).toContain('धन्यवाद, रमेश जी!')
    expect(submitEventRsvp).toHaveBeenCalledTimes(1)
    const [payload, key] = submitEventRsvp.mock.calls[0]
    expect(payload).toMatchObject({ eventId: '14-december-2026', response: 'YES', name: 'रमेश शर्मा', mobile: '9876543210', age: 45 })
    expect(payload).not.toHaveProperty('eventDate')
    expect(typeof key).toBe('string')
    expect(key.length).toBeGreaterThanOrEqual(8)
  })

  it('shows the loading state, ignores a double click, and sends one request', async () => {
    const user = userEvent.setup()
    let release
    submitEventRsvp.mockImplementation(() => new Promise((r) => { release = r }))
    openApp(EVENT_PATHS[0])
    await fillYes(user)
    await user.dblClick(screen.getByTestId('rsvp-submit'))
    expect(screen.getByTestId('rsvp-submit').disabled).toBe(true)
    expect(screen.getByTestId('rsvp-submit').getAttribute('aria-busy')).toBe('true')
    expect(submitEventRsvp).toHaveBeenCalledTimes(1)
    release({ received: true })
    await screen.findByTestId('rsvp-done')
  })

  it('keeps the form and a message when the server refuses; the retry reuses the same key', async () => {
    const user = userEvent.setup()
    submitEventRsvp.mockRejectedValueOnce(new ApiError(503, 'SERVICE_UNAVAILABLE', 'busy'))
    openApp(EVENT_PATHS[0])
    await fillYes(user)
    await user.click(screen.getByTestId('rsvp-submit'))
    expect(text(await screen.findByTestId('rsvp-error'))).toContain('सिस्टम व्यस्त है')
    expect(screen.getByLabelText('पूरा नाम').value).toBe('सीता देवी')
    await user.click(screen.getByTestId('rsvp-submit'))
    await screen.findByTestId('rsvp-done')
    expect(submitEventRsvp).toHaveBeenCalledTimes(2)
    expect(submitEventRsvp.mock.calls[1][1]).toBe(submitEventRsvp.mock.calls[0][1])
  })

  it('a device that already answered is told so instead of seeing the form again', async () => {
    const user = userEvent.setup()
    const first = openApp(EVENT_PATHS[0])
    await fillYes(user)
    await user.click(screen.getByTestId('rsvp-submit'))
    await screen.findByTestId('rsvp-done')
    first.unmount()
    openApp(EVENT_PATHS[0])
    expect(await screen.findByTestId('rsvp-answered')).toBeTruthy()
    expect(screen.queryByTestId('rsvp-form')).toBeNull()
  })
})

describe('RSVP: NO', () => {
  it('shows no form, only the polite Hindi message and a home button, and records a bare NO', async () => {
    const user = userEvent.setup()
    openApp(EVENT_PATHS[1])
    await user.click(await screen.findByTestId('rsvp-no'))
    const box = await screen.findByTestId('rsvp-declined')
    expect(screen.queryByTestId('rsvp-form')).toBeNull()
    expect(text(box)).toContain('कोई बात नहीं! आपकी सूचना के लिए धन्यवाद। माँ पीताम्बरा का आशीर्वाद आप और आपके परिवार पर सदैव बना रहे। जय माँ पीताम्बरा!')
    expect(within(box).getByTestId('rsvp-home').getAttribute('href')).toBe('/')
    await waitFor(() => expect(submitEventRsvp).toHaveBeenCalledTimes(1))
    expect(submitEventRsvp.mock.calls[0][0]).toEqual({ eventId: '13-december-2026', response: 'NO' })
  })
  it('English message', async () => {
    const user = userEvent.setup()
    openApp(EVENT_PATHS[0], 'en')
    await user.click(await screen.findByTestId('rsvp-no'))
    expect(text(await screen.findByTestId('rsvp-declined'))).toContain("That's absolutely fine! Thank you for letting us know.")
  })
  it('still shows the polite message if recording fails, and offers a retry', async () => {
    const user = userEvent.setup()
    submitEventRsvp.mockRejectedValue(new ApiError(0, 'NETWORK', 'offline'))
    openApp(EVENT_PATHS[0])
    await user.click(await screen.findByTestId('rsvp-no'))
    const box = await screen.findByTestId('rsvp-declined')
    await waitFor(() => expect(text(box)).toContain('पुनः प्रयास करें'))
    expect(text(box)).toContain('कोई बात नहीं!')
  })
})

describe('homepage', () => {
  it('has three event cards linking to the three pages (Hindi)', async () => {
    openApp('/')
    const section = await screen.findByRole('region', { name: 'महायज्ञ के कार्यक्रम' })
    const hrefs = within(section).getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(EVENT_PATHS)
    for (const t of ['प्रारम्भिक अनुष्ठान', 'मंगल कलश यात्रा', 'यज्ञ आरम्भ']) expect(text(section)).toContain(t)
  })
  it('English cards', async () => {
    openApp('/', 'en')
    const section = await screen.findByRole('region', { name: 'Mahayagya Events' })
    expect(within(section).getAllByRole('link')).toHaveLength(3)
    for (const t of ['Preliminary Rites', 'Mangal Kalash Yatra', 'Start of the Yagya']) expect(text(section)).toContain(t)
  })
})
