import { cn } from '../../utils/cn'

/**
 * Universal loader for the whole app.
 *
 * - Small sizes (< 28px): compact inline spinner for buttons and tight spots.
 * - Large sizes (>= 28px): full branded page loader — Model 31 mark inside a
 *   spinning ring, a label, and an animated progress bar. Every page that
 *   already renders <LoadingSpinner size={28|32} /> gets this automatically.
 */
const PAGE_LOADER_MIN_SIZE = 28

export default function LoadingSpinner({
  size = 24,
  className = '',
  label = 'Loading',
  text,
}) {
  if (size >= PAGE_LOADER_MIN_SIZE) {
    const visualSize = Math.max(56, size * 2)
    const markSize = Math.round(visualSize * 0.62)
    const displayText = text || (label && label !== 'Loading' ? label : 'Loading…')

    return (
      <div role="status" aria-label={label} className={cn('app-loader', className)}>
        <div
          className="app-loader__visual"
          style={{ width: visualSize, height: visualSize }}
          aria-hidden="true"
        >
          <span className="app-loader__ring" />
          <span
            className="app-loader__mark"
            style={{
              width: markSize,
              height: markSize,
              fontSize: Math.max(13, Math.round(markSize * 0.36)),
            }}
          >
            31
          </span>
        </div>
        <p className="app-loader__text" aria-hidden="true">
          {displayText}
        </p>
        <div className="app-loader__track" aria-hidden="true">
          <span className="app-loader__bar" />
        </div>
      </div>
    )
  }

  return (
    <span
      role="status"
      aria-label={label}
      className={cn('inline-flex items-center justify-center', className)}
    >
      <span className="app-loader__spinner" style={{ width: size, height: size }} />
      <span className="sr-only">{label}</span>
    </span>
  )
}
