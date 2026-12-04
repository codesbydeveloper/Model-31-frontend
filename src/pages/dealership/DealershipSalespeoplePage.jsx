import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, QrCode, Users } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import StatusBadge from '../../components/common/StatusBadge'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import EmptyState from '../../components/ui/EmptyState'
import DataTable from '../../components/common/DataTable'
import { useToast } from '../../hooks/useToast'
import dealershipBillboardRepService from '../../services/api/dealershipBillboardRepService'

function LinkActions({ row, copiedKey, onCopy }) {
  const copyKey = `link-${row.id}`
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="secondary"
        disabled={!row.smsLink}
        onClick={() => onCopy(row.smsLink, copyKey)}
      >
        {copiedKey === copyKey ? <Check size={14} /> : <Copy size={14} />}
        {copiedKey === copyKey ? 'Copied' : 'Copy Link'}
      </Button>
      {row.qrCodeUrl ? (
        <a
          href={row.qrCodeUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-14 w-14 items-center justify-center overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-default)] bg-white"
          title={`QR for ${row.code}`}
        >
          <img src={row.qrCodeUrl} alt={`QR ${row.code}`} className="h-full w-full object-contain" />
        </a>
      ) : (
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-[var(--radius-md)] border border-dashed border-[var(--border-default)] text-[var(--text-muted)]">
          <QrCode size={18} />
        </span>
      )}
    </div>
  )
}

export default function DealershipSalespeoplePage() {
  const { showToast } = useToast()
  const [dealer, setDealer] = useState(null)
  const [reps, setReps] = useState([])
  const [displayPhone, setDisplayPhone] = useState('')
  const [loading, setLoading] = useState(true)
  const [togglingId, setTogglingId] = useState('')
  const [copiedKey, setCopiedKey] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await dealershipBillboardRepService.getBillboardReps()
      setDealer(result.dealer)
      setReps(result.reps)
      setDisplayPhone(result.displayPhone || result.phone || '')
    } catch (err) {
      setDealer(null)
      setReps([])
      setDisplayPhone('')
      showToast(err.message || 'Unable to load Billboard links.', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const copy = async (text, key) => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      showToast('Link copied.')
      window.setTimeout(() => setCopiedKey(''), 2000)
    } catch {
      showToast('Unable to copy. Select the link and copy it by hand.', 'error')
    }
  }

  const toggleActive = async (row, nextActive) => {
    if (!row.salespersonId) return
    setTogglingId(row.id)
    try {
      const result = await dealershipBillboardRepService.setBillboardRepActive(
        row.salespersonId,
        nextActive,
      )
      if (result.dealer) setDealer(result.dealer)
      if (result.reps?.length) {
        setReps(result.reps.filter((item) => item.code !== 'DEALER'))
      } else {
        setReps((current) =>
          current.map((item) =>
            item.id === row.id ? { ...item, isActive: nextActive } : item,
          ),
        )
      }
      showToast(result.message)
    } catch (err) {
      showToast(err.message || 'Unable to update active status.', 'error')
    } finally {
      setTogglingId('')
    }
  }

  const columns = [
    { key: 'name', label: 'Name' },
    {
      key: 'code',
      label: 'Code',
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
          {row.code}
        </span>
      ),
    },
    {
      key: 'link',
      label: 'Link / QR',
      render: (row) => (
        <LinkActions row={row} copiedKey={copiedKey} onCopy={copy} />
      ),
    },
    {
      key: 'leadCount',
      label: 'Leads',
      className: 'text-center',
      cellClassName: 'text-center',
      render: (row) => row.leadCount,
    },
    {
      key: 'isActive',
      label: 'Active',
      render: (row) => (
        <div className="flex items-center gap-2">
          <StatusBadge status={row.isActive ? 'ACTIVE' : 'INACTIVE'} />
          <button
            type="button"
            role="switch"
            aria-checked={row.isActive}
            disabled={togglingId === row.id}
            onClick={() => void toggleActive(row, !row.isActive)}
            className={`relative h-6 w-11 rounded-full transition ${
              row.isActive ? 'bg-[var(--status-ready)]' : 'bg-[var(--border-strong)]'
            } disabled:opacity-50`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
                row.isActive ? 'left-5' : 'left-0.5'
              }`}
            />
          </button>
        </div>
      ),
    },
  ]

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <LoadingSpinner label="Loading Billboard links…" />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      <Breadcrumbs />
      <PageHeader
        title="Salespeople"
        description="Each salesperson gets their own Billboard code and link. Same store phone for everyone."
      />

      {dealer ? (
        <Card>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Dealership link (DEALER)
                </h2>
                <Badge variant="neutral">DEALER</Badge>
              </div>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                General pool. Buyers who text with no code, DEALER, or a wrong code land here.
                {displayPhone ? ` Phone: ${displayPhone}.` : ''}
              </p>
              {dealer.smsBody ? (
                <p className="mt-2 font-mono text-xs text-[var(--text-muted)]">
                  Text body: {dealer.smsBody}
                </p>
              ) : null}
              <p className="mt-2 text-sm text-[var(--text-primary)]">
                Pool leads: <span className="font-semibold">{dealer.leadCount}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="secondary"
                disabled={!dealer.smsLink}
                onClick={() => copy(dealer.smsLink, 'dealer-link')}
              >
                {copiedKey === 'dealer-link' ? <Check size={16} /> : <Copy size={16} />}
                {copiedKey === 'dealer-link' ? 'Copied' : 'Copy Link'}
              </Button>
              {dealer.qrCodeUrl ? (
                <a
                  href={dealer.qrCodeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-24 w-24 items-center justify-center overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-default)] bg-white"
                  title="DEALER QR"
                >
                  <img
                    src={dealer.qrCodeUrl}
                    alt="DEALER QR"
                    className="h-full w-full object-contain"
                  />
                </a>
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-[var(--radius-md)] border border-dashed border-[var(--border-default)] text-[var(--text-muted)]">
                  <QrCode size={28} />
                </div>
              )}
            </div>
          </div>
        </Card>
      ) : null}

      {reps.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No salespeople yet"
          description="When a salesperson is added, they automatically get a REP code, link, and QR."
        />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="border-b border-[var(--border-default)] px-5 py-4 sm:px-6">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Salesperson links
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Inactive reps: new texts with their code go to the dealership pool.
            </p>
          </div>
          <DataTable
            columns={columns}
            rows={reps}
            emptyTitle="No salespeople"
            emptyDescription="Salespeople for this dealership will appear here."
          />
        </Card>
      )}
    </div>
  )
}
