import { useCallback, useEffect, useState } from 'react'
import { FileText, Printer, ShieldCheck } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import Select from '../../components/common/Select'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import EmptyState from '../../components/ui/EmptyState'
import { useToast } from '../../hooks/useToast'
import superAdminBillingService from '../../services/api/superAdminBillingService'
import superAdminScreen4Service from '../../services/api/superAdminScreen4Service'

function money(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '$0'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n)
}

function MetricCard({ label, value, hint }) {
  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] px-3 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold text-[var(--text-primary)]">{value}</p>
      {hint ? <p className="mt-1 text-xs text-[var(--text-secondary)]">{hint}</p> : null}
    </div>
  )
}

/**
 * F1 — security-status
 * F2 — rooftop + 30/37 + Generate
 * F3 — 8 numbers + scorecard + Print
 * F4 — review flags, drift/insider, verify chain, PQC
 */
export default function SuperAdminPilotReportPage() {
  const { showToast } = useToast()
  const [rooftops, setRooftops] = useState([])
  const [dealershipId, setDealershipId] = useState('')
  const [days, setDays] = useState(30)
  const [loadingRooftops, setLoadingRooftops] = useState(true)
  const [reportLoading, setReportLoading] = useState(false)
  const [report, setReport] = useState(null)

  const [security, setSecurity] = useState(null)
  const [securityLoading, setSecurityLoading] = useState(false)
  const [flags, setFlags] = useState([])
  const [flagsLoading, setFlagsLoading] = useState(false)
  const [flagBusyId, setFlagBusyId] = useState('')
  const [drift, setDrift] = useState({ driftItems: [], insiderItems: [] })
  const [driftLoading, setDriftLoading] = useState(false)
  const [chain, setChain] = useState(null)
  const [chainBusy, setChainBusy] = useState(false)

  const loadRooftops = useCallback(async () => {
    setLoadingRooftops(true)
    try {
      const items = await superAdminBillingService.getBillingRooftops()
      setRooftops(items)
      setDealershipId((current) => current || items[0]?.id || '')
    } catch (err) {
      setRooftops([])
      showToast(err.message || 'Unable to load rooftops.', 'error')
    } finally {
      setLoadingRooftops(false)
    }
  }, [showToast])

  const loadSecurityPane = useCallback(
    async (id) => {
      setSecurityLoading(true)
      setFlagsLoading(true)
      setDriftLoading(true)
      try {
        const [status, reviewFlags, alerts] = await Promise.all([
          superAdminScreen4Service.getScreen4SecurityStatus(id),
          superAdminScreen4Service.getScreen4ReviewFlags({
            dealershipId: id,
            status: 'open',
          }),
          superAdminScreen4Service.getScreen4DriftInsider(id),
        ])
        setSecurity(status)
        setFlags(reviewFlags)
        setDrift(alerts)
      } catch (err) {
        setSecurity(null)
        setFlags([])
        setDrift({ driftItems: [], insiderItems: [] })
        showToast(err.message || 'Unable to load Screen 4 security data.', 'error')
      } finally {
        setSecurityLoading(false)
        setFlagsLoading(false)
        setDriftLoading(false)
      }
    },
    [showToast],
  )

  useEffect(() => {
    const t = window.setTimeout(() => void loadRooftops(), 0)
    return () => window.clearTimeout(t)
  }, [loadRooftops])

  useEffect(() => {
    if (!dealershipId) return undefined
    setChain(null)
    const t = window.setTimeout(() => void loadSecurityPane(dealershipId), 0)
    return () => window.clearTimeout(t)
  }, [dealershipId, loadSecurityPane])

  useEffect(() => {
    setReport(null)
  }, [dealershipId, days])

  const generateReport = async () => {
    if (!dealershipId) {
      showToast('Select a rooftop first.', 'error')
      return
    }
    setReportLoading(true)
    try {
      const next = await superAdminScreen4Service.getScreen4PilotReport({
        dealershipId,
        days,
      })
      setReport(next)
      showToast(`Pilot report ready (Last ${days} Days).`)
    } catch (err) {
      setReport(null)
      showToast(err.message || 'Unable to generate pilot report.', 'error')
    } finally {
      setReportLoading(false)
    }
  }

  const verifyChain = async () => {
    if (!dealershipId) {
      showToast('Select a rooftop first.', 'error')
      return
    }
    setChainBusy(true)
    try {
      const result = await superAdminScreen4Service.verifyScreen4Chain(dealershipId)
      setChain(result)
      showToast(
        result.valid
          ? `Chain valid (${result.verifiedCount} row${result.verifiedCount === 1 ? '' : 's'}).`
          : `Chain broken${result.reason ? `: ${result.reason}` : ''}.`,
        result.valid ? 'success' : 'error',
      )
    } catch (err) {
      setChain(null)
      showToast(err.message || 'Unable to verify chain.', 'error')
    } finally {
      setChainBusy(false)
    }
  }

  const markReviewed = async (flagId) => {
    setFlagBusyId(flagId)
    try {
      const result = await superAdminScreen4Service.markScreen4ReviewFlag(flagId, 'reviewed')
      setFlags((current) => current.filter((row) => row.id !== flagId))
      showToast(result.message)
    } catch (err) {
      showToast(err.message || 'Unable to update flag.', 'error')
    } finally {
      setFlagBusyId('')
    }
  }

  const printScorecard = () => {
    if (!report) {
      showToast('Generate a report first.', 'error')
      return
    }
    window.print()
  }

  const rooftopOptions = rooftops.map((row) => ({
    value: row.id,
    label: row.name,
  }))

  const n = report?.numbers
  const sc = report?.scorecard

  const scorecardRows = n
    ? [
        ['Average Speed-to-Lead', '15–45 mins', 'Under 30 sec', `${n.avgSpeedToLeadSec} sec`],
        [
          'Two-Way Buyer Reply Rate',
          '15%–20%',
          '35%+ (Fresh) / 12%+ (Aged)',
          `${n.twoWayReplyRatePct}%`,
        ],
        [
          'Hard Appointments Booked',
          '—',
          '15%–20% of engaged',
          `${n.hardAppointmentsSet} appts`,
        ],
        [
          'Verified Showroom Visits (HERE)',
          '—',
          '50%+ show rate',
          `${n.verifiedShowroomVisits} visits`,
        ],
        ['Verified Cars Sold', '—', 'Incremental lift', `${n.verifiedCarsSold} cars`],
        ['Carrier Opt-Out (STOP) Rate', '3%–5%', 'Under 2.0%', `${n.optOutRatePct}%`],
        [
          'OEM / Floor Price Violations',
          '—',
          '0 leaks',
          `${n.oemFloorViolations} leaks`,
        ],
        [
          'Human Escalation Rate',
          '—',
          'Keep low / controlled',
          `${n.humanEscalationRatePct}%`,
        ],
      ]
    : []

  return (
    <div className="pilot-report-page mx-auto w-full max-w-6xl space-y-4">
      <style>{`
        @media print {
          @page { size: letter portrait; margin: 0.45in; }
          html, body {
            background: #fff !important;
            color: #111 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          body * { visibility: hidden !important; }
          #pilot-scorecard,
          #pilot-scorecard * {
            visibility: visible !important;
          }
          #pilot-scorecard {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            box-shadow: none !important;
            background: #fff !important;
            font-size: 11px !important;
            line-height: 1.35 !important;
          }
          #pilot-scorecard h2 { font-size: 16px !important; margin: 0 0 2px !important; }
          #pilot-scorecard table { width: 100% !important; border-collapse: collapse !important; }
          #pilot-scorecard th,
          #pilot-scorecard td {
            padding: 4px 6px !important;
            border-bottom: 1px solid #ddd !important;
            font-size: 10.5px !important;
          }
          #pilot-scorecard .print-compact { margin: 0.35rem 0 !important; padding: 0.5rem 0.65rem !important; }
          .print-hidden-block { display: none !important; }
        }
      `}</style>

      <div className="print-hidden-block space-y-4">
        <Breadcrumbs />
        <PageHeader
          title="Pilot Report"
          description="Screen 4 — GM scorecard, review flags, drift/insider alerts, and rooftop chain verification."
        />

        <Card className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[14rem] flex-1">
              <Select
                label="Rooftop"
                name="dealershipId"
                value={dealershipId}
                onChange={(event) => setDealershipId(event.target.value)}
                options={rooftopOptions}
                placeholder={loadingRooftops ? 'Loading rooftops…' : 'Select rooftop'}
                disabled={loadingRooftops || rooftops.length === 0}
              />
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium text-[var(--text-primary)]">Window</p>
              <div className="flex rounded-[var(--radius-md)] border border-[var(--border-default)] p-1">
                {[30, 37].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`rounded-[var(--radius-sm)] px-3 py-1.5 text-sm font-medium ${
                      days === value
                        ? 'bg-[var(--brand-accent)] text-white'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                    }`}
                    onClick={() => setDays(value)}
                  >
                    Last {value} Days
                  </button>
                ))}
              </div>
            </div>
            <Button
              onClick={() => void generateReport()}
              disabled={reportLoading || !dealershipId || loadingRooftops}
            >
              {reportLoading ? <LoadingSpinner size={14} /> : <FileText size={16} />}
              Generate 30-Day Pilot Report
            </Button>
            <Button variant="secondary" onClick={printScorecard} disabled={!report}>
              <Printer size={16} />
              Print
            </Button>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Use Last 37 Days near month-end so late VIN drops still clear the 7-day sold window.
            Print opens a 1-page GM scorecard (Letter).
          </p>
        </Card>
      </div>

      {reportLoading ? (
        <Card className="print-hidden-block">
          <div className="flex justify-center py-10">
            <LoadingSpinner label="Generating pilot report…" />
          </div>
        </Card>
      ) : null}

      {report && n && sc ? (
        <>
          <Card className="print-hidden-block space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  The 8 numbers — {report.dealershipName}
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">{report.periodLabel}</p>
              </div>
              <Badge variant="ready">Generated</Badge>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard
                label="Avg speed-to-lead"
                value={`${n.avgSpeedToLeadSec} sec`}
                hint="8 AM–9 PM local only"
              />
              <MetricCard label="Two-way reply rate" value={`${n.twoWayReplyRatePct}%`} />
              <MetricCard label="Hard appointments" value={n.hardAppointmentsSet} />
              <MetricCard label="Showroom visits (HERE)" value={n.verifiedShowroomVisits} />
              <MetricCard label="Verified cars sold" value={n.verifiedCarsSold} />
              <MetricCard label="Opt-out (STOP) rate" value={`${n.optOutRatePct}%`} />
              <MetricCard label="OEM / floor leaks" value={n.oemFloorViolations} hint="Must be 0" />
              <MetricCard label="Human escalation rate" value={`${n.humanEscalationRatePct}%`} />
            </div>
          </Card>

          <Card className="space-y-4" id="pilot-scorecard" padding>
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Model 31 — 30-Day Pilot Performance Scorecard
              </p>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                {report.dealershipName}
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Pilot period: {report.periodLabel}
                {report.preparedFor ? ` · Prepared for ${report.preparedFor}` : ''}
              </p>
            </div>

            <p className="text-sm text-[var(--text-secondary)] print-compact">
              Over the past {report.days} days, Model 31 handled 24/7 inbound SMS, email, and
              aged-lead follow-ups for {report.dealershipName}, converting online shoppers into
              confirmed showroom appointments and verified vehicle sales—with zero pricing or OEM
              compliance violations.
            </p>

            <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-default)]">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-[var(--bg-app)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-2">Performance metric</th>
                    <th className="px-3 py-2">Industry baseline</th>
                    <th className="px-3 py-2">Model 31 target</th>
                    <th className="px-3 py-2">Your result</th>
                  </tr>
                </thead>
                <tbody>
                  {scorecardRows.map(([metric, baseline, target, result]) => (
                    <tr key={metric} className="border-t border-[var(--border-default)]">
                      <td className="px-3 py-2 font-medium">{metric}</td>
                      <td className="px-3 py-2 text-[var(--text-secondary)]">{baseline}</td>
                      <td className="px-3 py-2 text-[var(--text-secondary)]">{target}</td>
                      <td className="px-3 py-2 font-semibold">{result}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="print-compact space-y-2 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-muted)] p-4 text-sm">
              <p className="font-semibold text-[var(--text-primary)]">ROI breakdown</p>
              <p>
                Verified incremental vehicles sold: <strong>{sc.verifiedCarsSold}</strong> units
              </p>
              <p>
                Estimated store gross profit (~$2,500/unit):{' '}
                <strong>{money(sc.estimatedGrossProfitUsd)}</strong>
              </p>
              <p>
                Model 31 performance fee ($31 × sold): <strong>{money(sc.model31FeeUsd)}</strong>
                {sc.feeWaived ? (
                  <>
                    {' '}
                    — <strong>$31 waived for the pilot</strong>
                  </>
                ) : null}
              </p>
              <p>
                Net return multiple: <strong>{sc.netReturnMultiple}x ROI</strong>
              </p>
            </div>

            <div className="print-compact space-y-1 text-sm">
              <p className="font-semibold text-[var(--text-primary)]">Next steps to go live</p>
              <ol className="list-decimal space-y-1 pl-5 text-[var(--text-secondary)]">
                {sc.nextSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>
          </Card>
        </>
      ) : !reportLoading ? (
        <Card className="print-hidden-block">
          <EmptyState
            icon={FileText}
            title="No pilot report yet"
            description="Select a rooftop, choose 30 or 37 days, then click Generate 30-Day Pilot Report."
          />
        </Card>
      ) : null}

      <Card className="print-hidden-block space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Security — Screen 4
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              PQC status, toxicity review flags, drift / insider alerts, and rooftop chain verify.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={chainBusy || !dealershipId}
            onClick={() => void verifyChain()}
          >
            {chainBusy ? <LoadingSpinner size={14} /> : <ShieldCheck size={16} />}
            Verify rooftop chain
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="PQC ready"
            value={securityLoading ? '…' : security?.ready ? 'Yes' : security ? 'No' : '—'}
          />
          <MetricCard
            label="Active key"
            value={securityLoading ? '…' : security?.activeKeyVersion || '—'}
          />
          <MetricCard
            label="Ledger signed"
            value={securityLoading ? '…' : security?.ledgerSignedCount ?? '—'}
          />
          <MetricCard
            label="Audit signed"
            value={securityLoading ? '…' : security?.auditSignedCount ?? '—'}
          />
        </div>

        {chain ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={chain.valid ? 'ready' : 'error'}>
              {chain.valid ? '✅ valid' : '❌ broken'}
            </Badge>
            <span className="text-sm text-[var(--text-secondary)]">
              {chain.verifiedCount} verified row{chain.verifiedCount === 1 ? '' : 's'}
              {chain.reason ? ` · ${chain.reason}` : ''}
              {chain.valid && chain.verifiedCount === 0
                ? ' · no chained rows yet (OK)'
                : ''}
            </span>
          </div>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Review flags (angry buyers)
            </h3>
            {flagsLoading ? (
              <div className="flex justify-center py-6">
                <LoadingSpinner size={18} />
              </div>
            ) : flags.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">No open review flags.</p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-auto">
                {flags.map((flag) => (
                  <div
                    key={flag.id}
                    className="rounded-[var(--radius-md)] border border-[var(--border-default)] px-3 py-2 text-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{flag.dealershipName}</p>
                        <p className="text-[var(--text-secondary)]">{flag.messageText || '—'}</p>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                          Toxicity {flag.toxicityScore} · {flag.createdAt || '—'}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={flagBusyId === flag.id}
                        onClick={() => void markReviewed(flag.id)}
                      >
                        {flagBusyId === flag.id ? <LoadingSpinner size={14} /> : null}
                        Mark reviewed
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Drift + insider alerts
            </h3>
            {driftLoading ? (
              <div className="flex justify-center py-6">
                <LoadingSpinner size={18} />
              </div>
            ) : drift.driftItems.length + drift.insiderItems.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No drift or insider alerts (empty is OK).
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-auto">
                {[...drift.driftItems, ...drift.insiderItems].map((item) => (
                  <div
                    key={item.id}
                    className="rounded-[var(--radius-md)] border border-[var(--border-default)] px-3 py-2 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={item.kind === 'insider' ? 'error' : 'pending'}>
                        {item.kind === 'insider' ? 'Insider' : 'Drift'}
                      </Badge>
                      <span className="font-medium">{item.title}</span>
                    </div>
                    <p className="mt-1 text-[var(--text-secondary)]">
                      {item.dealershipName} · {item.message || '—'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  )
}
