import { useCallback, useEffect, useRef, useState } from 'react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import DataTable from '../../components/common/DataTable'
import StatusBadge from '../../components/common/StatusBadge'
import Button from '../../components/common/Button'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import { useToast } from '../../hooks/useToast'
import { useAuth } from '../../hooks/useAuth'
import securityService, { canManageSecurity } from '../../services/api/securityService'

export default function InventoryBatchHistoryPage() {
  const { showToast } = useToast()
  const { user } = useAuth()
  const canUpload = canManageSecurity(user?.role)
  const fileRef = useRef(null)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setRows(await securityService.getBatches())
    } catch (err) {
      setRows([])
      showToast(err.message || 'Unable to load inventory uploads.', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const upload = async (file) => {
    if (!file) return
    setUploading(true)
    try {
      const message = await securityService.uploadSecureInventory(file)
      showToast(message)
      await load()
    } catch (err) {
      showToast(err.message || 'Unable to upload the inventory file.', 'error')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <Breadcrumbs />
      <PageHeader
        title="Inventory Batch History"
        description="Review the outcome and source details for each inventory upload."
        actions={
          canUpload ? (
            <>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(event) => void upload(event.target.files?.[0])}
              />
              <Button onClick={() => fileRef.current?.click()} disabled={uploading}>
                {uploading ? 'Uploading...' : 'Upload CSV'}
              </Button>
            </>
          ) : null
        }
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
            emptyTitle="No inventory uploads have been recorded."
            emptyDescription="Completed inventory-file uploads will appear here."
            columns={[
              { key: 'fileName', label: 'Uploaded file' },
              {
                key: 'status',
                label: 'File status',
                render: (row) => <StatusBadge status={row.status} />,
              },
              { key: 'accepted', label: 'Accepted' },
              { key: 'rejected', label: 'Rejected' },
              { key: 'duplicates', label: 'Duplicates' },
              {
                key: 'checksum',
                label: 'Checksum',
                render: (row) => <span className="font-mono text-xs">{row.checksum || '—'}</span>,
              },
              { key: 'uploadedAt', label: 'Upload date' },
              { key: 'source', label: 'Source' },
            ]}
          />
        )}
      </Card>
    </div>
  )
}
