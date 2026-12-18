import { useCallback, useEffect, useState } from 'react'
import { Car, Check, ChevronLeft, ChevronRight, Copy, Download, MessageSquareText, QrCode } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import SearchInput from '../../components/common/SearchInput'
import PageLoader from '../../components/common/PageLoader'
import EmptyState from '../../components/ui/EmptyState'
import MySocialBillboardCard from '../../components/salesperson/MySocialBillboardCard'
import BillboardVehicleShareButtons from '../../components/billboard/BillboardVehicleShareButtons'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../hooks/useToast'
import billboardService from '../../services/api/billboardService'
import { getMyBillboardLink } from '../../services/api/salespersonPortalService'

const PLATFORMS = [
  { value: 'facebookInstagram', label: 'Facebook / Instagram' },
  { value: 'x', label: 'X' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'youtube', label: 'YouTube' },
]

const PAGE_SIZE = 9

function visiblePages(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1)
  }
  const start = Math.max(1, Math.min(current - 2, total - 4))
  const end = Math.min(total, start + 4)
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
}

export default function SalespersonBillboardPage() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const [myLink, setMyLink] = useState(null)
  const [kit, setKit] = useState(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [platform, setPlatform] = useState('facebookInstagram')
  const [copiedKey, setCopiedKey] = useState('')
  const [failedPhotos, setFailedPhotos] = useState({})
  const [downloadingQr, setDownloadingQr] = useState('')
  const [page, setPage] = useState(1)
  const [debouncedSearch, setDebouncedSearch] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const mine = await getMyBillboardLink()
      setMyLink(mine)
      const result = await billboardService.getBillboardKit({
        dealerName: mine?.dealershipName || user?.dealership || '',
        page,
        limit: PAGE_SIZE,
        search: debouncedSearch,
        repCode: mine?.code || mine?.repCode || '',
      })
      setKit(result)
      if (result?.pagination?.totalPages > 0 && page > result.pagination.totalPages) {
        setPage(result.pagination.totalPages)
      }
    } catch (err) {
      setKit(null)
      showToast(err.message || 'Unable to load your Billboard kit.', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast, user?.dealership, page, debouncedSearch])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const copy = async (text, key) => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      showToast('Copied.')
      window.setTimeout(() => setCopiedKey(''), 2000)
    } catch {
      showToast('Unable to copy. Select the text and copy it by hand.', 'error')
    }
  }

  const downloadQr = async (url, filename, key) => {
    if (!url || downloadingQr) return
    setDownloadingQr(key)
    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error('QR image request failed')
      const blob = await response.blob()
      const objectUrl = window.URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.URL.revokeObjectURL(objectUrl)
      showToast('QR code downloaded.')
    } catch {
      window.open(url, '_blank', 'noopener')
      showToast('QR code opened in a new tab. Save it from there.')
    } finally {
      setDownloadingQr('')
    }
  }

  const vehicles = kit?.vehicles || []
  const totalItems = kit?.pagination?.total ?? kit?.totalVehicles ?? vehicles.length
  const totalPages = Math.max(1, kit?.pagination?.totalPages || Math.ceil(totalItems / PAGE_SIZE))
  const currentPage = Math.min(Math.max(1, kit?.pagination?.page || page), totalPages)
  const pageStart = (currentPage - 1) * PAGE_SIZE
  const repCode = myLink?.code || myLink?.repCode || kit?.repCode || ''
  const dealerId =
    kit?.dealerId || myLink?.dealershipId || user?.dealershipId || ''

  return (
    <div className="mx-auto w-full max-w-7xl pb-20 md:pb-0">
      <Breadcrumbs />
      <PageHeader
        title="My Social Billboard"
        description="Your personal link and car posts use your code, so buyers who text are locked to you."
      />

      <div className="mb-4">
        <MySocialBillboardCard
          showOpenBillboard={false}
          bioLink={kit?.bioLink || ''}
          bioText={kit?.bioText || ''}
          dealerId={kit?.dealerId || myLink?.dealershipId || user?.dealershipId || ''}
        />
      </div>

      {loading ? (
        <PageLoader label="Loading your car posts…" />
      ) : !kit ? (
        <EmptyState
          icon={QrCode}
          title="Car posts unavailable"
          description="Your Billboard kit could not be loaded. Check with the dealership admin that the store text number is connected."
        />
      ) : (
        <div className="grid gap-4">
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Car posts</h2>
              {repCode ? <Badge variant="neutral">{repCode}</Badge> : null}
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              Every car link and QR below opens a friendly text with your tag
              {repCode ? ` ([Ref: ${repCode}])` : ''}.
            </p>
          </Card>

          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search stock, car, or VIN"
              className="sm:max-w-xs"
            />
            <div className="flex flex-wrap gap-2" role="group" aria-label="Caption platform">
              {PLATFORMS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setPlatform(item.value)}
                  className={`rounded-lg border px-3 py-2 text-sm ${
                    platform === item.value
                      ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)]/10 text-[var(--text-primary)]'
                      : 'border-[var(--border-default)] text-[var(--text-secondary)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              {totalItems} car{totalItems === 1 ? '' : 's'}
            </p>
          </div>

          {vehicles.length === 0 ? (
            <EmptyState
              icon={Car}
              title={totalItems === 0 && !debouncedSearch ? 'No cars in the kit yet' : 'No cars match that search'}
              description={
                totalItems === 0 && !debouncedSearch
                  ? 'When inventory is live, each car gets a caption, text link, and QR with your code.'
                  : 'Try a different stock number, car, or VIN.'
              }
            />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {vehicles.map((car) => {
                  const caption = car.captions?.[platform] || ''
                  const captionKey = `${car.id}-caption`
                  const linkKey = `${car.id}-link`
                  return (
                    <Card key={car.id} padding={false} className="flex flex-col gap-3 overflow-hidden">
                      {car.photoUrl && !failedPhotos[car.id] ? (
                        <img
                          src={car.photoUrl}
                          alt={car.title}
                          className="h-40 w-full object-cover"
                          onError={() =>
                            setFailedPhotos((current) => ({ ...current, [car.id]: true }))
                          }
                        />
                      ) : (
                        <div className="flex h-40 items-center justify-center bg-[var(--bg-muted)] text-[var(--text-muted)]">
                          <Car size={32} />
                        </div>
                      )}
                      <div className="flex flex-1 flex-col gap-3 px-4 pb-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                              {car.title}
                            </h3>
                            <Badge variant="neutral">Stock {car.stockNumber}</Badge>
                          </div>
                          <p className="mt-1 text-sm text-[var(--text-secondary)]">
                            {car.priceText} • {car.milesText}
                          </p>
                        </div>

                        <div className="flex items-start gap-3">
                          {car.qrCodeUrl ? (
                            <img
                              src={car.qrCodeUrl}
                              alt={`QR code for stock ${car.stockNumber}`}
                              className="h-24 w-24 shrink-0 rounded-lg border border-[var(--border-default)] bg-white p-1"
                            />
                          ) : null}
                          <p className="whitespace-pre-wrap text-xs leading-5 text-[var(--text-secondary)]">
                            {caption || 'Caption unavailable for this car.'}
                          </p>
                        </div>

                        <div className="mt-auto grid grid-cols-2 gap-2">
                          <BillboardVehicleShareButtons
                            dealerId={dealerId}
                            repCode={repCode || 'DEALER'}
                            car={car}
                            captionText={caption}
                          />
                          <Button
                            size="sm"
                            variant="secondary"
                            className="w-full justify-center gap-1.5 px-2"
                            disabled={!caption}
                            onClick={() => copy(caption, captionKey)}
                          >
                            {copiedKey === captionKey ? <Check size={14} /> : <Copy size={14} />}
                            Copy caption
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            className="w-full justify-center gap-1.5 px-2"
                            disabled={!car.smsDeepLink}
                            onClick={() => copy(car.smsDeepLink, linkKey)}
                          >
                            {copiedKey === linkKey ? <Check size={14} /> : <Copy size={14} />}
                            Copy text link
                          </Button>
                          {car.smsDeepLink ? (
                            <a
                              href={car.smsDeepLink}
                              className="btn btn-sm btn-primary no-underline w-full justify-center gap-1.5 px-2"
                            >
                              <MessageSquareText size={14} />
                              Open text
                            </a>
                          ) : (
                            <span />
                          )}
                          {car.qrCodeUrl ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="w-full justify-center gap-1.5 px-2"
                              disabled={downloadingQr === car.id}
                              onClick={() =>
                                downloadQr(
                                  car.qrCodeUrl,
                                  `billboard-${car.stockNumber || car.id}-qr.png`,
                                  car.id,
                                )
                              }
                            >
                              <Download size={14} />
                              {downloadingQr === car.id ? 'Downloading...' : 'Download QR'}
                            </Button>
                          ) : (
                            <span />
                          )}
                        </div>
                      </div>
                    </Card>
                  )
                })}
              </div>
              {totalItems > PAGE_SIZE ? (
                <div className="flex flex-col gap-3 border-t border-[var(--border-default)] pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-[var(--text-secondary)]">
                    Showing {totalItems === 0 ? 0 : pageStart + 1}–{pageStart + vehicles.length} of{' '}
                    {totalItems}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={currentPage <= 1}
                      onClick={() => setPage(currentPage - 1)}
                    >
                      <ChevronLeft size={16} />
                      Previous
                    </Button>
                    {visiblePages(currentPage, totalPages).map((pageNumber) => (
                      <Button
                        key={pageNumber}
                        variant={pageNumber === currentPage ? 'primary' : 'secondary'}
                        size="sm"
                        onClick={() => setPage(pageNumber)}
                      >
                        {pageNumber}
                      </Button>
                    ))}
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={currentPage >= totalPages}
                      onClick={() => setPage(currentPage + 1)}
                    >
                      Next
                      <ChevronRight size={16} />
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      )}
    </div>
  )
}
