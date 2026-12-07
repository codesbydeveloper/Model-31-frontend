import { useCallback, useEffect, useState } from 'react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import DataTable from '../../components/common/DataTable'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import Badge from '../../components/common/Badge'
import { useToast } from '../../hooks/useToast'
import {
  formatMoney,
  getInventoryManagerInventoryPage,
} from '../../services/api/inventoryManagerService'

const PAGE_SIZE = 10

export default function DealershipInventoryPage() {
  const { showToast } = useToast()
  const [cars, setCars] = useState([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await getInventoryManagerInventoryPage({ page, limit: PAGE_SIZE })
      setCars(result.items)
      setTotal(result.total)
      if (result.items.length === 0 && page > 1) {
        setPage((current) => Math.max(1, current - 1))
      }
    } catch (err) {
      setCars([])
      setTotal(0)
      showToast(err.message || 'Unable to load inventory.', 'error')
    } finally {
      setLoading(false)
    }
  }, [page, showToast])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  return (
    <div className="mx-auto w-full max-w-6xl">
      <Breadcrumbs />
      <PageHeader
        title="Inventory"
        description="Cars saved for this dealership. AI price replies never go below Floor or MAP."
      />
      <Card>
        {loading ? (
          <div className="flex min-h-[30vh] items-center justify-center">
            <LoadingSpinner size={32} />
          </div>
        ) : (
          <DataTable
            rows={cars.map((car, index) => ({
              ...car,
              srNo: (page - 1) * PAGE_SIZE + index + 1,
            }))}
            rowKey="id"
            page={page}
            pageSize={PAGE_SIZE}
            totalItems={total}
            onPageChange={setPage}
            showPagination={total > PAGE_SIZE}
            emptyTitle="No vehicles."
            emptyDescription="Cars added for this dealership will appear here."
            columns={[
              {
                key: 'srNo',
                label: 'Sr No',
                className: 'text-center',
                cellClassName: 'text-center',
              },
              {
                key: 'vin',
                label: 'VIN',
                className: 'text-center',
                cellClassName: 'text-center',
                render: (row) => row.vin || '—',
              },
              {
                key: 'stockNumber',
                label: 'Stock No',
                className: 'text-center',
                cellClassName: 'text-center',
                render: (row) => row.stockNumber || '—',
              },
              { key: 'year', label: 'Year', render: (row) => row.year || '—' },
              { key: 'make', label: 'Make', render: (row) => row.make || '—' },
              { key: 'model', label: 'Model', render: (row) => row.model || '—' },
              {
                key: 'price',
                label: 'Price',
                render: (row) => formatMoney(row.price),
              },
              {
                key: 'floorPrice',
                label: 'Floor',
                render: (row) =>
                  row.floorPrice == null && row.minPrice == null
                    ? '—'
                    : formatMoney(row.floorPrice ?? row.minPrice),
              },
              {
                key: 'oemMapPrice',
                label: 'MAP',
                render: (row) => (row.oemMapPrice == null ? '—' : formatMoney(row.oemMapPrice)),
              },
              {
                key: 'status',
                label: 'Status',
                className: 'text-center',
                cellClassName: 'text-center',
                render: (row) => (
                  <Badge
                    variant={
                      String(row.status).toLowerCase() === 'live'
                        ? 'ready'
                        : String(row.status).toLowerCase() === 'sold'
                          ? 'error'
                          : 'pending'
                    }
                  >
                    {row.status || '—'}
                  </Badge>
                ),
              },
            ]}
          />
        )}
      </Card>
    </div>
  )
}
