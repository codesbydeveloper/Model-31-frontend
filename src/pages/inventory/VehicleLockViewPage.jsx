import { useCallback, useEffect, useState } from 'react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import DataTable from '../../components/common/DataTable'
import StatusBadge from '../../components/common/StatusBadge'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import { useToast } from '../../hooks/useToast'
import securityService from '../../services/api/securityService'

export default function VehicleLockViewPage() {
  const { showToast } = useToast()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setRows(await securityService.getLocks())
    } catch (err) {
      setRows([])
      showToast(err.message || 'Unable to load vehicle locks.', 'error')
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
        title="Vehicle Locks"
        description="View vehicles temporarily held for customers and their lock expiry status."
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
            emptyTitle="No vehicles are currently held."
            emptyDescription="Temporary vehicle locks for customers will appear here."
            columns={[
              { key: 'stockNumber', label: 'Stock #' },
              { key: 'vehicle', label: 'Vehicle' },
              { key: 'vin', label: 'VIN', render: (row) => <span className="font-mono text-xs">{row.vin}</span> },
              { key: 'customer', label: 'Customer / lead' },
              { key: 'leadId', label: 'Lead ID' },
              { key: 'expiresAt', label: 'Expires at' },
              {
                key: 'status',
                label: 'Lock status',
                render: (row) => <StatusBadge status={row.status} />,
              },
            ]}
          />
        )}
      </Card>
    </div>
  )
}
