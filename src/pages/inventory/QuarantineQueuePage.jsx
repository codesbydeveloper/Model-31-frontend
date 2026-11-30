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
import { formatMoney } from '../../services/api/inventoryManagerService'
import securityService, { canManageSecurity } from '../../services/api/securityService'

function reasonVariant(reason) {
  return reason === 'Duplicate VIN' ? 'pending' : 'error'
}

export default function QuarantineQueuePage() {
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
      setRows(await securityService.getQuarantine())
    } catch (err) {
      setRows([])
      showToast(err.message || 'Unable to load the quarantine queue.', 'error')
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
      showToast(err.message || 'Unable to approve this row.', 'error')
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
      showToast(err.message || 'Unable to reject this row.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <Breadcrumbs />
      <PageHeader
        title="Quarantine Queue"
        description="Review inventory rows held before they can enter live inventory."
      />

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)] pb-4">
          <p className="text-sm text-[var(--text-secondary)]">
            {rows.length} row{rows.length === 1 ? '' : 's'} awaiting manager review
          </p>
          <Badge variant="pending">Manager approval required</Badge>
        </div>
        {loading ? (
          <div className="flex justify-center py-16">
            <LoadingSpinner size={28} />
          </div>
        ) : (
        <DataTable
          rows={rows}
          emptyTitle="No inventory rows are awaiting review."
          emptyDescription="New rejected or suspicious uploads will appear here."
          columns={[
            { key: 'stockNumber', label: 'Stock #' },
            { key: 'vehicle', label: 'Vehicle' },
            {
              key: 'vin',
              label: 'VIN',
              render: (row) => <span className="font-mono text-xs">{row.vin}</span>,
            },
            { key: 'price', label: 'Uploaded price', render: (row) => (row.price == null ? '—' : formatMoney(row.price)) },
            {
              key: 'reasons',
              label: 'Held because',
              render: (row) => (
                <div className="flex flex-wrap gap-1">
                  {(row.reasons.length ? row.reasons : ['Held for review']).map((reason) => (
                    <Badge key={reason} variant={reasonVariant(reason)}>{reason}</Badge>
                  ))}
                </div>
              ),
            },
            { key: 'source', label: 'Source' },
            { key: 'heldAt', label: 'Held at' },
            {
              key: 'actions',
              label: 'Actions',
              render: (row) => (
                <Button size="sm" onClick={() => setSelected(row)}>
                  Review
                </Button>
              ),
            },
          ]}
        />
        )}
      </Card>

      <Modal
        open={Boolean(selected) && !approveOpen && !rejectOpen}
        onClose={closeReview}
        title="Review held inventory row"
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <p><span className="text-[var(--text-secondary)]">Vehicle:</span> {selected.vehicle}</p>
              <p><span className="text-[var(--text-secondary)]">Stock #:</span> {selected.stockNumber}</p>
              <p><span className="text-[var(--text-secondary)]">VIN:</span> <span className="font-mono text-xs">{selected.vin}</span></p>
              <p><span className="text-[var(--text-secondary)]">Uploaded price:</span> {formatMoney(selected.price)}</p>
              <p><span className="text-[var(--text-secondary)]">Source:</span> {selected.source}</p>
              <p><span className="text-[var(--text-secondary)]">Held at:</span> {selected.heldAt}</p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-muted)] p-3">
              <p className="mb-2 font-medium">Hold reason</p>
              <div className="mb-2 flex flex-wrap gap-1">
                {(selected.reasons.length ? selected.reasons : ['Held for review']).map((reason) => (
                  <Badge key={reason} variant={reasonVariant(reason)}>{reason}</Badge>
                ))}
              </div>
              <p className="text-[var(--text-secondary)]">{selected.detail}</p>
            </div>
            {canApprove ? (
              <>
                <p className="text-xs text-[var(--text-muted)]">
                  Approving makes this row eligible for inventory processing. Rejecting keeps it out of live inventory.
                </p>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="secondary" onClick={() => setRejectOpen(true)}>Reject row</Button>
                  <Button onClick={() => setApproveOpen(true)}>Approve row</Button>
                </div>
              </>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">
                Read-only access. A dealership manager or admin must approve or reject this row.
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
        title="Approve inventory row?"
        message="This will allow the row to continue into inventory processing."
        confirmLabel="Approve row"
      />

      <Modal open={rejectOpen} onClose={() => setRejectOpen(false)} title="Reject inventory row">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (!rejectionNote.trim() || busy) return
            void rejectSelected()
          }}
        >
          <label className="mb-1.5 block text-sm font-medium" htmlFor="quarantine-rejection-note">
            Rejection note
          </label>
          <textarea
            id="quarantine-rejection-note"
            className="input-field min-h-24"
            value={rejectionNote}
            onChange={(event) => setRejectionNote(event.target.value)}
            placeholder="Explain why this row should remain rejected"
            required
          />
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRejectOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!rejectionNote.trim() || busy}>
              {busy ? 'Rejecting...' : 'Reject row'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
