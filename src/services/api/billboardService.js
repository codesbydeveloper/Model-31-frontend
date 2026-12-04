import { apiRequest } from './http'
import { textValue } from './payload'
import { vehicleImageUrl } from '../../utils/vehicleImage'
import dealershipSettingsService from './dealershipSettingsService'
import {
  formatMoney,
  getInventoryManagerInventoryPage,
} from './inventoryManagerService'

/**
 * Zero-approval Social Billboard kit.
 *
 * The backend billboard route can replace this later. Until it exists, the kit
 * is built on the screen from data this app already loads: the dealership text
 * account (or the manager cell from Email AI) and the live inventory list.
 */

export function normalizeE164(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.length === 10) return `+1${digits}`
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`
  const trimmed = String(phone || '').trim()
  return trimmed.startsWith('+') ? trimmed : digits ? `+${digits}` : ''
}

export function formatDisplayPhone(e164) {
  const digits = String(e164 || '').replace(/\D/g, '')
  const local = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits
  if (local.length === 10) {
    return `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`
  }
  return String(e164 || '')
}

function qrCodeUrl(link) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=${encodeURIComponent(link)}`
}

function smsLink(phone, body) {
  return `sms:${phone}?body=${encodeURIComponent(body)}`
}

function stockOf(car) {
  const stock = textValue(car.stockNumber || car.stock_number || car.stock)
  if (stock) return stock.toUpperCase()
  const vin = textValue(car.vin)
  return vin ? vin.slice(-6).toUpperCase() : ''
}

function titleOf(car) {
  const built = [car.year, car.make, car.model, car.trim].filter(Boolean).join(' ')
  return textValue(car.vehicle || car.title) || built || textValue(car.vin) || 'Vehicle'
}

function priceTextOf(car) {
  const price = Number(car.price ?? car.list_price ?? car.listPrice) || 0
  return price > 0 ? formatMoney(price) : 'Call/Text for VIP Price'
}

function milesTextOf(car) {
  const mileage = Number(car.mileage) || 0
  return mileage > 0 ? `${mileage.toLocaleString('en-US')} mi` : 'Low Miles'
}

function photoOf(car) {
  if (Array.isArray(car.images) && car.images[0]?.url) return car.images[0].url
  return textValue(car.photo_url || car.photoUrl || car.imageUrl || car.image_url)
}

function hashtag(word) {
  const clean = String(word || '').replace(/[^A-Za-z0-9]/g, '')
  return clean ? `#${clean}` : ''
}

function hashtagsFor(make, model) {
  const tags = ['#UsedCars', '#CarsForSale']
  const makeTag = hashtag(make)
  const modelTag = hashtag(`${make || ''}${model || ''}`)
  if (makeTag) tags.push(makeTag)
  if (modelTag && modelTag !== makeTag) tags.push(modelTag)
  return [...new Set(tags)].join(' ')
}

function makeModelOf(car, title) {
  if (car?.make || car?.model) return { make: car.make || '', model: car.model || '' }
  const words = String(title || '')
    .split(/\s+/)
    .filter(Boolean)
    .filter((word) => !/^\d{4}$/.test(word))
  return { make: words[0] || '', model: words[1] || '' }
}

function smsBodyFor({ repCode = '', stock = '' }) {
  const code = String(repCode || '').trim().toUpperCase()
  const stockNo = String(stock || '').trim().toUpperCase()
  if (stockNo && code) return `INFO ${stockNo} Code: ${code}`
  if (stockNo) return `INFO ${stockNo}`
  if (code) return `Code: ${code}`
  return 'VIP'
}

function captionsFor({
  dealerName,
  displayPhone,
  stock,
  title,
  priceText,
  milesText,
  make,
  model,
  repCode = '',
}) {
  const tags = hashtagsFor(make, model)
  const textHint = smsBodyFor({ repCode, stock })
  const xText = `${title} — ${priceText} • ${milesText}. Text ${textHint} to ${displayPhone}.`
  return {
    facebookInstagram:
      `${title}\n` +
      `${priceText} • ${milesText}\n` +
      `Now at ${dealerName}. Text ${textHint} to ${displayPhone} for photos & availability.\n\n` +
      tags,
    x: xText.length > 240 ? `${xText.slice(0, 237).trimEnd()}...` : xText,
    tiktok:
      `Just landed: ${title}\n` +
      `${priceText} • ${milesText}\n` +
      `Text ${textHint} to ${displayPhone} before it's gone.\n` +
      `${tags} #CarTok`,
    youtube:
      `${title} | ${dealerName}\n\n` +
      `Price: ${priceText}\n` +
      `Mileage: ${milesText}\n` +
      `Stock: ${stock}\n\n` +
      `Text ${textHint} to ${displayPhone} for photos, availability, or to book a test drive.\n\n` +
      tags,
  }
}

function captionText(value) {
  if (Array.isArray(value)) return textValue(value[0])
  return textValue(value)
}

function buildKit({ dealerName, rawPhone, mode, cars, repCode = '' }) {
  const phoneE164 = normalizeE164(rawPhone)
  const displayPhone = formatDisplayPhone(phoneE164)
  const name = dealerName || 'This dealership'
  const code = String(repCode || '').trim().toUpperCase()
  const universalBody = smsBodyFor({ repCode: code })
  const universalLink = phoneE164 ? smsLink(phoneE164, universalBody) : ''

  return {
    dealerName: name,
    mode: phoneE164 ? mode : 'no_phone',
    phoneE164,
    displayPhone,
    repCode: code,
    universalSmsLink: universalLink,
    universalQrCodeUrl: universalLink ? qrCodeUrl(universalLink) : '',
    universalCaption: phoneE164
      ? `Shopping for your next car at ${name}? Text ${universalBody} to ${displayPhone} for live deals, photos & availability.`
      : '',
    vehicles: (cars || [])
      .map((car, index) => {
        const stock = stockOf(car)
        if (!stock) return null
        const title = titleOf(car)
        const priceText = priceTextOf(car)
        const milesText = milesTextOf(car)
        const body = smsBodyFor({ repCode: code, stock })
        const link = phoneE164 ? smsLink(phoneE164, body) : ''
        return {
          id: textValue(car.id) || `billboard_${index}`,
          stockNumber: stock,
          vin: textValue(car.vin),
          title,
          priceText,
          milesText,
          photoUrl: photoOf(car),
          smsDeepLink: link,
          qrCodeUrl: link ? qrCodeUrl(link) : '',
          captions: captionsFor({
            dealerName: name,
            displayPhone,
            stock,
            title,
            priceText,
            milesText,
            repCode: code,
            ...makeModelOf(car, title),
          }),
        }
      })
      .filter(Boolean),
  }
}

function mapServerKit(payload) {
  const nested =
    payload?.billboardKit ||
    payload?.data?.billboardKit ||
    (payload?.data && typeof payload.data === 'object' ? payload.data : null)
  const data = nested && typeof nested === 'object' ? nested : payload
  if (!data || typeof data !== 'object') return null
  const vehicles = Array.isArray(data.vehicles) ? data.vehicles : null
  if (!vehicles) return null

  const universal =
    data.universal && typeof data.universal === 'object'
      ? data.universal
      : data.universal_billboard && typeof data.universal_billboard === 'object'
        ? data.universal_billboard
        : {}

  const phoneE164 = normalizeE164(data.phone || data.e164Phone || data.phoneE164 || '')
  const displayPhone = formatDisplayPhone(phoneE164) || textValue(data.displayPhone || data.display_phone)
  const dealerName = textValue(data.dealerName || data.dealership_name || data.dealershipName || data.name)
  const universalLink =
    textValue(universal.sms_deep_link || universal.smsDeepLink || data.universalSmsLink || data.universal_sms_link) ||
    (phoneE164 ? smsLink(phoneE164, 'VIP') : '')

  return {
    dealerName: dealerName || 'This dealership',
    mode: textValue(data.mode) || (phoneE164 ? 'ai_sms_live' : 'no_phone'),
    phoneE164,
    displayPhone,
    universalSmsLink: universalLink,
    universalQrCodeUrl:
      textValue(universal.qr_code_url || universal.qrCodeUrl || data.universalQrCodeUrl || data.universal_qr_code_url) ||
      (universalLink ? qrCodeUrl(universalLink) : ''),
    universalCaption: phoneE164
      ? `Shopping for your next car at ${dealerName || 'this dealership'}? Text VIP to ${displayPhone} for live deals, photos & availability.`
      : captionText(universal.caption || data.universalCaption || data.universal_caption),
    totalVehicles: Number(data.total_vehicles ?? data.pagination?.total ?? vehicles.length) || 0,
    pagination: {
      page: Number(data.pagination?.page) || 1,
      limit: Number(data.pagination?.limit) || vehicles.length || 9,
      total: Number(data.pagination?.total ?? data.total_vehicles ?? vehicles.length) || 0,
      totalPages:
        Number(data.pagination?.totalPages) ||
        Math.max(
          1,
          Math.ceil(
            (Number(data.pagination?.total ?? data.total_vehicles ?? vehicles.length) || 0) /
              (Number(data.pagination?.limit) || 9),
          ),
        ),
      hasNext: Boolean(data.pagination?.hasNext),
      hasPrev: Boolean(data.pagination?.hasPrev),
    },
    vehicles: vehicles
      .map((car, index) => {
        const captions = car.captions || {}
        const stock = textValue(car.stock_number || car.stockNumber).toUpperCase()
        const link = textValue(car.sms_deep_link || car.smsDeepLink)
        const title = textValue(car.title || car.vehicle)
        const priceText = captionText(car.priceText || car.price_text)
        const milesText = captionText(car.milesText || car.miles_text)
        const styled = captionsFor({
          dealerName: dealerName || 'This dealership',
          displayPhone,
          stock,
          title,
          priceText,
          milesText,
          ...makeModelOf(car, title),
        })
        return {
          id: textValue(car.id || car.vin) || `billboard_${index}`,
          stockNumber: stock,
          vin: textValue(car.vin),
          title,
          priceText,
          milesText,
          photoUrl: vehicleImageUrl(captionText(car.photo_url || car.photoUrl)),
          smsDeepLink: link,
          qrCodeUrl: textValue(car.qr_code_url || car.qrCodeUrl) || (link ? qrCodeUrl(link) : ''),
          captions: {
            facebookInstagram: styled.facebookInstagram || captionText(captions.facebook_instagram || captions.facebookInstagram),
            x: styled.x || captionText(captions.x || captions.twitter),
            tiktok: styled.tiktok || captionText(captions.tiktok),
            youtube: styled.youtube || captionText(captions.youtube_community || captions.youtube),
          },
        }
      })
      .filter((car) => car.stockNumber),
  }
}

function matchesSearch(car, needle) {
  if (!needle) return true
  return [car.stockNumber, car.title, car.vin].some((value) =>
    String(value || '').toLowerCase().includes(needle),
  )
}

export async function getBillboardKit({
  dealerName: fallbackName = '',
  page = 1,
  limit = 9,
  search = '',
  repCode = '',
} = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })
  const query = String(search || '').trim()
  if (query) params.set('search', query)
  const code = String(repCode || '').trim().toUpperCase()
  if (code) params.set('repCode', code)

  try {
    const payload = await apiRequest(`/api/dealership/billboard-kit?${params.toString()}`)
    const kit = mapServerKit(payload)
    if (kit) return { ...kit, repCode: code || kit.repCode || '' }
  } catch {
    // Billboard route is not on the server yet. Build the kit from live data.
  }

  const [smsResult, emailResult, inventoryResult] = await Promise.allSettled([
    dealershipSettingsService.getDealershipSmsAccount(),
    dealershipSettingsService.getEmailAi(),
    getInventoryManagerInventoryPage({ page: 1, limit: 100 }),
  ])

  const sms = smsResult.status === 'fulfilled' ? smsResult.value : null
  const emailAi = emailResult.status === 'fulfilled' ? emailResult.value : null
  const cars = inventoryResult.status === 'fulfilled' ? inventoryResult.value.items : []

  const livePhone = sms?.connected ? sms.phoneNumber : ''
  const rawPhone = livePhone || emailAi?.managerMobile || sms?.managerMobile || ''

  const fullKit = buildKit({
    dealerName: emailAi?.dealershipName || fallbackName || '',
    rawPhone,
    mode: livePhone ? 'ai_sms_live' : 'direct_manager_cell',
    cars,
    repCode: code,
  })

  const filtered = fullKit.vehicles.filter((car) => matchesSearch(car, query.toLowerCase()))
  const total = filtered.length
  const totalPages = Math.max(1, Math.ceil(total / limit))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const start = (safePage - 1) * limit

  return {
    ...fullKit,
    vehicles: filtered.slice(start, start + limit),
    totalVehicles: total,
    pagination: {
      page: safePage,
      limit,
      total,
      totalPages,
      hasNext: safePage < totalPages,
      hasPrev: safePage > 1,
    },
  }
}

const billboardService = { getBillboardKit, normalizeE164, formatDisplayPhone }

export default billboardService
