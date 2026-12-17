import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, beforeEach } from 'vitest'
import { ThemeProvider } from '../src/theme/ThemeContext'
import AppearanceSettingsPage from '../src/pages/AppearanceSettingsPage'
import { THEME_MODE_KEY, THEME_ACCENT_KEY } from '../src/theme/themes'

describe('Appearance theme system', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ''
    delete document.documentElement.dataset.theme
    delete document.documentElement.dataset.accent
  })

  it('supports independent mode and accent combinations including dark + accent', () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <AppearanceSettingsPage />
        </MemoryRouter>
      </ThemeProvider>
    )

    expect(document.documentElement.dataset.theme).toBe('light')
    expect(document.documentElement.dataset.accent).toBe('blue')
    expect(document.documentElement.classList.contains('dark')).toBe(false)

    // Switch to dark mode
    fireEvent.click(screen.getByRole('radio', { name: /深色模式/ }))
    expect(localStorage.getItem(THEME_MODE_KEY)).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    // Combine dark mode + rose accent
    fireEvent.click(screen.getByRole('radio', { name: /玫瑰红/ }))
    expect(localStorage.getItem(THEME_ACCENT_KEY)).toBe('rose')
    expect(document.documentElement.dataset.accent).toBe('rose')
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    // Switch back to system
    fireEvent.click(screen.getByRole('radio', { name: /跟随系统/ }))
    expect(localStorage.getItem(THEME_MODE_KEY)).toBe('system')
  })
})
