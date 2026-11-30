import { useCallback, useEffect, useState } from 'react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import DataTable from '../../components/common/DataTable'
import Badge from '../../components/common/Badge'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import { useToast } from '../../hooks/useToast'
import securityService from '../../services/api/securityService'

function eventVariant(eventType) {
  if (eventType === 'Blocked price') return 'error'
  if (eventType === 'Manager approval') return 'ready'
  return 'pending'
}

export default function AuditLogPage() {
  const { showToast } = useToast()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setRows(await securityService.getAudit())
    } catch (err) {
      setRows([])
      showToast(err.message || 'Unable to load the audit log.', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  return (
    <div className="mx-auto w-full max-w-7xl">
      <Breadcrumbs />
      <PageHeader
        title="Audit Log"
        description="Review recorded AI decisions, safeguards, vehicle locks, authorizations, and approvals."
      />

      <Card>
        {loading ? (
          <div className="flex justify-center py-16">
            <LoadingSpinner size={28} />
          </div>
        ) : (
          <DataTable
            rows={rows}
            rowKey="id"
            emptyTitle="No audit events have been recorded."
            emptyDescription="AI quote decisions, blocked prices, car locks, appointment authorizations, and manager approvals will appear here."
            columns={[
              { key: 'occurredAt', label: 'Date and time' },
              {
                key: 'eventType',
                label: 'Event',
                render: (row) => <Badge variant={eventVariant(row.eventType)}>{row.eventType}</Badge>,
              },
              { key: 'details', label: 'Decision / details' },
              { key: 'relatedRecord', label: 'Related record' },
              { key: 'actor', label: 'Actor' },
            ]}
          />
        )}
      </Card>
    </div>
  )
}
