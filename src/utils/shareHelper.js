import { API_BASE_URL } from '../config/api'

const preparedPostCache = new Map()
const inFlightRequests = new Map()

function getCacheKey(dealerId, repCode, stock, format) {
  return `${dealerId}:${repCode}:${stock}:${format}`
}

function stampedPostUrl({ dealerId, repCode, stock, format, imageUrl = '' }) {
  const override = String(imageUrl || '').trim()
  if (override) {
    if (/^(https?:|blob:|data:)/i.test(override)) return override
    const base = String(API_BASE_URL || '').replace(/\/$/, '')
    return `${base}${override.startsWith('/') ? override : `/${override}`}`
  }

  const base = String(API_BASE_URL || '').replace(/\/$/, '')
  const path =
    `/api/dealership/${encodeURIComponent(dealerId)}` +
    `/stamped-post/${encodeURIComponent(stock)}` +
    `?repId=${encodeURIComponent(repCode)}` +
    `&format=${encodeURIComponent(format)}`
  return `${base}${path}`
}

function revokePreview(entry) {
  if (entry?.previewUrl) {
    try {
      URL.revokeObjectURL(entry.previewUrl)
    } catch {
      // ignore
    }
  }
}

/**
 * Prefetch on card mount / hover / touchstart so the File is ready BEFORE Share.
 * Deduplicates concurrent requests so touchstart + click never double-fetch.
 */
export function prepareVehiclePost({
  dealerId,
  repCode = 'DEALER',
  stock,
  format = 'square',
  imageUrl = '',
} = {}) {
  const cleanStock = String(stock || '').trim().toUpperCase()
  const cleanRep = String(repCode || 'DEALER').trim().toUpperCase() || 'DEALER'
  const cleanFormat = String(format || 'square').trim().toLowerCase() === 'story' ? 'story' : 'square'
  const key = getCacheKey(dealerId, cleanRep, cleanStock, cleanFormat)

  if (!dealerId || !cleanStock) {
    return Promise.reject(new Error('Missing dealerId or stock for stamped post'))
  }

  if (preparedPostCache.has(key)) {
    return Promise.resolve(preparedPostCache.get(key))
  }
  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key)
  }

  const url = stampedPostUrl({
    dealerId,
    repCode: cleanRep,
    stock: cleanStock,
    format: cleanFormat,
    imageUrl,
  })

  const fetchPromise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error('Failed to load stamped vehicle post')
      return res.blob()
    })
    .then((blob) => {
      const file = new File([blob], `${cleanStock}-${cleanFormat}.png`, { type: 'image/png' })
      const previewUrl = URL.createObjectURL(blob)
      const entry = { file, previewUrl }
      preparedPostCache.set(key, entry)
      inFlightRequests.delete(key)
      return entry
    })
    .catch((err) => {
      inFlightRequests.delete(key)
      throw err
    })

  inFlightRequests.set(key, fetchPromise)
  return fetchPromise
}

/**
 * Call from the Share button onClick. Must not await a fetch before navigator.share
 * (iOS Safari drops the user gesture). If the asset is still loading, returns
 * { status: 'preparing', message: 'Tap Again to Share' }.
 */
export async function shareVehiclePost({
  dealerId,
  repCode = 'DEALER',
  stock,
  format = 'square',
  captionText = '',
  imageUrl = '',
} = {}) {
  const cleanStock = String(stock || '').trim().toUpperCase()
  const cleanRep = String(repCode || 'DEALER').trim().toUpperCase() || 'DEALER'
  const cleanFormat = String(format || 'square').trim().toLowerCase() === 'story' ? 'story' : 'square'
  const key = getCacheKey(dealerId, cleanRep, cleanStock, cleanFormat)
  const caption = String(captionText || '')

  if (caption && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(caption)
    } catch {
      // clipboard is best-effort; share can still proceed
    }
  }

  const cached = preparedPostCache.get(key)
  if (!cached) {
    prepareVehiclePost({
      dealerId,
      repCode: cleanRep,
      stock: cleanStock,
      format: cleanFormat,
      imageUrl,
    }).catch(() => {})
    return { status: 'preparing', message: 'Tap Again to Share' }
  }

  try {
    if (navigator.canShare && navigator.canShare({ files: [cached.file] })) {
      try {
        await navigator.share({
          files: [cached.file],
          text: caption || undefined,
        })
        return { status: 'shared' }
      } catch (err) {
        if (err?.name === 'AbortError') {
          return { status: 'cancelled' }
        }
        throw err
      }
    }

    const a = document.createElement('a')
    a.href = cached.previewUrl
    a.download = cached.file.name
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    return { status: 'downloaded' }
  } finally {
    // Keep blob URL briefly so the download handshake can finish, then free it.
    const entry = cached
    window.setTimeout(() => {
      revokePreview(entry)
    }, 1500)
    preparedPostCache.delete(key)
  }
}

export function clearPreparedVehiclePost({ dealerId, repCode = 'DEALER', stock, format = 'square' } = {}) {
  const cleanStock = String(stock || '').trim().toUpperCase()
  const cleanRep = String(repCode || 'DEALER').trim().toUpperCase() || 'DEALER'
  const cleanFormat = String(format || 'square').trim().toLowerCase() === 'story' ? 'story' : 'square'
  const key = getCacheKey(dealerId, cleanRep, cleanStock, cleanFormat)
  const entry = preparedPostCache.get(key)
  if (entry) {
    revokePreview(entry)
    preparedPostCache.delete(key)
  }
  inFlightRequests.delete(key)
}

const shareHelper = {
  prepareVehiclePost,
  shareVehiclePost,
  clearPreparedVehiclePost,
}

export default shareHelper
