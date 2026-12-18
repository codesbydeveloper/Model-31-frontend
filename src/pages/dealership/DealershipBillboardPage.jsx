import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Car, Check, ChevronLeft, ChevronRight, Copy, Download, MessageSquareText, QrCode } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import SearchInput from '../../components/common/SearchInput'
import PageLoader from '../../components/common/PageLoader'
import EmptyState from '../../components/ui/EmptyState'
import BillboardVehicleShareButtons from '../../components/billboard/BillboardVehicleShareButtons'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../hooks/useToast'
import billboardService from '../../services/api/billboardService'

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

function modeBadge(mode) {
  if (mode === 'ai_sms_live') return { variant: 'ready', label: 'AI texting live' }
  if (mode === 'direct_manager_cell') return { variant: 'pending', label: 'Texts go to the manager cell' }
  return { variant: 'error', label: 'No text number yet' }
}

export default function DealershipBillboardPage() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const [kit, setKit] = useState(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [platform, setPlatform] = useState('facebookInstagram')
  const [copiedKey, setCopiedKey] = useState('')
  const [failedPhotos, setFailedPhotos] = useState({})
  const [downloadingQr, setDownloadingQr] = useState('')
  const [page, setPage] = useState(1)
  const [debouncedSearch, setDebouncedSearch] = useState('')

  const dealerName = user?.dealership || ''

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await billboardService.getBillboardKit({
        dealerName,
        page,
        limit: PAGE_SIZE,
        search: debouncedSearch,
      })
      setKit(result)
      if (result?.pagination?.totalPages > 0 && page > result.pagination.totalPages) {
        setPage(result.pagination.totalPages)
      }
    } catch (err) {
      setKit(null)
      showToast(err.message || 'Unable to build the billboard kit.', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast, dealerName, page, debouncedSearch])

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

  const badge = modeBadge(kit?.mode)
  const vehicles = kit?.vehicles || []
  const hasPhone = Boolean(kit?.phoneE164)
  const totalItems = kit?.pagination?.total ?? kit?.totalVehicles ?? vehicles.length
  const totalPages = Math.max(1, kit?.pagination?.totalPages || Math.ceil(totalItems / PAGE_SIZE))
  const currentPage = Math.min(Math.max(1, kit?.pagination?.page || page), totalPages)
  const pageStart = (currentPage - 1) * PAGE_SIZE
  const dealerId = kit?.dealerId || user?.dealershipId || ''
  const repCode = kit?.repCode || 'DEALER'

  return (
    <div className="mx-auto w-full max-w-7xl">
      <Breadcrumbs />
      <PageHeader
        title="Social Billboard"
        description="Post any car on Facebook, Instagram, X, or YouTube with no Meta approval. The buyer taps the link and a text opens, already filled in."
      />

      {loading ? (
        <PageLoader label="Loading your billboard kit…" />
      ) : !kit ? (
        <EmptyState
          icon={QrCode}
          title="Billboard kit unavailable"
          description="The kit could not be built. Check the inventory and the text account, then refresh."
        />
      ) : (
        <div className="grid gap-4">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  {kit.dealerName} billboard
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Put this in the profile bio, a pinned post, or a YouTube banner. It works for a
                  new dealer on day one.
                </p>
              </div>
              <Badge variant={badge.variant}>{badge.label}</Badge>
            </div>

            {hasPhone ? (
              <div className="grid gap-4 md:grid-cols-[auto_1fr]">
                {kit.universalQrCodeUrl ? (
                  <img
                    src={kit.universalQrCodeUrl}
                    alt="QR code that opens a VIP text"
                    className="h-36 w-36 rounded-lg border border-[var(--border-default)] bg-white p-1"
                  />
                ) : null}
                <div className="grid content-start gap-3">
                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">Text number</p>
                    <p className="mt-1 text-sm text-[var(--text-primary)]">
                      {kit.displayPhone}
                      {kit.phoneE164 && kit.phoneE164 !== kit.displayPhone ? (
                        <span className="text-[var(--text-muted)]"> ({kit.phoneE164})</span>
                      ) : null}
                    </p>
                    {kit.mode === 'direct_manager_cell' ? (
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        No Twilio number yet, so these texts open on the manager cell saved on
                        Settings → Text Messages.
                      </p>
                    ) : null}
                  </div>
                  <p className="whitespace-pre-wrap rounded-lg border border-[var(--border-default)] bg-[var(--bg-muted)] p-3 text-sm text-[var(--text-primary)]">
                    {kit.universalCaption}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => copy(kit.universalCaption, 'universal-caption')}
                    >
                      {copiedKey === 'universal-caption' ? <Check size={16} /> : <Copy size={16} />}
                      Copy caption
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => copy(kit.universalSmsLink, 'universal-link')}
                    >
                      {copiedKey === 'universal-link' ? <Check size={16} /> : <Copy size={16} />}
                      Copy text link
                    </Button>
                    <a href={kit.universalSmsLink} className="btn btn-primary no-underline">
                      <MessageSquareText size={16} />
                      Open text
                    </a>
                    {kit.universalQrCodeUrl ? (
                      <Button
                        variant="secondary"
                        disabled={downloadingQr === 'universal'}
                        onClick={() =>
                          downloadQr(kit.universalQrCodeUrl, 'billboard-vip-qr.png', 'universal')
                        }
                      >
                        <Download size={16} />
                        {downloadingQr === 'universal' ? 'Downloading...' : 'Download QR'}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-[var(--border-default)] p-4">
                <p className="text-sm text-[var(--text-primary)]">
                  There is no number for buyers to text yet. Add Twilio, or activate Email AI with
                  the manager cell, and this kit fills itself in.
                </p>
                <Link to="/dealership/settings" className="btn btn-secondary no-underline mt-3">
                  Open Settings → Text Messages
                </Link>
              </div>
            )}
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
                  ? 'Upload the inventory file and each live car gets a caption, a text link, and a QR code here.'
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
                          <h3 className="text-sm font-semibold text-[var(--text-primary)]">{car.title}</h3>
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
                            alt={`QR code to text about stock ${car.stockNumber}`}
                            className="h-24 w-24 shrink-0 rounded-lg border border-[var(--border-default)] bg-white p-1"
                          />
                        ) : null}
                        <p className="whitespace-pre-wrap text-xs leading-5 text-[var(--text-secondary)]">
                          {caption || 'Add a text number to build this caption.'}
                        </p>
                      </div>

                      <div className="mt-auto grid grid-cols-2 gap-2">
                        <BillboardVehicleShareButtons
                          dealerId={dealerId}
                          repCode={repCode}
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
                  Showing {totalItems === 0 ? 0 : pageStart + 1}–{pageStart + vehicles.length} of {totalItems}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() => setPage(currentPage - 1)}
                    aria-label="Previous page"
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
                      aria-current={pageNumber === currentPage ? 'page' : undefined}
                      aria-label={`Page ${pageNumber}`}
                    >
                      {pageNumber}
                    </Button>
                  ))}
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage(currentPage + 1)}
                    aria-label="Next page"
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
