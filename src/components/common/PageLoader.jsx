import LoadingSpinner from './LoadingSpinner'
import { cn } from '../../utils/cn'

/**
 * Full-section page loader. Use this for a page's main loading state so the
 * loader sits properly in the middle of the content area instead of a bare
 * spinner floating on an empty page.
 */
export default function PageLoader({
  label = 'Loading…',
  className = '',
  minHeight = '55vh',
}) {
  return (
    <div
      className={cn('flex items-center justify-center', className)}
      style={{ minHeight }}
    >
      <LoadingSpinner size={32} label={label} />
    </div>
  )
}
