import { useCallback, useEffect, useRef, useState } from 'react'
import { Car, Download, FileSpreadsheet, Receipt, Upload, Users, X } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import { useToast } from '../../hooks/useToast'
import dealershipCrmService from '../../services/api/dealershipCrmService'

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

  const fallbackBlocks = [
    {
      id: 'inventory',
      title: 'Inventory',
      summary: 'Cars currently on the lot. Uploaded vehicles show on the Billboard.',
      requiredColumns: ['vin', 'year', 'make', 'model', 'price'],
      optionalColumns: ['trim', 'mileage', 'color', 'stock_number', 'image_url'],
      note: '',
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
      const hubBlocks = await dealershipCrmService.getCrmHub()
      setBlocks(hubBlocks?.length ? hubBlocks : fallbackBlocks)
    } catch (err) {
      setBlocks(fallbackBlocks)
      if (err?.status && err.status !== 404) {
        showToast(err.message || 'Unable to load CSV Hub.', 'error')
      }
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    const t = window.setTimeout(() => void loadHub(), 0)
    return () => window.clearTimeout(t)
  }, [loadHub])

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
    </div>
  )
}
