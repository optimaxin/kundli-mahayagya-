// jsdom lacks a few browser APIs the site uses for animation and scrolling.
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

class IO { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }
globalThis.IntersectionObserver ??= IO
globalThis.ResizeObserver ??= IO
window.scrollTo = vi.fn()
window.matchMedia ??= (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })

afterEach(() => { cleanup(); localStorage.clear(); document.documentElement.lang = '' })
