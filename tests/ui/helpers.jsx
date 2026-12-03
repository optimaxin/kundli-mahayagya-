import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LangProvider } from '../../src/lib/lang.jsx'
import App from '../../src/App.jsx'

// Open the real app at `path` in `lang` ('hi' | 'en').
export function openApp(path, lang = 'hi') {
  localStorage.setItem('km_lang2', lang)
  return render(<MemoryRouter initialEntries={[path]}><LangProvider><App /></LangProvider></MemoryRouter>)
}
export const EVENT_PATHS = ['/events/12-december-2026', '/events/13-december-2026', '/events/14-december-2026']
