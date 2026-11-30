import { useCallback, useEffect, useState } from 'react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import DataTable from '../../components/common/DataTable'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import ConfirmModal from '../../components/common/ConfirmModal'
import Modal from '../../components/common/Modal'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import { useToast } from '../../hooks/useToast'
import { useAuth } from '../../hooks/useAuth'
import securityService, { canManageSecurity } from '../../services/api/securityService'

function formatMoney(value) {
  if (value == null || Number.isNaN(Number(value))) return '—'
  return Number(value).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  })
}

function priceDifference(current, uploaded) {
  if (current == null || uploaded == null) return '—'
  const gap = Number(uploaded) - Number(current)
  const money = formatMoney(Math.abs(gap))
  if (gap < 0) return `${money} below`
  if (gap > 0) return `${money} above`
  return 'Same price'
}

export default function PriceApprovalPage() {
  const { showToast } = useToast()
  const { user } = useAuth()
  const canApprove = canManageSecurity(user?.role)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState(null)
  const [approveOpen, setApproveOpen] = useState(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectionNote, setRejectionNote] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const held = await securityService.getQuarantine()
      setRows(
        held
          .filter((row) => row.reasons.some((reason) => reason.toLowerCase().includes('price')))
          .map((row) => ({
            ...row,
            currentPrice: row.activePrice,
            uploadedPrice: row.price,
            difference: priceDifference(row.activePrice, row.price),
            reason: row.detail || 'The uploaded price is unusually low and cannot go live until a manager approves it.',
            submittedAt: row.heldAt,
          })),
      )
    } catch (err) {
      setRows([])
      showToast(err.message || 'Unable to load price approvals.', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const closeReview = () => {
    setSelected(null)
    setApproveOpen(false)
    setRejectOpen(false)
    setRejectionNote('')
  }

  const approveSelected = async () => {
    if (!selected || busy) return
    setBusy(true)
    try {
      const message = await securityService.approveQuarantine(selected.id)
      setRows((current) => current.filter((row) => row.id !== selected.id))
      closeReview()
      showToast(message)
    } catch (err) {
      showToast(err.message || 'Unable to approve this price.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const rejectSelected = async () => {
    if (!selected || busy || !rejectionNote.trim()) return
    setBusy(true)
    try {
      const message = await securityService.rejectQuarantine(selected.id, rejectionNote.trim())
      setRows((current) => current.filter((row) => row.id !== selected.id))
      closeReview()
      showToast(message)
    } catch (err) {
      showToast(err.message || 'Unable to reject this price.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <Breadcrumbs />
      <PageHeader
        title="Price Approval"
        description="Review suspicious low uploaded prices before they can become live."
      />

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)] pb-4">
          <p className="text-sm text-[var(--text-secondary)]">
            {rows.length} price change{rows.length === 1 ? '' : 's'} awaiting manager approval
          </p>
          <Badge variant="pending">Price changes are not live</Badge>
        </div>
        {loading ? (
          <div className="flex justify-center py-16">
            <LoadingSpinner size={28} />
          </div>
        ) : (
        <DataTable
          rows={rows}
          emptyTitle="No suspicious price changes are awaiting approval."
          emptyDescription="Suspicious low uploaded prices will appear here before they become live."
          columns={[
            { key: 'stockNumber', label: 'Stock #' },
            { key: 'vehicle', label: 'Vehicle' },
            {
              key: 'currentPrice',
              label: 'Current active price',
              render: (row) => formatMoney(row.currentPrice),
            },
            {
              key: 'uploadedPrice',
              label: 'Uploaded price',
              render: (row) => formatMoney(row.uploadedPrice),
            },
            {
              key: 'difference',
              label: 'Difference',
              render: (row) => <Badge variant="error">{row.difference}</Badge>,
            },
            { key: 'source', label: 'Source' },
            { key: 'submittedAt', label: 'Submitted at' },
            {
              key: 'actions',
              label: 'Actions',
              render: (row) => <Button size="sm" onClick={() => setSelected(row)}>Review</Button>,
            },
          ]}
        />
        )}
      </Card>

      <Modal
        open={Boolean(selected) && !approveOpen && !rejectOpen}
        onClose={closeReview}
        title="Review price change"
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <p><span className="text-[var(--text-secondary)]">Vehicle:</span> {selected.vehicle}</p>
              <p><span className="text-[var(--text-secondary)]">Stock #:</span> {selected.stockNumber}</p>
              <p><span className="text-[var(--text-secondary)]">Current active price:</span> {formatMoney(selected.currentPrice)}</p>
              <p><span className="text-[var(--text-secondary)]">Uploaded price:</span> {formatMoney(selected.uploadedPrice)}</p>
              <p><span className="text-[var(--text-secondary)]">Source:</span> {selected.source}</p>
              <p><span className="text-[var(--text-secondary)]">Submitted at:</span> {selected.submittedAt}</p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-muted)] p-3">
              <p className="mb-1 font-medium">Why this needs approval</p>
              <p className="text-[var(--text-secondary)]">{selected.reason}</p>
            </div>
            {canApprove ? (
              <>
                <p className="text-xs text-[var(--text-muted)]">
                  The uploaded price will remain inactive until an authorized manager approves it.
                </p>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="secondary" onClick={() => setRejectOpen(true)}>Reject price</Button>
                  <Button onClick={() => setApproveOpen(true)}>Approve price</Button>
                </div>
              </>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">
                Read-only access. A dealership manager or admin must approve or reject this price.
              </p>
            )}
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={approveOpen}
        onClose={() => setApproveOpen(false)}
        onConfirm={approveSelected}
        loading={busy}
        title="Approve uploaded price?"
        message="This will authorize the uploaded price to replace the current active price."
        confirmLabel="Approve price"
      />

      <Modal open={rejectOpen} onClose={() => setRejectOpen(false)} title="Reject uploaded price">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (!rejectionNote.trim() || busy) return
            void rejectSelected()
          }}
        >
          <label className="mb-1.5 block text-sm font-medium" htmlFor="price-rejection-note">
            Rejection note
          </label>
          <textarea
            id="price-rejection-note"
            className="input-field min-h-24"
            value={rejectionNote}
            onChange={(event) => setRejectionNote(event.target.value)}
            placeholder="Explain why the uploaded price cannot be approved"
            required
          />
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRejectOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={!rejectionNote.trim() || busy}>
              {busy ? 'Rejecting...' : 'Reject price'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
