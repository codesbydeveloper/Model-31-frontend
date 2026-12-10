import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Car,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Receipt,
  Upload,
  Users,
  X,
} from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import Modal from '../../components/common/Modal'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import EmptyState from '../../components/ui/EmptyState'
import { useToast } from '../../hooks/useToast'
import dealershipCrmService from '../../services/api/dealershipCrmService'

function SourceBadge({ label }) {
  const text = String(label || 'Mark Sold')
  const upper = text.toUpperCase()
  const variant =
    upper.includes('AUTO') || upper.includes('SWAP')
      ? 'pending'
      : upper.includes('VOID') || upper.includes('DISPUTE')
        ? 'error'
        : 'ready'
  return <Badge variant={variant}>{text}</Badge>
}

function PaymentBadge({ status, label }) {
  const value = String(status || '').toLowerCase()
  const text = label || '—'
  if (!value || text === '—') return <span className="text-[var(--text-muted)]">—</span>
  const variant =
    value === 'paid'
      ? 'ready'
      : value === 'disputed' || value === 'disputed_void'
        ? 'error'
        : 'pending'
  return <Badge variant={variant}>{text}</Badge>
}

function buyerConfirmedLabel(value) {
  if (value === true) return 'Yes'
  if (value === false) return 'No'
  return '—'
}

function ProofModal({ open, proof, loading, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title="Billing proof" className="!max-w-lg">
      {loading ? (
        <div className="flex justify-center py-8">
          <LoadingSpinner label="Loading proof…" />
        </div>
      ) : !proof ? (
        <p className="text-sm text-[var(--text-secondary)]">No proof available for this VIN.</p>
      ) : (
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <SourceBadge label={proof.sourceBadge} />
            <PaymentBadge status={proof.paymentStatus} label={proof.paymentStatusLabel} />
            {proof.attributionTierLabel ? (
              <Badge variant="neutral">{proof.attributionTierLabel}</Badge>
            ) : null}
            {proof.visitType ? <Badge variant="neutral">{proof.visitType}</Badge> : null}
          </div>
          <p>
            <span className="text-[var(--text-muted)]">VIN · </span>
            <span className="font-mono">{proof.vin}</span>
          </p>
          <p>
            <span className="text-[var(--text-muted)]">Vehicle · </span>
            {proof.vehicle}
          </p>
          <p>
            <span className="text-[var(--text-muted)]">Tier · </span>
            {proof.attributionTierLabel || '—'}
          </p>
          <p>
            <span className="text-[var(--text-muted)]">Visit type · </span>
            {proof.visitType || '—'}
          </p>
          <p>
            <span className="text-[var(--text-muted)]">Buyer confirmed · </span>
            {buyerConfirmedLabel(proof.buyerConfirmed)}
          </p>
          <p>
            <span className="text-[var(--text-muted)]">Fee · </span>
            {proof.feeUsd}
          </p>
          {proof.vanishedAt && proof.vanishedAt !== '—' ? (
            <p>
              <span className="text-[var(--text-muted)]">Vanished · </span>
              {proof.vanishedAt}
            </p>
          ) : null}
          {proof.firstAiTouchAt && proof.firstAiTouchAt !== '—' ? (
            <p>
              <span className="text-[var(--text-muted)]">First AI chat · </span>
              {proof.firstAiTouchAt}
            </p>
          ) : null}
          {proof.lastAiTouchAt && proof.lastAiTouchAt !== '—' ? (
            <p>
              <span className="text-[var(--text-muted)]">Last AI chat · </span>
              {proof.lastAiTouchAt}
            </p>
          ) : null}
          {proof.billedAt && proof.billedAt !== '—' ? (
            <p>
              <span className="text-[var(--text-muted)]">Billed · </span>
              {proof.billedAt}
            </p>
          ) : null}
          {proof.fingerprint ? (
            <div>
              <p className="text-[var(--text-muted)]">Fingerprint</p>
              <p className="mt-1 break-all font-mono text-xs text-[var(--text-secondary)]">
                {proof.fingerprint}
              </p>
            </div>
          ) : null}
        </div>
      )}
      <div className="mt-4 flex justify-end">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  )
}

const SOLD_LOG_PAGE_SIZE = 50

const BLOCK_ICONS = {
  inventory: Car,
  leads: Users,
  sold: Receipt,
}

function ColumnGroup({ label, fields }) {
  if (!fields?.length) return null
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
        {label}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {fields.map((field) => (
          <span
            key={field}
            className="rounded-md border border-[var(--border-default)] bg-white px-2.5 py-1 font-mono text-xs text-[var(--text-primary)]"
          >
            {field}
          </span>
        ))}
      </div>
    </div>
  )
}

function isCsvFile(file) {
  if (!file) return false
  const name = String(file.name || '').toLowerCase()
  const type = String(file.type || '').toLowerCase()
  return name.endsWith('.csv') || type.includes('csv')
}

function CsvUploadModal({ open, title, hint, uploading, onClose, onUpload }) {
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) return undefined
    const timer = window.setTimeout(() => {
      setFile(null)
      setDragOver(false)
      setError('')
    }, 0)
    return () => window.clearTimeout(timer)
  }, [open])

  const chooseFile = (next) => {
    if (!next) return
    if (!isCsvFile(next)) {
      setFile(null)
      setError('Choose a CSV file.')
      return
    }
    setError('')
    setFile(next)
  }

  return (
    <Modal open={open} onClose={uploading ? undefined : onClose} title={title}>
      <p className="text-sm text-[var(--text-secondary)]">{hint}</p>
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          if (!uploading) inputRef.current?.click()
        }}
        onKeyDown={(event) => {
          if (uploading) return
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            inputRef.current?.click()
          }
        }}
        onDragOver={(event) => {
          event.preventDefault()
          if (!uploading) setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragOver(false)
          if (uploading) return
          chooseFile(event.dataTransfer.files?.[0])
        }}
        className={`mt-4 flex w-full cursor-pointer flex-col items-center justify-center rounded-[var(--radius-lg)] border border-dashed px-4 py-8 text-center transition ${
          dragOver
            ? 'border-[var(--brand-accent)] bg-[var(--brand-accent-soft)]'
            : 'border-[var(--border-strong)] bg-[var(--bg-app)]'
        } ${uploading ? 'pointer-events-none opacity-60' : ''}`}
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[var(--brand-accent)]">
          <FileSpreadsheet size={20} />
        </span>
        <span className="mt-3 text-sm font-medium text-[var(--text-primary)]">Drop the CSV here</span>
        <span className="mt-1 text-xs text-[var(--text-muted)]">or choose it from this computer</span>
        <Button
          variant="secondary"
          className="mt-4"
          disabled={uploading}
          onClick={(event) => {
            event.stopPropagation()
            inputRef.current?.click()
          }}
        >
          Choose from computer
        </Button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(event) => {
          chooseFile(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      {file && (
        <div className="mt-3 flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-white px-3 py-2">
          <FileSpreadsheet size={16} className="shrink-0 text-[var(--brand-accent)]" />
          <p className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text-primary)]">
            {file.name}
          </p>
          <button
            type="button"
            aria-label="Remove file"
            disabled={uploading}
            onClick={() => {
              setFile(null)
              setError('')
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>
      )}
      {error && <p className="mt-3 text-sm text-[var(--status-error)]">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" disabled={uploading} onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={!file || uploading} onClick={() => onUpload(file)}>
          <Upload size={16} />
          {uploading ? 'Uploading...' : 'Upload'}
        </Button>
      </div>
    </Modal>
  )
}

function RowReportCard({ title, report, onDismiss }) {
  if (!report) return null
  return (
    <Card padding={false} className="overflow-hidden">
      <div className="flex items-start justify-between gap-4 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{report.message}</p>
          {report.outreachMessage ? (
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{report.outreachMessage}</p>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Dismiss upload report"
          onClick={onDismiss}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
        >
          <X size={16} />
        </button>
      </div>
      <div className="border-t border-[var(--border-default)] bg-[var(--bg-app)] px-5 py-4 sm:px-6">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Row report
        </p>
        {report.rowReport?.length ? (
          <ul className="mt-2 max-h-56 space-y-1.5 overflow-y-auto">
            {report.rowReport.map((line, index) => (
              <li
                key={`${index}-${line}`}
                className="rounded-md border border-[var(--border-default)] bg-white px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                {line}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            No row warnings were reported for this upload.
          </p>
        )}
      </div>
    </Card>
  )
}

function VerifiedSoldCarsCard({
  rows,
  loading,
  exporting,
  page,
  totalPages,
  total,
  totalFee = '',
  onExport,
  onPrev,
  onNext,
  onViewProof,
  onApprove,
  onDispute,
  proofBusyVin = '',
  actionBusyVin = '',
  readOnly = false,
}) {
  return (
    <Card padding={false} className="overflow-hidden">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]">
              <Receipt size={20} />
            </div>
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                Verified Sold Cars
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                $31 attribution log for this dealership. Pending rows can be Approved or Disputed.
                {totalFee ? (
                  <span className="ml-1 font-medium text-[var(--text-primary)]">
                    Total fees: {totalFee}
                  </span>
                ) : null}
              </p>
            </div>
          </div>
        </div>
        <Button
          variant="secondary"
          className="shrink-0 self-end sm:self-start"
          disabled={exporting || loading || total === 0}
          onClick={onExport}
        >
          <Download size={16} />
          {exporting ? 'Exporting…' : 'Export Sold Log CSV'}
        </Button>
      </div>

      <div className="border-t border-[var(--border-default)]">
        {loading ? (
          <div className="flex justify-center py-10">
            <LoadingSpinner label="Loading sold cars…" />
          </div>
        ) : rows.length === 0 ? (
          <div className="px-5 py-8 sm:px-6">
            <EmptyState
              icon={Receipt}
              title="No verified sold cars yet"
              description="When a car is marked sold (button, Sold CSV, email, or SOLD text), it shows here once."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-[var(--bg-app)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="whitespace-nowrap px-5 py-3 sm:px-6">Sold Date</th>
                  <th className="whitespace-nowrap px-3 py-3">Buyer Name</th>
                  <th className="whitespace-nowrap px-3 py-3">Phone</th>
                  <th className="whitespace-nowrap px-3 py-3">VIN & Vehicle</th>
                  <th className="whitespace-nowrap px-3 py-3">Tier</th>
                  <th className="whitespace-nowrap px-3 py-3">Source</th>
                  <th className="whitespace-nowrap px-3 py-3">Payment</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">$31 Fee</th>
                  <th className="whitespace-nowrap px-5 py-3 text-right sm:px-6">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const busy = actionBusyVin === row.vin
                  const showPendingActions =
                    !readOnly && row.isPending && (row.canApprove || row.canDispute)
                  return (
                    <tr
                      key={row.id}
                      className="border-t border-[var(--border-default)] text-[var(--text-primary)]"
                    >
                      <td className="whitespace-nowrap px-5 py-3 sm:px-6">{row.soldDate}</td>
                      <td className="whitespace-nowrap px-3 py-3">{row.buyerName}</td>
                      <td className="whitespace-nowrap px-3 py-3">{row.buyerPhone}</td>
                      <td className="max-w-[18rem] px-3 py-3">
                        <p className="font-mono text-xs text-[var(--text-secondary)]">{row.vin}</p>
                        <p className="truncate text-sm">{row.vehicleTitle}</p>
                        {row.visitType ? (
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            Visit · {row.visitType}
                          </p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-xs text-[var(--text-secondary)]">
                        {row.attributionTierLabel || '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <SourceBadge label={row.sourceBadge || row.source} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <div className="flex flex-col items-start gap-1">
                          {row.pendingBadge ? (
                            <Badge variant="pending">{row.pendingBadge}</Badge>
                          ) : (
                            <PaymentBadge
                              status={row.paymentStatus}
                              label={row.paymentStatusLabel}
                            />
                          )}
                          {row.autoApprovesOn ? (
                            <span className="text-[11px] text-[var(--text-muted)]">
                              {row.autoApprovesOn}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-medium">
                        {row.feeUsd}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right sm:px-6">
                        <div className="inline-flex flex-col items-end gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={proofBusyVin === row.vin}
                            onClick={() => onViewProof?.(row)}
                          >
                            {proofBusyVin === row.vin ? <LoadingSpinner size={14} /> : null}
                            View proof
                          </Button>
                          {showPendingActions ? (
                            <div className="inline-flex flex-wrap justify-end gap-2">
                              {row.canApprove ? (
                                <Button
                                  size="sm"
                                  disabled={busy}
                                  onClick={() => onApprove?.(row)}
                                >
                                  {busy ? <LoadingSpinner size={14} /> : null}
                                  Approve
                                </Button>
                              ) : null}
                              {row.canDispute ? (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={busy}
                                  onClick={() => onDispute?.(row)}
                                >
                                  Dispute
                                </Button>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {total > SOLD_LOG_PAGE_SIZE ? (
        <div className="flex flex-col gap-3 border-t border-[var(--border-default)] px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-xs text-[var(--text-secondary)]">
            Page {page} of {totalPages} · {total} car{total === 1 ? '' : 's'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" disabled={page <= 1 || loading} onClick={onPrev}>
              <ChevronLeft size={16} />
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={onNext}
            >
              Next
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  )
}

function HubBlockCard({
  block,
  busy,
  sampleBusy,
  disabled,
  hideUpload = false,
  onUpload,
  onSample,
}) {
  const Icon = BLOCK_ICONS[block.id] || FileSpreadsheet
  return (
    <Card padding={false} className="overflow-hidden">
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex min-w-0 items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]">
            <Icon size={20} />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              {block.title}
            </h2>
            <p className="mt-1 max-w-xl text-sm text-[var(--text-secondary)]">{block.summary}</p>
          </div>
        </div>
        {!hideUpload ? (
          <Button disabled={disabled} onClick={onUpload}>
            <Upload size={16} />
            {busy ? 'Uploading...' : 'Upload'}
          </Button>
        ) : null}
      </div>
      <div className="flex flex-col gap-4 border-t border-[var(--border-default)] bg-[var(--bg-app)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0 flex-1">
          {block.optionalColumns?.length ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <ColumnGroup label="Required columns" fields={block.requiredColumns} />
              <ColumnGroup label="Optional columns" fields={block.optionalColumns} />
            </div>
          ) : (
            <ColumnGroup label="Required columns" fields={block.requiredColumns} />
          )}
          <p className="mt-4 text-xs text-[var(--text-muted)]">
            CSV file. The header row must use these column names.
          </p>
          {block.note ? (
            <p className="mt-2 text-xs text-[var(--text-secondary)]">{block.note}</p>
          ) : null}
        </div>
        <Button
          variant="secondary"
          className="shrink-0 self-end sm:self-center"
          disabled={Boolean(sampleBusy) || Boolean(busy)}
          onClick={onSample}
        >
          <Download size={16} />
          {sampleBusy ? 'Downloading...' : 'Download sample'}
        </Button>
      </div>
    </Card>
  )
}

export default function DealershipCrmPage({ readOnly = false }) {
  const { showToast } = useToast()
  const locked = Boolean(readOnly)
  const [blocks, setBlocks] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyKey, setBusyKey] = useState('')
  const [uploadTarget, setUploadTarget] = useState('')
  const [reports, setReports] = useState({})
  const [soldRows, setSoldRows] = useState([])
  const [soldLoading, setSoldLoading] = useState(true)
  const [soldExporting, setSoldExporting] = useState(false)
  const [soldPage, setSoldPage] = useState(1)
  const [soldTotal, setSoldTotal] = useState(0)
  const [soldTotalPages, setSoldTotalPages] = useState(1)
  const [soldTotalFee, setSoldTotalFee] = useState('')
  const [soldListUrl, setSoldListUrl] = useState('/api/dealership/crm/verified-sold')
  const [soldExportUrl, setSoldExportUrl] = useState(
    '/api/dealership/crm/verified-sold/export',
  )
  const [proofOpen, setProofOpen] = useState(false)
  const [proofLoading, setProofLoading] = useState(false)
  const [proofBusyVin, setProofBusyVin] = useState('')
  const [actionBusyVin, setActionBusyVin] = useState('')
  const [proof, setProof] = useState(null)

  const fallbackBlocks = [
    {
      id: 'inventory',
      title: 'Inventory',
      summary: 'Cars currently on the lot. Uploaded vehicles show on the Billboard.',
      requiredColumns: ['vin', 'year', 'make', 'model', 'price'],
      optionalColumns: [
        'trim',
        'mileage',
        'color',
        'stock_number',
        'image_url',
        'floor_price',
        'oem_map_price',
      ],
      note:
        'Optional: floor_price (dealer floor / min) and oem_map_price (manufacturer MAP). AI replies never quote below the higher of these; $ prices also append the Settings OEM disclaimer. Sample CSV includes both.',
      samplePath: '/api/dealership/crm/inventory/sample',
      uploadPath: '/api/dealership/crm/inventory/upload',
      sampleFilename: 'sample-inventory.csv',
    },
    {
      id: 'leads',
      title: 'Old leads',
      summary:
        'Past buyer list. Rows without consent are imported but not texted. Consented rows queue outreach at 2 msgs/sec, 8 AM–9 PM only.',
      requiredColumns: ['name', 'phone', 'vehicle_interest'],
      optionalColumns: [
        'email',
        'trade_in',
        'tcpa_consent_status',
        'consent_timestamp',
        'consent_source',
        'consent_ip_or_signature',
      ],
      note: 'No consent = imported, but no automatic text. Sample CSV includes consent columns.',
      samplePath: '/api/dealership/crm/leads/sample',
      uploadPath: '/api/dealership/crm/leads/upload',
      sampleFilename: 'sample-leads.csv',
    },
    {
      id: 'sold',
      title: 'Sold',
      summary:
        'Cars sold that day. Removes the car from the Billboard and counts the $31 when matched.',
      requiredColumns: ['buyer_name', 'buyer_phone', 'vin', 'sold_date'],
      optionalColumns: [],
      note: '',
      samplePath: '/api/dealership/crm/sold/sample',
      uploadPath: '/api/dealership/crm/sold/upload',
      sampleFilename: 'sample-sold.csv',
    },
  ]

  const loadHub = useCallback(async () => {
    setLoading(true)
    try {
      const hub = await dealershipCrmService.getCrmHub()
      const hubBlocks = Array.isArray(hub?.blocks) ? hub.blocks : Array.isArray(hub) ? hub : []
      setBlocks(hubBlocks.length ? hubBlocks : fallbackBlocks)
      if (hub?.verifiedSold?.listUrl) setSoldListUrl(hub.verifiedSold.listUrl)
      if (hub?.verifiedSold?.exportUrl) setSoldExportUrl(hub.verifiedSold.exportUrl)
      if (hub?.verifiedSold?.totalFee) setSoldTotalFee(hub.verifiedSold.totalFee)
    } catch (err) {
      setBlocks(fallbackBlocks)
      if (err?.status && err.status !== 404) {
        showToast(err.message || 'Unable to load CSV Hub.', 'error')
      }
    } finally {
      setLoading(false)
    }
  }, [showToast])

  const loadSoldLog = useCallback(async () => {
    setSoldLoading(true)
    try {
      const result = await dealershipCrmService.getSoldAttributionLog({
        page: soldPage,
        limit: SOLD_LOG_PAGE_SIZE,
        listUrl: soldListUrl,
      })
      setSoldRows(result.items || [])
      setSoldTotal(result.total ?? result.items?.length ?? 0)
      setSoldTotalPages(Math.max(1, result.totalPages || 1))
      if (result.totalFee) setSoldTotalFee(result.totalFee)
      if (result.exportUrl) setSoldExportUrl(result.exportUrl)
      if (result.page && result.page !== soldPage) {
        setSoldPage(result.page)
      }
    } catch (err) {
      setSoldRows([])
      setSoldTotal(0)
      setSoldTotalPages(1)
      if (err?.status && err.status !== 404) {
        showToast(err.message || 'Unable to load Verified Sold Cars.', 'error')
      }
    } finally {
      setSoldLoading(false)
    }
  }, [showToast, soldPage, soldListUrl])

  useEffect(() => {
    const t = window.setTimeout(() => void loadHub(), 0)
    return () => window.clearTimeout(t)
  }, [loadHub])

  useEffect(() => {
    const t = window.setTimeout(() => void loadSoldLog(), 0)
    return () => window.clearTimeout(t)
  }, [loadSoldLog])

  const exportSoldLog = async () => {
    setSoldExporting(true)
    try {
      await dealershipCrmService.exportSoldAttributionLog(soldExportUrl)
      showToast('Sold log CSV downloaded.')
    } catch (err) {
      showToast(err.message || 'Unable to export the sold log.', 'error')
    } finally {
      setSoldExporting(false)
    }
  }

  const approveSold = async (row) => {
    if (!row?.vin || actionBusyVin || locked) return
    setActionBusyVin(row.vin)
    try {
      const result = await dealershipCrmService.approveVerifiedSold(row.vin)
      showToast(result.message || 'Approved — $31 billed.')
      void loadSoldLog()
    } catch (err) {
      showToast(err.message || 'Unable to approve this sale.', 'error')
    } finally {
      setActionBusyVin('')
    }
  }

  const disputeSold = async (row) => {
    if (!row?.vin || actionBusyVin || locked) return
    const reason = window.prompt('Dispute reason', 'not our sale')
    if (reason == null) return
    setActionBusyVin(row.vin)
    try {
      const result = await dealershipCrmService.disputeVerifiedSold(
        row.vin,
        reason.trim() || 'not our sale',
      )
      showToast(result.message || 'Disputed — sent to Super Admin.')
      void loadSoldLog()
    } catch (err) {
      showToast(err.message || 'Unable to dispute this sale.', 'error')
    } finally {
      setActionBusyVin('')
    }
  }

  const viewSoldProof = async (row) => {
    if (!row?.vin || proofBusyVin) return
    setProofBusyVin(row.vin)
    setProofOpen(true)

    const fromRow =
      row.proof ||
      (row.fingerprint ||
      row.visitType ||
      row.buyerConfirmed != null ||
      row.attributionTierLabel
        ? {
            vin: row.vin,
            vehicle: row.vehicleTitle,
            sourceBadge: row.sourceBadge || row.source,
            paymentStatus: row.paymentStatus,
            paymentStatusLabel: row.paymentStatusLabel,
            fingerprint: row.fingerprint,
            visitType: row.visitType,
            buyerConfirmed: row.buyerConfirmed,
            attributionTier: row.attributionTier,
            attributionTierLabel: row.attributionTierLabel,
            feeUsd: row.feeUsd,
          }
        : null)

    // Show list fields immediately when present (common Mark Sold / ledger rows)
    if (fromRow) {
      setProof(fromRow)
      setProofLoading(false)
    } else {
      setProof(null)
      setProofLoading(true)
    }

    try {
      const next = await dealershipCrmService.getVerifiedSoldProof(row.vin, row)
      if (next) setProof(next)
    } catch (err) {
      if (!fromRow) {
        setProof(null)
        showToast(
          err?.status === 404
            ? 'Proof route 404 — backend needs GET /api/dealership/crm/verified-sold/:vin/proof'
            : err.message || 'Unable to load billing proof.',
          'error',
        )
      }
    } finally {
      setProofLoading(false)
      setProofBusyVin('')
    }
  }

  const activeBlock = blocks.find((block) => block.id === uploadTarget)

  const downloadSample = async (block) => {
    setBusyKey(`${block.id}-sample`)
    try {
      await dealershipCrmService.downloadCrmSample(block.samplePath, block.sampleFilename)
      showToast('Sample CSV downloaded.')
    } catch (err) {
      showToast(err.message || 'Unable to download the sample.', 'error')
    } finally {
      setBusyKey('')
    }
  }

  const uploadBlock = async (block, file) => {
    if (!file || !block) return
    setBusyKey(block.id)
    try {
      const result = await dealershipCrmService.uploadCrmBlock(block.uploadPath, file)
      const toastText = result.outreachMessage
        ? `${result.message} ${result.outreachMessage}`
        : result.message
      showToast(toastText)
      setReports((prev) => ({ ...prev, [block.id]: result }))
      setUploadTarget('')
      if (block.id === 'sold') {
        if (soldPage === 1) void loadSoldLog()
        else setSoldPage(1)
      }
    } catch (err) {
      showToast(err.message || `Unable to upload ${block.title}.`, 'error')
    } finally {
      setBusyKey('')
    }
  }

  const closeUpload = () => {
    if (busyKey && !busyKey.endsWith('-sample')) return
    setUploadTarget('')
  }

  // Stable order: Inventory → Old leads → Sold
  const orderedBlocks = ['inventory', 'leads', 'sold']
    .map((id) => blocks.find((block) => block.id === id))
    .filter(Boolean)
  const displayBlocks = orderedBlocks.length ? orderedBlocks : blocks

  return (
    <div className="mx-auto w-full max-w-6xl">
      <Breadcrumbs />
      <PageHeader
        title="CSV Hub"
        description={
          locked
            ? 'View-only CSV Hub. Ask a Dealership Admin to upload files.'
            : 'Upload Inventory, Old leads, and Sold files. Download a sample for each first.'
        }
      />
      {locked ? (
        <p className="mb-4 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-muted)] px-3 py-2 text-sm text-[var(--text-secondary)]">
          View only — uploads are disabled for Salesperson.
        </p>
      ) : null}

      {loading ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <LoadingSpinner label="Loading CSV Hub…" />
        </div>
      ) : (
        <div className="grid gap-5">
          {displayBlocks.map((block) => (
            <div key={block.id} className="grid gap-3">
              <HubBlockCard
                block={block}
                busy={busyKey === block.id}
                sampleBusy={busyKey === `${block.id}-sample`}
                disabled={Boolean(busyKey)}
                hideUpload={locked}
                onUpload={() => setUploadTarget(block.id)}
                onSample={() => void downloadSample(block)}
              />
              <RowReportCard
                title={`Last ${block.title} upload`}
                report={reports[block.id]}
                onDismiss={() =>
                  setReports((prev) => {
                    const next = { ...prev }
                    delete next[block.id]
                    return next
                  })
                }
              />
            </div>
          ))}

          <VerifiedSoldCarsCard
            rows={soldRows}
            loading={soldLoading}
            exporting={soldExporting}
            page={soldPage}
            totalPages={soldTotalPages}
            total={soldTotal}
            totalFee={soldTotalFee}
            proofBusyVin={proofBusyVin}
            actionBusyVin={actionBusyVin}
            readOnly={locked}
            onExport={() => void exportSoldLog()}
            onPrev={() => setSoldPage((current) => Math.max(1, current - 1))}
            onNext={() => setSoldPage((current) => Math.min(soldTotalPages, current + 1))}
            onViewProof={(row) => void viewSoldProof(row)}
            onApprove={(row) => void approveSold(row)}
            onDispute={(row) => void disputeSold(row)}
          />
        </div>
      )}

      <CsvUploadModal
        open={Boolean(activeBlock)}
        title={activeBlock ? `Upload ${activeBlock.title}` : 'Upload CSV'}
        hint={
          activeBlock?.id === 'leads'
            ? 'Drop the old-leads CSV here. Rows without consent are imported but not texted. Consented rows queue outreach at 2 msgs/sec (8 AM–9 PM).'
            : 'Drop the CSV here, or choose the file from this computer. It is sent when you click Upload.'
        }
        uploading={Boolean(activeBlock && busyKey === activeBlock.id)}
        onClose={closeUpload}
        onUpload={(file) => void uploadBlock(activeBlock, file)}
      />

      <ProofModal
        open={proofOpen}
        proof={proof}
        loading={proofLoading}
        onClose={() => {
          if (proofLoading) return
          setProofOpen(false)
          setProof(null)
        }}
      />
    </div>
  )
}
