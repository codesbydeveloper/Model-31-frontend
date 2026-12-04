import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import Button from '../../components/common/Button'
import SearchInput from '../../components/common/SearchInput'
import Select from '../../components/common/Select'
import Modal from '../../components/common/Modal'
import DataTable from '../../components/common/DataTable'
import StatusBadge from '../../components/common/StatusBadge'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import PipelineBadge from '../../components/common/PipelineBadge'
import ConsentBadge, {
  formatConsentTimestamp,
} from '../../components/leads/ConsentBadge'
import { formatNumber } from '../../utils/table'
import { useToast } from '../../hooks/useToast'
import dealershipLeadService from '../../services/api/dealershipLeadService'
import { markBdcLeadSold } from '../../services/api/dealershipCrmService'
import dealershipSalespersonService from '../../services/api/dealershipSalespersonService'
import { statusGuardMessage } from '../../utils/statusGuard'

const PAGE_SIZE = 10
const SEARCH_DEBOUNCE_MS = 400

export default function DealershipLeadsPage() {
  const { showToast } = useToast()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [totalItems, setTotalItems] = useState(0)
  const [statusLead, setStatusLead] = useState(null)
  const [assignLead, setAssignLead] = useState(null)
  const [detailLead, setDetailLead] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [statusOptions, setStatusOptions] = useState([])
  const [statusValue, setStatusValue] = useState('NEW')
  const [people, setPeople] = useState([])
  const [selectedPerson, setSelectedPerson] = useState(null)
  const [saving, setSaving] = useState(false)
  const [sellingId, setSellingId] = useState('')
  const [guardMessage, setGuardMessage] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await dealershipLeadService.getDealershipLeads({
        page,
        limit: PAGE_SIZE,
        search: debouncedSearch,
      })
      setRows(result.items)
      setTotalItems(result.total)
      if (result.items.length === 0 && page > 1) {
        setPage((current) => Math.max(1, current - 1))
      }
    } catch (err) {
      setRows([])
      setTotalItems(0)
      showToast(err.message || 'Unable to load leads.', 'error')
    } finally {
      setLoading(false)
    }
  }, [page, debouncedSearch, showToast])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const loadStatuses = useCallback(async () => {
    try {
      const options = await dealershipLeadService.getDealershipLeadStatuses()
      setStatusOptions(options)
    } catch (err) {
      setStatusOptions([])
      showToast(err.message || 'Unable to load lead statuses.', 'error')
    }
  }, [showToast])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadStatuses(), 0)
    return () => window.clearTimeout(timer)
  }, [loadStatuses])

  const openAssign = async (lead) => {
    setAssignLead(lead)
    setSelectedPerson(null)
    try {
      const result = await dealershipSalespersonService.getDealershipSalespeople({
        page: 1,
        limit: 50,
      })
      setPeople(result.items)
    } catch (err) {
      setPeople([])
      showToast(err.message || 'Unable to load salespeople.', 'error')
    }
  }

  const openDetail = async (lead) => {
    setDetailLead(lead)
    setDetailLoading(true)
    try {
      const full = await dealershipLeadService.getDealershipLead(lead.id)
      if (full) setDetailLead(full)
    } catch (err) {
      showToast(err.message || 'Unable to load lead details.', 'error')
    } finally {
      setDetailLoading(false)
    }
  }

  const saveStatus = async () => {
    if (!statusLead) return
    setSaving(true)
    setGuardMessage('')
    try {
      await dealershipLeadService.updateDealershipLeadStatus(statusLead.id, statusValue)
      showToast('Lead status updated.')
      setStatusLead(null)
      await load()
    } catch (err) {
      const blocked = statusGuardMessage(err)
      if (blocked) {
        setGuardMessage(blocked)
        showToast(blocked, 'error')
        await load()
        return
      }
      showToast(err.message || 'Unable to update status.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const saveAssign = async (salespersonId) => {
    if (!assignLead) return
    setSaving(true)
    try {
      await dealershipLeadService.assignDealershipLead(assignLead.id, salespersonId)
      showToast(salespersonId ? 'Salesperson assigned.' : 'Salesperson unassigned.')
      setAssignLead(null)
      await load()
    } catch (err) {
      showToast(err.message || 'Unable to assign salesperson.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const markSold = async (lead) => {
    setSellingId(lead.id)
    try {
      const message = await markBdcLeadSold(lead.id)
      showToast(message)
      await load()
    } catch (err) {
      showToast(err.message || 'Unable to mark this lead sold.', 'error')
    } finally {
      setSellingId('')
    }
  }

  const columns = [
      { key: 'customerName', label: 'Name' },
      {
        key: 'phone',
        label: 'Phone',
        render: (row) => row.phone || '—',
      },
      {
        key: 'email',
        label: 'Email',
        render: (row) => row.email || '—',
      },
      {
        key: 'vehicle',
        label: 'Car',
        render: (row) => row.vehicle || '—',
      },
      {
        key: 'pipelineType',
        label: 'Pipeline',
        render: (row) => <PipelineBadge pipelineType={row.pipelineType} />,
      },
      { key: 'source', label: 'Source' },
      {
        key: 'tradeIn',
        label: 'Trade-in',
        render: (row) => row.tradeIn || '—',
      },
      {
        key: 'status',
        label: 'Status',
        render: (row) => <StatusBadge status={row.status} />,
      },
      {
        key: 'consent',
        label: 'Consent',
        render: (row) => <ConsentBadge lead={row} showMeta />,
      },
      {
        key: 'salesperson',
        label: 'Salesperson',
        render: (row) => row.salesperson || 'Unassigned',
      },
      {
        key: 'actions',
        label: 'Actions',
        className: 'whitespace-nowrap text-right',
        cellClassName: 'whitespace-nowrap text-right',
        render: (row) => (
          <div className="inline-flex items-center justify-end gap-1">
            <Button size="sm" variant="ghost" onClick={() => openDetail(row)}>
              Details
            </Button>
            <Link to={`/dealership/conversations?lead=${row.id}`} className="inline-flex">
              <Button size="sm" variant="ghost">
                View
              </Button>
            </Link>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setGuardMessage('')
                setStatusValue(row.status)
                setStatusLead(row)
              }}
            >
              Status
            </Button>
            <Button size="sm" variant="ghost" onClick={() => openAssign(row)}>
              Assign
            </Button>
            {String(row.status || '').toUpperCase() === 'CLOSED' ? (
              <Button size="sm" variant="secondary" className="ml-1 min-w-[6.75rem]" disabled>
                Sold
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                className="ml-1 min-w-[6.75rem]"
                disabled={sellingId === row.id}
                onClick={() => markSold(row)}
              >
                {sellingId === row.id ? 'Saving...' : 'Mark Sold'}
              </Button>
            )}
          </div>
        ),
      },
    ]

  return (
    <div className="mx-auto w-full max-w-7xl">
      <Breadcrumbs />
      <PageHeader
        title="Dealership Leads"
        description="Leads from the email address, the lead sites, and the CSV upload."
      />
      <Card>
        <div className="mb-4">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, email, or car"
            className="sm:max-w-xs"
          />
        </div>
        {loading ? (
          <div className="flex justify-center py-16">
            <LoadingSpinner size={28} />
          </div>
        ) : (
          <DataTable
            columns={columns}
            rows={rows}
            page={page}
            pageSize={PAGE_SIZE}
            totalItems={totalItems}
            showPagination
            onPageChange={setPage}
            emptyTitle="No leads found"
            emptyDescription="Qualified and incoming leads for this dealership will appear here."
          />
        )}
      </Card>
      <p className="mt-3 text-xs text-[var(--text-muted)]">
        Showing {formatNumber(rows.length)} of {formatNumber(totalItems)} dealership leads.
      </p>

      <Modal
        open={Boolean(detailLead)}
        onClose={() => !detailLoading && setDetailLead(null)}
        title="Lead Detail"
      >
        {detailLoading && !detailLead ? (
          <div className="flex justify-center py-10">
            <LoadingSpinner size={24} />
          </div>
        ) : detailLead ? (
          <div className="space-y-4">
            <div>
              <p className="text-base font-semibold text-[var(--text-primary)]">
                {detailLead.customerName || 'Lead'}
              </p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {[detailLead.phone, detailLead.email, detailLead.vehicle]
                  .filter(Boolean)
                  .join(' · ') || '—'}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-app)] px-3 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                TCPA consent
              </p>
              <div className="mt-2">
                <ConsentBadge lead={detailLead} showMeta />
              </div>
              {detailLoading ? (
                <p className="mt-2 text-xs text-[var(--text-muted)]">Refreshing…</p>
              ) : null}
              <dl className="mt-3 grid gap-2 text-xs text-[var(--text-secondary)]">
                <div className="flex justify-between gap-3">
                  <dt>Timestamp</dt>
                  <dd className="text-right text-[var(--text-primary)]">
                    {formatConsentTimestamp(detailLead.consentTimestamp) || '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Source</dt>
                  <dd className="max-w-[70%] truncate text-right text-[var(--text-primary)]" title={detailLead.consentSource || undefined}>
                    {detailLead.consentSource || '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Timezone</dt>
                  <dd className="text-right text-[var(--text-primary)]">
                    {detailLead.timezone || '—'}
                  </dd>
                </div>
              </dl>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDetailLead(null)}>
                Close
              </Button>
              <Link to={`/dealership/conversations?lead=${detailLead.id}`} className="inline-flex">
                <Button>Open conversation</Button>
              </Link>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(statusLead)}
        onClose={() => !saving && setStatusLead(null)}
        title="Change Status"
      >
        {guardMessage ? (
          <div
            role="alert"
            className="mb-3 rounded-[var(--radius-md)] border border-[var(--status-error)]/30 bg-[var(--status-error-bg)] px-3 py-2.5 text-sm text-[var(--status-error)]"
          >
            {guardMessage}
          </div>
        ) : null}
        {statusLead ? (
          <div className="mb-4 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-app)] px-3 py-3">
            <ConsentBadge lead={statusLead} showMeta />
          </div>
        ) : null}
        <Select
          label="Lead Status"
          value={statusValue}
          onChange={(e) => setStatusValue(e.target.value)}
          options={statusOptions}
          disabled={!statusOptions.length}
        />
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" disabled={saving} onClick={() => setStatusLead(null)}>
            Cancel
          </Button>
          <Button disabled={saving || !statusOptions.length} onClick={saveStatus}>
            {saving ? <LoadingSpinner size={16} /> : 'Update Status'}
          </Button>
        </div>
      </Modal>

      <Modal
        open={Boolean(assignLead)}
        onClose={() => !saving && setAssignLead(null)}
        title="Assign Salesperson"
      >
        <div className="max-h-72 space-y-2 overflow-y-auto">
          {people.map((person) => (
            <button
              key={person.id}
              type="button"
              onClick={() => setSelectedPerson(person)}
              className={`flex w-full items-start justify-between gap-3 rounded-[var(--radius-md)] border px-3 py-3 text-left ${
                selectedPerson?.id === person.id
                  ? 'border-[var(--brand-accent)] bg-[var(--brand-accent-soft)]'
                  : 'border-[var(--border-default)] hover:bg-[var(--bg-muted)]'
              }`}
            >
              <div>
                <p className="text-sm font-semibold">{person.name}</p>
                <p className="text-xs text-[var(--text-secondary)]">{person.email}</p>
              </div>
              <StatusBadge status={person.status} />
            </button>
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" disabled={saving} onClick={() => setAssignLead(null)}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            disabled={saving}
            onClick={() => saveAssign(null)}
          >
            Unassign
          </Button>
          <Button
            disabled={!selectedPerson || saving}
            onClick={() => saveAssign(selectedPerson.id)}
          >
            {saving ? <LoadingSpinner size={16} /> : 'Assign'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
