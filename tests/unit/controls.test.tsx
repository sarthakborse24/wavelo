import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Modal, Slider, Tabs } from '@/components/ui'
import { SearchInput } from '@/components/ui/SearchInput'

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
})
afterEach(cleanup)
it('uses an accessible range input and emits the requested value', () => {
  const change = vi.fn()
  render(<Slider label="Song position" value={2} max={90} onChange={change} />)
  const slider = screen.getByRole('slider', { name: 'Song position' })
  fireEvent.change(slider, { target: { value: '11' } })
  expect(change).toHaveBeenCalledWith(11)
})
it('exposes chosen tabs and search actions', () => {
  const change = vi.fn()
  render(
    <>
      <Tabs values={['Tracks', 'Artists']} value="Tracks" onChange={change} />
      <SearchInput value="test" onChange={change} />
    </>,
  )
  expect(screen.getByRole('button', { name: 'Tracks' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: 'Artists' }))
  fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
  expect(change.mock.calls).toEqual([['Artists'], ['']])
})
it('labels modal dialogs and closes from the keyboard', () => {
  const close = vi.fn()
  render(
    <Modal title="Edit collection" onClose={close}>
      Edit your collection.
    </Modal>,
  )
  const button = screen.getByRole('button', { name: 'Close dialog', hidden: true })
  expect(button.closest('dialog')?.getAttribute('aria-label')).toBe('Edit collection')
  fireEvent(button.closest('dialog')!, new Event('cancel', { cancelable: true }))
  expect(close).toHaveBeenCalledOnce()
})
