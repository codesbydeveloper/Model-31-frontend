import { useEffect, useState, useSyncExternalStore } from 'react'
import { getLoadingCount, subscribeLoading } from '../../context/loadingStore'

const SHOW_DELAY_MS = 150
const HIDE_DELAY_MS = 250

/**
 * Universal app loader: a slim progress bar fixed to the top of the screen
 * whenever any API request is in flight. It never blocks the page, so it
 * can't look "stuck" — page content shows its own PageLoader underneath.
 */
export default function GlobalLoader() {
  const pending = useSyncExternalStore(subscribeLoading, getLoadingCount, () => 0) > 0
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (pending) {
      const timer = window.setTimeout(() => setVisible(true), SHOW_DELAY_MS)
      return () => window.clearTimeout(timer)
    }
    const timer = window.setTimeout(() => setVisible(false), HIDE_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [pending])

  if (!visible) return null

  return (
    <div
      className="app-global-loader"
      role="progressbar"
      aria-label="Loading"
      aria-busy="true"
    >
      <span className="app-global-loader__bar" />
    </div>
  )
}
