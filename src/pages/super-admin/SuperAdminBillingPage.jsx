import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Eye } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import DataTable from '../../components/common/DataTable'
import LoadingSpinner from '../../components/common/LoadingSpinner'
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

function WebhookBadge({ ok, label }) {
  if (ok) {
    return <Badge variant="ready">🟩 {label || 'Healthy'}</Badge>
  }
  return <Badge variant="error">🟥 {label || 'Down'}</Badge>
}

export default function SuperAdminBillingPage() {
  const { showToast } = useToast()
  const { enterRooftopView } = useAuth()
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [viewingId, setViewingId] = useState('')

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

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(t)
  }, [load])

  const exportCsv = async () => {
    setExporting(true)
    try {
      await superAdminBillingService.exportBillingCsv()
      showToast('Billing CSV downloaded.')
    } catch (err) {
      showToast(err.message || 'Unable to export billing CSV.', 'error')
    } finally {
      setExporting(false)
    }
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
      // Role is already flushed to Dealership Admin before this navigate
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
      key: 'webhook',
      label: 'Webhook',
      render: (row) => <WebhookBadge ok={row.webhookOk} label={row.webhookLabel} />,
    },
    {
      key: 'carsSold',
      label: 'Cars sold',
      render: (row) => row.carsSold,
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
        description="Cars sold × $31 per rooftop. Export the billing CSV or open a dealer’s screens."
        actions={
          <Button onClick={() => void exportCsv()} disabled={exporting || loading}>
            <Download size={16} />
            {exporting ? 'Exporting…' : 'Export Billing CSV'}
          </Button>
        }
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
    </div>
  )
}
