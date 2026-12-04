import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, QrCode } from 'lucide-react'
import Card from '../common/Card'
import Button from '../common/Button'
import Badge from '../common/Badge'
import LoadingSpinner from '../common/LoadingSpinner'
import { useToast } from '../../hooks/useToast'
import { getMyBillboardLink } from '../../services/api/salespersonPortalService'

export default function MySocialBillboardCard({ showOpenBillboard = true }) {
  const { showToast } = useToast()
  const [link, setLink] = useState(null)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setLink(await getMyBillboardLink())
    } catch (err) {
      setLink(null)
      showToast(err.message || 'Unable to load your Billboard link.', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const copy = async () => {
    if (!link?.smsLink) return
    try {
      await navigator.clipboard.writeText(link.smsLink)
      setCopied(true)
      showToast('My link copied.')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      showToast('Unable to copy. Select the link and copy it by hand.', 'error')
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {link?.title || 'My Social Billboard'}
            </h2>
            {link?.code ? <Badge variant="neutral">{link.code}</Badge> : null}
            {link && !link.isActive ? <Badge variant="error">Inactive</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Share this link on your own posts. Buyers who text with your code are locked to you.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-8">
          <LoadingSpinner size={22} />
        </div>
      ) : !link?.smsLink ? (
        <p className="mt-4 text-sm text-[var(--text-secondary)]">
          Your Billboard link is not ready yet. Ask the dealership admin to connect the store text
          number.
        </p>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr]">
          {link.qrCodeUrl ? (
            <img
              src={link.qrCodeUrl}
              alt={`QR for ${link.code}`}
              className="h-28 w-28 rounded-lg border border-[var(--border-default)] bg-white p-1"
            />
          ) : (
            <div className="flex h-28 w-28 items-center justify-center rounded-lg border border-dashed border-[var(--border-default)] text-[var(--text-muted)]">
              <QrCode size={28} />
            </div>
          )}
          <div className="grid content-start gap-2">
            {link.smsBody ? (
              <p className="font-mono text-xs text-[var(--text-muted)]">Text body: {link.smsBody}</p>
            ) : null}
            {link.displayPhone ? (
              <p className="text-sm text-[var(--text-primary)]">Phone: {link.displayPhone}</p>
            ) : null}
            <p className="text-sm text-[var(--text-secondary)]">
              Leads from this link: <span className="font-semibold text-[var(--text-primary)]">{link.leadCount}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={copy}>
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? 'Copied' : 'Copy My Link'}
              </Button>
              {showOpenBillboard ? (
                <Link to="/salesperson/billboard" className="btn btn-primary no-underline">
                  Open car posts
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
