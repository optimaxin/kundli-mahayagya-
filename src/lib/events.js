// Content for the three event-day pages (12, 13 and 14 December 2026).
//
// Every user-visible string is a { en, hi } pair, rendered with the app's language switch: `t(x.en, x.hi)`.
// Event details come from the three posters and the organisers' brief. Nothing here is invented: the 13 December
// poster lists no programme, so that page lists none.
//
// `id` is also the route slug (/events/<id>) AND the `event_id` the backend stores, so the event date of an RSVP
// is decided by the server from this id, never typed by the visitor. Keep in sync with backend/app/services/
// event_rsvp_service.py (EVENTS).

export const EVENT_INFO = {
  name: { en: '2151 Kundiya Mrityunjay Maa Pitambara Mahayagya', hi: '2151 कुंडीय मृत्युंजय माँ पीताम्बरा महायज्ञ' },
  // The same title split in two lines, the way the posters set it.
  nameLines: [
    { en: '2151 Kundiya Mrityunjay', hi: '2151 कुंडीय मृत्युंजय' },
    { en: 'Maa Pitambara Mahayagya', hi: 'माँ पीताम्बरा महायज्ञ' },
  ],
  venue: { en: 'Prem JCB Tiraha, Shastripuram, Agra', hi: 'प्रेम जेसीबी तिराहा, शास्त्रीपुरम, आगरा' },
  period: { en: '12–22 December 2026', hi: '12–22 दिसम्बर 2026' },
  organizer: { en: 'Maa Pitambara Yagya Mahotsav Samiti, Agra', hi: 'माँ पीताम्बरा यज्ञ महोत्सव समिति, आगरा' },
  yagyadhish: { en: 'Swami Ramdas Ji Maharaj', hi: 'स्वामी रामदास जी महाराज' },
  blessing: {
    en: 'By the boundless grace of Lord Dattatreya, for the welfare of the whole world in all four ways',
    hi: 'दत्तात्रेय भगवान की असीम अनुकम्पा से चतुर्विध विश्व कल्याणात्मक',
  },
}

export const MANTRAS = {
  ganesha: { en: 'Shri Ganeshaya Namah', hi: 'श्री गणेशाय नमः' },
  pitambara: { en: 'Matri Pitambaraya Namah', hi: 'मातृ पीताम्बराय नमः' },
  gorakhnath: { en: 'Shri Gorakhnath Yogi Namah', hi: 'श्री गोरखनाथ योगी नमः' },
  hamTurant: { en: 'Om Ham Turant Devaya Namah', hi: 'ॐ हं तुरंत देवाय नमः' },
}

export const EVENTS = [
  {
    id: '12-december-2026',
    date: '2026-12-12',
    day: '12',
    month: { en: 'December', hi: 'दिसम्बर' },
    year: '2026',
    weekday: { en: 'Saturday', hi: 'शनिवार' },
    tithi: { en: 'Tithi: Tritiya', hi: 'तिथि-तृतीया' },
    time: { en: 'From 10 AM', hi: 'प्रातः 10 बजे से' },
    title: { en: 'Preliminary Rites', hi: 'प्रारम्भिक अनुष्ठान' },
    // The poster sets the first two on one line; they are separate rites.
    activities: [
      { en: 'Prayashchit Karma (rites of atonement)', hi: 'प्रायश्चित कर्म' },
      { en: 'Dashavidh Snan (ten-fold ritual bath)', hi: 'दशविध स्नान' },
      { en: 'Nandi Mukh Shraddha', hi: 'नान्दी मुख श्राद्ध' },
      { en: 'Collective Upanayan Sanskar (Janeu, the sacred thread)', hi: 'सामूहिक उपनयन संस्कार (जनेऊ)' },
    ],
    card: { en: 'Atonement, ritual bath, Nandi Mukh Shraddha and the collective Janeu ceremony.', hi: 'प्रायश्चित, दशविध स्नान, नान्दी मुख श्राद्ध व सामूहिक जनेऊ संस्कार।' },
  },
  {
    id: '13-december-2026',
    date: '2026-12-13',
    day: '13',
    month: { en: 'December', hi: 'दिसम्बर' },
    year: '2026',
    weekday: { en: 'Sunday', hi: 'रविवार' },
    tithi: { en: 'Tithi: Chaturthi', hi: 'तिथि-चतुर्थी' },
    time: { en: 'From 11 AM', hi: 'प्रातः 11 बजे से' },
    title: { en: 'Mangal Kalash Yatra', hi: 'मंगल कलश यात्रा' },
    subtitle: { en: 'Grand Kalash Shobhayatra by Matri Shakti (the women)', hi: 'मातृ शक्ति विशाल कलश शोभायात्रा' },
    activities: [],
    card: { en: 'The grand Kalash Shobhayatra by Matri Shakti.', hi: 'मातृ शक्ति विशाल कलश शोभायात्रा।' },
  },
  {
    id: '14-december-2026',
    date: '2026-12-14',
    day: '14',
    month: { en: 'December', hi: 'दिसम्बर' },
    year: '2026',
    weekday: { en: 'Monday', hi: 'सोमवार' },
    tithi: { en: 'Tithi: Panchami', hi: 'तिथि-पंचमी' },
    time: { en: 'From 10 AM', hi: 'प्रातः 10 बजे से' },
    title: { en: 'Start of the Yagya', hi: 'यज्ञ आरम्भ' },
    activities: [
      { en: 'Panchang Pujan', hi: 'पंचांग पूजन' },
      { en: 'Mandap Pravesh and Vedi Pujan', hi: 'मण्डप प्रवेश एवं वेदी पूजन' },
      { en: 'Appearance of Agni through Arani Manthan', hi: 'अरणि मंथन द्वारा अग्नि प्राकट्य' },
      { en: 'Start of the daily havan', hi: 'नित्य हवन प्रारम्भ' },
    ],
    card: { en: 'Panchang Pujan, Mandap Pravesh, Arani Manthan and the first daily havan.', hi: 'पंचांग पूजन, मण्डप प्रवेश, अरणि मंथन व नित्य हवन का आरम्भ।' },
  },
]

export const eventById = (id) => EVENTS.find((e) => e.id === id) || null
export const eventPath = (id) => `/events/${id}`
export const otherEvents = (id) => EVENTS.filter((e) => e.id !== id)

// Plain-language date for aria labels and messages: "Saturday, 12 December 2026" / "शनिवार, 12 दिसम्बर 2026".
export const eventDateText = (e, t) => `${t(e.weekday.en, e.weekday.hi)}, ${e.day} ${t(e.month.en, e.month.hi)} ${e.year}`
