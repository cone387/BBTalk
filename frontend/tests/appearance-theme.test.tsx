import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, beforeEach } from 'vitest'
import { ThemeProvider } from '../src/theme/ThemeContext'
import AppearanceSettingsPage from '../src/pages/AppearanceSettingsPage'
import { THEME_STORAGE_KEY } from '../src/theme/themes'

describe('Appearance theme system', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ''
    delete document.documentElement.dataset.theme
  })

  it('switches between dark, accent themes, and system preference', () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <AppearanceSettingsPage />
        </MemoryRouter>
      </ThemeProvider>
    )

    // Defaults to system -> light in jsdom
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)

    // Switch to dark theme
    fireEvent.click(screen.getByRole('radio', { name: /深色/ }))
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    // Switch to rose theme
    fireEvent.click(screen.getByRole('radio', { name: /玫瑰红/ }))
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('rose')
    expect(document.documentElement.dataset.theme).toBe('rose')
    expect(document.documentElement.classList.contains('dark')).toBe(false)

    // Switch back to system
    fireEvent.click(screen.getByRole('radio', { name: /跟随系统/ }))
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('system')
  })
})
