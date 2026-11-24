import { Component, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button, EmptyState } from '@/components/ui'

export function NotFound() {
  return (
    <EmptyState
      title="This page is off the record"
      description="The address may have changed or the item was removed."
    >
      <Link className="button button-primary" to="/">
        Back to Home
      </Link>
    </EmptyState>
  )
}
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <EmptyState title="Something interrupted the music" description="Reload this page to try again.">
        <Button onClick={() => window.location.reload()}>Reload</Button>
        <a className="link-button" href="/">
          Back to Home
        </a>
      </EmptyState>
    )
  }
}
