import { useEffect, useRef, useState } from 'react'
import { Share2 } from 'lucide-react'
import Button from '../common/Button'
import { useToast } from '../../hooks/useToast'
import { prepareVehiclePost, shareVehiclePost } from '../../utils/shareHelper'

const FORMATS = [
  { key: 'square', label: 'Share Square' },
  { key: 'story', label: 'Share Story' },
]

function imageUrlFor(car, format) {
  if (format === 'story') return car?.storyImageUrl || ''
  return car?.squareImageUrl || ''
}

export default function BillboardVehicleShareButtons({
  dealerId = '',
  repCode = 'DEALER',
  car,
  captionText = '',
}) {
  const { showToast } = useToast()
  const [tapAgain, setTapAgain] = useState({})
  const [busy, setBusy] = useState('')
  const prefetched = useRef(new Set())

  const stock = String(car?.stockNumber || '').trim().toUpperCase()
  const canShare = Boolean(dealerId && stock)

  const prefetch = (format) => {
    if (!canShare) return
    const key = `${stock}:${format}`
    if (prefetched.current.has(key)) return
    prefetched.current.add(key)
    prepareVehiclePost({
      dealerId,
      repCode,
      stock,
      format,
      imageUrl: imageUrlFor(car, format),
    }).catch(() => {
      prefetched.current.delete(key)
    })
  }

  useEffect(() => {
    if (!canShare) return undefined
    const timer = window.setTimeout(() => {
      prefetch('square')
      prefetch('story')
    }, 0)
    return () => window.clearTimeout(timer)
    // Prefetch when the card identity changes; car image URLs may refresh with kit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canShare, dealerId, repCode, stock, car?.squareImageUrl, car?.storyImageUrl])

  const onShare = async (format) => {
    if (!canShare || busy) {
      if (!canShare) showToast('Share is not ready for this car yet.', 'error')
      return
    }

    setBusy(format)
    try {
      const result = await shareVehiclePost({
        dealerId,
        repCode,
        stock,
        format,
        captionText,
        imageUrl: imageUrlFor(car, format),
      })

      if (result?.status === 'preparing') {
        setTapAgain((current) => ({ ...current, [format]: true }))
        showToast(result.message || 'Tap Again to Share')
        return
      }

      setTapAgain((current) => {
        const next = { ...current }
        delete next[format]
        return next
      })

      if (result?.status === 'shared') {
        showToast('Opened share sheet.')
      } else if (result?.status === 'downloaded') {
        showToast('Image downloaded.')
      }
      // cancelled → silent
    } catch (err) {
      showToast(err?.message || 'Unable to share this post.', 'error')
    } finally {
      setBusy('')
      // After a successful share/download the cache entry is cleared — re-arm prefetch.
      prefetched.current.delete(`${stock}:${format}`)
      prefetch(format)
    }
  }

  return (
    <>
      {FORMATS.map(({ key, label }) => (
        <Button
          key={key}
          size="sm"
          variant="secondary"
          className="w-full justify-center gap-1.5 px-2"
          disabled={!canShare || busy === key}
          onPointerEnter={() => prefetch(key)}
          onFocus={() => prefetch(key)}
          onTouchStart={() => prefetch(key)}
          onClick={() => void onShare(key)}
        >
          <Share2 size={14} />
          {busy === key
            ? 'Sharing…'
            : tapAgain[key]
              ? 'Tap Again to Share'
              : label}
        </Button>
      ))}
    </>
  )
}
