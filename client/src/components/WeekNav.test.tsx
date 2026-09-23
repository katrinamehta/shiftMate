import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { WeekNav } from './WeekNav'

function renderNav(shownWeek: string | undefined) {
  const user = userEvent.setup()
  const onNavigate = vi.fn()
  render(<WeekNav shownWeek={shownWeek} onNavigate={onNavigate} />)
  return { user, onNavigate }
}

describe('WeekNav', () => {
  it('shows the week heading and enables Prev/Next once a week is loaded', () => {
    renderNav('2026-09-21')

    expect(screen.getByRole('heading', { name: 'Week of Sep 21' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '‹ Prev week' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Next week ›' })).toBeEnabled()
  })

  it('disables Prev/Next while no week has loaded yet, but not This week', () => {
    renderNav(undefined)

    expect(screen.getByRole('button', { name: '‹ Prev week' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next week ›' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'This week' })).toBeEnabled()
  })

  it('navigates a week back and forward from the shown week', async () => {
    const { user, onNavigate } = renderNav('2026-09-21')

    await user.click(screen.getByRole('button', { name: '‹ Prev week' }))
    expect(onNavigate).toHaveBeenLastCalledWith('2026-09-14')

    await user.click(screen.getByRole('button', { name: 'Next week ›' }))
    expect(onNavigate).toHaveBeenLastCalledWith('2026-09-28')
  })

  it('navigates to the current week with undefined, not a computed date', async () => {
    const { user, onNavigate } = renderNav('2026-09-21')

    await user.click(screen.getByRole('button', { name: 'This week' }))

    expect(onNavigate).toHaveBeenCalledWith(undefined)
  })
})
