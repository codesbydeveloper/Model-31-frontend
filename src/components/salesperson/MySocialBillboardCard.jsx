import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, QrCode } from 'lucide-react'
import Card from '../common/Card'
import Button from '../common/Button'
import Badge from '../common/Badge'
import LoadingSpinner from '../common/LoadingSpinner'
import { useToast } from '../../hooks/useToast'
import { API_BASE_URL } from '../../config/api'
import { getMyBillboardLink } from '../../services/api/salespersonPortalService'
import billboardService from '../../services/api/billboardService'

function absoluteUrl(value) {
  const raw = String(value || '').trim()
  if (!raw) return ''
  if (/^(https?:|blob:|data:)/i.test(raw)) return raw
  const base = String(API_BASE_URL || '').replace(/\/$/, '')
  return `${base}${raw.startsWith('/') ? raw : `/${raw}`}`
}

function buildBioLink({ bioLink, dealerId, repCode }) {
  const fromApi = absoluteUrl(bioLink)
  if (fromApi) return fromApi
  const dealer = String(dealerId || '').trim()
  const code = String(repCode || '').trim().toUpperCase()
  if (!dealer || !code) return ''
  return absoluteUrl(`/r/${encodeURIComponent(dealer)}/${encodeURIComponent(code)}`)
}

function buildBioText({ bioText, dealershipName, name }) {
  const fromApi = String(bioText || '').trim()
  if (fromApi) return fromApi
  const store = String(dealershipName || '').trim() || 'our dealership'
  const rep = String(name || '').trim()
  if (rep) {
    return `${rep} at ${store} — tap the link for live pricing & availability.`
  }
  return `${store} — tap the link for live pricing & availability.`
}

function copyPayload(bioText, bioLink) {
  const text = String(bioText || '').trim()
  const link = String(bioLink || '').trim()
  if (text && link) {
    if (text.includes(link)) return text
    return `${text}\n${link}`
  }
  return text || link
}

export default function MySocialBillboardCard({
  showOpenBillboard = true,
  bioLink: bioLinkProp = '',
  bioText: bioTextProp = '',
  dealerId: dealerIdProp = '',
}) {
  const { showToast } = useToast()
  const [link, setLink] = useState(null)
  const [kitBio, setKitBio] = useState({ bioLink: '', bioText: '', dealerId: '' })
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const mine = await getMyBillboardLink()
      setLink(mine)

      const code = mine?.code || mine?.repCode || ''
      if (bioLinkProp || bioTextProp) {
        setKitBio({
          bioLink: bioLinkProp,
          bioText: bioTextProp,
          dealerId: dealerIdProp || mine?.dealershipId || '',
        })
        return
      }

      try {
        const kit = await billboardService.getBillboardKit({
          dealerName: mine?.dealershipName || '',
          page: 1,
          limit: 1,
          repCode: code,
        })
        setKitBio({
          bioLink: kit?.bioLink || '',
          bioText: kit?.bioText || '',
          dealerId: kit?.dealerId || mine?.dealershipId || '',
        })
      } catch {
        setKitBio({
          bioLink: mine?.bioLink || '',
          bioText: mine?.bioText || '',
          dealerId: mine?.dealershipId || '',
        })
      }
    } catch (err) {
      setLink(null)
      setKitBio({ bioLink: '', bioText: '', dealerId: '' })
      showToast(err.message || 'Unable to load your Billboard link.', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast, bioLinkProp, bioTextProp, dealerIdProp])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    if (!bioLinkProp && !bioTextProp && !dealerIdProp) return
    setKitBio((current) => ({
      bioLink: bioLinkProp || current.bioLink,
      bioText: bioTextProp || current.bioText,
      dealerId: dealerIdProp || current.dealerId,
    }))
  }, [bioLinkProp, bioTextProp, dealerIdProp])

  const repCode = link?.code || link?.repCode || ''
  const bioLink = useMemo(
    () =>
      buildBioLink({
        bioLink: bioLinkProp || kitBio.bioLink || link?.bioLink,
        dealerId: dealerIdProp || kitBio.dealerId || link?.dealershipId,
        repCode,
      }),
    [bioLinkProp, kitBio.bioLink, kitBio.dealerId, link?.bioLink, link?.dealershipId, dealerIdProp, repCode],
  )
  const bioText = useMemo(
    () =>
      buildBioText({
        bioText: bioTextProp || kitBio.bioText || link?.bioText,
        dealershipName: link?.dealershipName,
        name: link?.name,
      }),
    [bioTextProp, kitBio.bioText, link?.bioText, link?.dealershipName, link?.name],
  )
  const payload = copyPayload(bioText, bioLink)
  const hasBio = Boolean(payload)

  const copyBio = async () => {
    if (!payload) return
    try {
      await navigator.clipboard.writeText(payload)
      setCopied(true)
      showToast('Copied!')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      showToast('Unable to copy. Select the bio text and copy it by hand.', 'error')
    }
  }

  const copySmsLink = async () => {
    if (!link?.smsLink) return
    try {
      await navigator.clipboard.writeText(link.smsLink)
      showToast('My link copied.')
    } catch {
      showToast('Unable to copy. Select the link and copy it by hand.', 'error')
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {link?.title || 'My Social Billboard'}
            </h2>
            {repCode ? <Badge variant="neutral">{repCode}</Badge> : null}
            {link && !link.isActive ? <Badge variant="error">Inactive</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Put this bio + link on Instagram / TikTok. Buyers who tap it text you with your code.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-8">
          <LoadingSpinner size={22} />
        </div>
      ) : !link && !hasBio ? (
        <p className="mt-4 text-sm text-[var(--text-secondary)]">
          Your Billboard link is not ready yet. Ask the dealership admin to connect the store text
          number.
        </p>
      ) : (
        <div className="mt-4 grid gap-4">
          {hasBio ? (
            <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-muted)] p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
                Bio text
              </p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--text-primary)]">
                {bioText}
              </p>
              {bioLink ? (
                <p className="mt-2 break-all text-xs text-[var(--text-secondary)]">{bioLink}</p>
              ) : null}
              <div className="mt-3">
                <Button variant="primary" onClick={copyBio}>
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? 'Copied!' : 'Copy Bio & Link'}
                </Button>
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
            {link?.qrCodeUrl ? (
              <img
                src={link.qrCodeUrl}
                alt={`QR for ${repCode}`}
                className="h-28 w-28 rounded-lg border border-[var(--border-default)] bg-white p-1"
              />
            ) : (
              <div className="flex h-28 w-28 items-center justify-center rounded-lg border border-dashed border-[var(--border-default)] text-[var(--text-muted)]">
                <QrCode size={28} />
              </div>
            )}
            <div className="grid content-start gap-2">
              {link?.smsBody ? (
                <p className="font-mono text-xs text-[var(--text-muted)]">Text body: {link.smsBody}</p>
              ) : null}
              {link?.displayPhone ? (
                <p className="text-sm text-[var(--text-primary)]">Phone: {link.displayPhone}</p>
              ) : null}
              <p className="text-sm text-[var(--text-secondary)]">
                Leads from this link:{' '}
                <span className="font-semibold text-[var(--text-primary)]">
                  {link?.leadCount ?? 0}
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                {link?.smsLink ? (
                  <Button variant="secondary" onClick={copySmsLink}>
                    <Copy size={16} />
                    Copy My Link
                  </Button>
                ) : null}
                {showOpenBillboard ? (
                  <Link to="/salesperson/billboard" className="btn btn-primary no-underline">
                    Open car posts
                  </Link>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
