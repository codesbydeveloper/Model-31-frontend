import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Eye, ShieldAlert } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import DataTable from '../../components/common/DataTable'
import Modal from '../../components/common/Modal'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import EmptyState from '../../components/ui/EmptyState'
import { useToast } from '../../hooks/useToast'
import { useAuth } from '../../hooks/useAuth'
import superAdminBillingService from '../../services/api/superAdminBillingService'

function formatMoney(amount) {
  const value = Number(amount)
  if (!Number.isFinite(value)) return '$0'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)
}

function ConnectionBadge({ status, badge, label, reason }) {
  const normalized = String(status || '').toLowerCase()
  const title = reason || label || ''
  if (normalized === 'connected' || badge === '🟩') {
    return (
      <span title={title || 'Connected'}>
        <Badge variant="ready">{badge || '🟩'} {label || 'Connected'}</Badge>
      </span>
    )
  }
  if (normalized === 'pending' || badge === '🟨') {
    return (
      <span title={title || 'Waiting for A2P approval'}>
        <Badge variant="pending">{badge || '🟨'} {label || 'Pending'}</Badge>
      </span>
    )
  }
  return (
    <span title={title || 'Failed'}>
      <Badge variant="error">{badge || '🟥'} {label || 'Failed'}</Badge>
    </span>
  )
}

function AlertTypeBadge({ type, label }) {
  if (type === 'INSIDER_MANIPULATION') {
    return <Badge variant="error">{label || 'Insider manipulation'}</Badge>
  }
  return <Badge variant="pending">{label || 'PQC quarantine'}</Badge>
}

function SecurityAlertsCard({ loading, feed, onRefresh }) {
  const alerts = feed?.alerts || []
  const totals = feed?.totals || { quarantine: 0, insider: 0, total: 0 }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Security &amp; Threat Feeds
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            PQC = quarantine (bad/held CSV rows), not quantum. Insider = suspicious price /
            unauthorized discount.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onRefresh} disabled={loading}>
          {loading ? <LoadingSpinner size={14} /> : null}
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] px-3 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Total alerts
          </p>
          <p className="mt-1 text-xl font-semibold text-[var(--text-primary)]">{totals.total}</p>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] px-3 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            PQC quarantine
          </p>
          <p className="mt-1 text-xl font-semibold text-[var(--text-primary)]">
            {totals.quarantine}
          </p>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] px-3 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Insider manipulation
          </p>
          <p className="mt-1 text-xl font-semibold text-[var(--text-primary)]">{totals.insider}</p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-8">
          <LoadingSpinner label="Loading security alerts…" />
        </div>
      ) : alerts.length === 0 ? (
        <EmptyState
          icon={ShieldAlert}
          title="No security alerts"
          description="Bad CSV rows and suspicious price changes will appear here."
        />
      ) : (
        <div className="max-h-[22rem] overflow-auto rounded-[var(--radius-md)] border border-[var(--border-default)]">
          <table className="min-w-full text-left text-sm">
            <thead className="sticky top-0 bg-[var(--bg-app)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              <tr>
                <th className="whitespace-nowrap px-4 py-3">Type</th>
                <th className="whitespace-nowrap px-3 py-3">Dealer</th>
                <th className="whitespace-nowrap px-3 py-3">VIN / Vehicle</th>
                <th className="px-3 py-3">Reason</th>
                <th className="whitespace-nowrap px-4 py-3">When</th>
              </tr>
            </thead>
            <tbody>
              {alerts.map((alert) => (
                <tr
                  key={alert.id}
                  className="border-t border-[var(--border-default)] text-[var(--text-primary)]"
                >
                  <td className="whitespace-nowrap px-4 py-3">
                    <AlertTypeBadge type={alert.type} label={alert.typeLabel} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">{alert.dealershipName}</td>
                  <td className="max-w-[14rem] px-3 py-3">
                    <p className="font-mono text-xs text-[var(--text-secondary)]">{alert.vin}</p>
                    <p className="truncate text-sm">{alert.vehicle}</p>
                  </td>
                  <td className="px-3 py-3 text-[var(--text-secondary)]">{alert.reason}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-[var(--text-muted)]">
                    {alert.createdAt || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

function SoldCarsModal({ open, rooftop, rows, loading, totalFee, onClose, onExport, exporting }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={rooftop ? `Sold cars — ${rooftop.name}` : 'Sold cars'}
      className="!max-w-4xl"
    >
      <p className="text-sm text-[var(--text-secondary)]">
        Itemized $31 attribution for this rooftop. One VIN = one fee.
        {totalFee ? (
          <span className="ml-1 font-medium text-[var(--text-primary)]">Total: {totalFee}</span>
        ) : null}
      </p>

      <div className="mt-4 max-h-[55vh] overflow-auto rounded-[var(--radius-md)] border border-[var(--border-default)]">
        {loading ? (
          <div className="flex justify-center py-10">
            <LoadingSpinner label="Loading sold cars…" />
          </div>
        ) : rows.length === 0 ? (
          <div className="px-4 py-8">
            <EmptyState
              icon={Download}
              title="No sold cars yet"
              description="When this rooftop verifies a sale, each VIN appears here."
            />
          </div>
        ) : (
          <table className="min-w-full text-left text-sm">
            <thead className="sticky top-0 bg-[var(--bg-app)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              <tr>
                <th className="whitespace-nowrap px-4 py-3">Sold Date</th>
                <th className="whitespace-nowrap px-3 py-3">Buyer</th>
                <th className="whitespace-nowrap px-3 py-3">Phone</th>
                <th className="whitespace-nowrap px-3 py-3">VIN & Vehicle</th>
                <th className="whitespace-nowrap px-3 py-3">Source</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">$31 Fee</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className="border-t border-[var(--border-default)] text-[var(--text-primary)]"
                >
                  <td className="whitespace-nowrap px-4 py-3">{row.soldDate}</td>
                  <td className="whitespace-nowrap px-3 py-3">{row.buyerName}</td>
                  <td className="whitespace-nowrap px-3 py-3">{row.buyerPhone}</td>
                  <td className="max-w-[16rem] px-3 py-3">
                    <p className="font-mono text-xs text-[var(--text-secondary)]">{row.vin}</p>
                    <p className="truncate text-sm">{row.vehicleTitle}</p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">{row.source}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-medium">
                    {row.feeUsd}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button
          disabled={exporting || loading || rows.length === 0}
          onClick={onExport}
        >
          <Download size={16} />
          {exporting ? 'Exporting…' : 'Export this rooftop'}
        </Button>
      </div>
    </Modal>
  )
}

export default function SuperAdminBillingPage() {
  const { showToast } = useToast()
  const { enterRooftopView } = useAuth()
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [viewingId, setViewingId] = useState('')
  const [soldRooftop, setSoldRooftop] = useState(null)
  const [soldRows, setSoldRows] = useState([])
  const [soldLoading, setSoldLoading] = useState(false)
  const [soldTotalFee, setSoldTotalFee] = useState('')
  const [soldExporting, setSoldExporting] = useState(false)
  const [alertsLoading, setAlertsLoading] = useState(true)
  const [securityFeed, setSecurityFeed] = useState({
    alerts: [],
    quarantineAlerts: [],
    insiderAlerts: [],
    totals: { quarantine: 0, insider: 0, total: 0 },
  })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const items = await superAdminBillingService.getBillingRooftops()
      setRows(items)
    } catch (err) {
      setRows([])
      showToast(err.message || 'Unable to load billing rooftops.', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  const loadAlerts = useCallback(async () => {
    setAlertsLoading(true)
    try {
      const feed = await superAdminBillingService.getSecurityAlerts()
      setSecurityFeed(feed)
    } catch (err) {
      setSecurityFeed({
        alerts: [],
        quarantineAlerts: [],
        insiderAlerts: [],
        totals: { quarantine: 0, insider: 0, total: 0 },
      })
      showToast(err.message || 'Unable to load security alerts.', 'error')
    } finally {
      setAlertsLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load()
      void loadAlerts()
    }, 0)
    return () => window.clearTimeout(t)
  }, [load, loadAlerts])

  const exportCsv = async (dealershipId = '') => {
    const scoped = Boolean(dealershipId)
    if (scoped) setSoldExporting(true)
    else setExporting(true)
    try {
      await superAdminBillingService.exportBillingCsv(dealershipId)
      showToast(
        scoped
          ? 'Rooftop billing CSV downloaded (includes each car).'
          : 'Billing CSV downloaded (summary + each car).',
      )
    } catch (err) {
      showToast(err.message || 'Unable to export billing CSV.', 'error')
    } finally {
      if (scoped) setSoldExporting(false)
      else setExporting(false)
    }
  }

  const openSoldCars = async (row) => {
    if (!row?.id) return
    setSoldRooftop(row)
    setSoldRows([])
    setSoldTotalFee('')
    setSoldLoading(true)
    try {
      const result = await superAdminBillingService.getRooftopSoldCars(
        row.id,
        row.soldCarsUrl,
      )
      setSoldRows(result.items || [])
      setSoldTotalFee(result.totalFee || '')
    } catch (err) {
      setSoldRows([])
      showToast(err.message || 'Unable to load sold cars for this rooftop.', 'error')
    } finally {
      setSoldLoading(false)
    }
  }

  const closeSoldCars = () => {
    if (soldExporting) return
    setSoldRooftop(null)
    setSoldRows([])
    setSoldTotalFee('')
  }

  const openRooftop = async (row) => {
    if (!row?.id || viewingId) return
    setViewingId(row.id)
    try {
      const session = await superAdminBillingService.viewRooftop(row.id)
      enterRooftopView({
        token: session.token,
        dealershipId: session.dealershipId || row.id,
        dealershipName: session.dealershipName || row.name,
      })
      showToast(session.message || `Viewing ${session.dealershipName || row.name}.`)
      navigate('/dealership/settings', { replace: true })
    } catch (err) {
      showToast(err.message || 'Unable to open this rooftop.', 'error')
    } finally {
      setViewingId('')
    }
  }

  const columns = [
    {
      key: 'name',
      label: 'Dealer',
      render: (row) => (
        <span className="font-medium text-[var(--text-primary)]">{row.name}</span>
      ),
    },
    {
      key: 'connection',
      label: 'Status',
      render: (row) => (
        <ConnectionBadge
          status={row.connectionStatus}
          badge={row.connectionBadge}
          label={row.connectionLabel}
          reason={row.statusReason}
        />
      ),
    },
    {
      key: 'carsSold',
      label: 'Cars sold',
      render: (row) =>
        row.carsSold > 0 ? (
          <button
            type="button"
            onClick={() => void openSoldCars(row)}
            className="font-semibold text-[var(--brand-accent)] underline-offset-2 hover:underline"
            title="View itemized VIN list"
          >
            {row.carsSold}
          </button>
        ) : (
          <span className="text-[var(--text-secondary)]">0</span>
        ),
    },
    {
      key: 'amountOwed',
      label: 'Total owed',
      render: (row) => (
        <span className="font-semibold text-[var(--text-primary)]">
          {formatMoney(row.amountOwed)}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <Button
          size="sm"
          variant="secondary"
          disabled={Boolean(viewingId)}
          onClick={() => void openRooftop(row)}
        >
          {viewingId === row.id ? <LoadingSpinner size={14} /> : <Eye size={14} />}
          View Rooftop
        </Button>
      ),
    },
  ]

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <Breadcrumbs />
      <PageHeader
        title="Billing"
        description="Cars sold × $31 per rooftop. Click Cars sold to see each VIN. Export includes summary + every car."
        actions={
          <Button onClick={() => void exportCsv()} disabled={exporting || loading}>
            <Download size={16} />
            {exporting ? 'Exporting…' : 'Export Billing CSV'}
          </Button>
        }
      />

      <SecurityAlertsCard
        loading={alertsLoading}
        feed={securityFeed}
        onRefresh={() => void loadAlerts()}
      />

      <Card>
        {loading ? (
          <div className="flex min-h-[30vh] items-center justify-center">
            <LoadingSpinner label="Loading rooftops…" />
          </div>
        ) : (
          <DataTable
            columns={columns}
            rows={rows}
            rowKey="id"
            emptyTitle="No rooftops yet"
            emptyDescription="Dealerships with sold cars will appear here."
            pageSize={25}
            showPagination={rows.length > 25}
          />
        )}
      </Card>

      <SoldCarsModal
        open={Boolean(soldRooftop)}
        rooftop={soldRooftop}
        rows={soldRows}
        loading={soldLoading}
        totalFee={soldTotalFee}
        exporting={soldExporting}
        onClose={closeSoldCars}
        onExport={() => void exportCsv(soldRooftop?.id)}
      />
    </div>
  )
}
