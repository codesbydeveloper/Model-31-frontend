import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, Copy, MessageSquare } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import SearchInput from '../../components/common/SearchInput'
import Select from '../../components/common/Select'
import Toggle from '../../components/common/Toggle'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import EmptyState from '../../components/ui/EmptyState'
import ConsentBadge from '../../components/leads/ConsentBadge'
import BillboardSourceBadge from '../../components/leads/BillboardSourceBadge'
import { useToast } from '../../hooks/useToast'
import dealershipConversationService from '../../services/api/dealershipConversationService'
import dealershipLeadService from '../../services/api/dealershipLeadService'
import dealershipSalespersonService from '../../services/api/dealershipSalespersonService'
import { tcpaBlockMessage } from '../../utils/tcpaGuard'
import { integrityBlockMessage } from '../../utils/integrityGuard'

const SEARCH_DEBOUNCE_MS = 400

function channelBadge(channel) {
  const value = String(channel || '').toLowerCase()
  if (value === 'sms' || value.includes('sms') || value.includes('text')) {
    return { variant: 'ready', label: 'SMS' }
  }
  if (value === 'voice' || value.includes('voice') || value.includes('call')) {
    return { variant: 'warn', label: 'Voice' }
  }
  return { variant: 'pending', label: 'Email' }
}

function tierBadge(thread) {
  const tier = String(thread?.buyerTier || thread?.tierBadge || 'REGULAR').toUpperCase()
  if (tier.includes('ADVOCATE')) {
    return {
      variant: 'pending',
      label: thread?.tierLabel || '🟣 ADVOCATE',
    }
  }
  return {
    variant: 'neutral',
    label: thread?.tierLabel || '🔵 REGULAR',
  }
}

function senderLabel(sender, channel) {
  const value = String(sender || '').toUpperCase()
  if (value.includes('CUSTOMER') || value.includes('BUYER')) return 'Buyer'
  if (value === 'STAFF' || value === 'HUMAN') return 'Staff'
  if (value === 'AI') {
    if (channel === 'sms') return 'AI text'
    if (channel === 'voice') return 'AI voice'
    return 'AI email'
  }
  return sender || 'Message'
}

function threadMeta(thread) {
  return [thread?.vehicle, thread?.phone || thread?.email].filter(Boolean).join(' · ')
}

function appointmentLabel(thread) {
  return (
    textOrEmpty(thread?.appointmentTime) ||
    textOrEmpty(thread?.appointment?.label) ||
    ''
  )
}

function aiRedirectBadge(thread) {
  const labeled = textOrEmpty(thread?.aiRedirectBadge)
  if (labeled) {
    if (/^AI redirect:/i.test(labeled)) return labeled
    const turnFromLabel = labeled.match(/turn\s*([123])/i)
    if (turnFromLabel) return `AI redirect: Turn ${turnFromLabel[1]}`
    return labeled
  }
  const turn = Number(thread?.aiRedirectTurn || thread?.aiRedirectStage || 0)
  if (turn >= 1 && turn <= 3) return `AI redirect: Turn ${turn}`
  return ''
}

function humanUntilLabel(thread) {
  const labeled = textOrEmpty(thread?.humanUntilLabel)
  if (labeled) return labeled
  const until = thread?.humanUntil
  if (!until) return ''
  const date = new Date(until)
  if (Number.isNaN(date.getTime())) return ''
  if (date.getTime() <= Date.now()) return ''
  return `Human until ${date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })}`
}

function textOrEmpty(value) {
  return String(value || '').trim()
}

function isVip(thread) {
  return Boolean(thread?.vipOnLot || thread?.onLotBadge)
}

function threadChannelBadges(thread) {
  const channels = Array.isArray(thread?.channels) ? thread.channels : [thread?.channel]
  const seen = new Set()
  const badges = []
  channels.forEach((channel) => {
    const badge = channelBadge(channel)
    if (seen.has(badge.label)) return
    seen.add(badge.label)
    badges.push(badge)
  })
  return badges.length ? badges : [channelBadge(thread?.channel)]
}

function threadHasVoice(thread, messages = []) {
  if (thread?.voiceCallId || thread?.voiceRecordingUrl || thread?.voiceTranscript) return true
  const channels = Array.isArray(thread?.channels) ? thread.channels : [thread?.channel]
  if (channels.some((channel) => String(channel || '').toLowerCase().includes('voice'))) return true
  return messages.some((message) => String(message?.channel || '').toLowerCase() === 'voice')
}

function formatCallDuration(value) {
  const seconds = Number(value)
  if (!Number.isFinite(seconds) || seconds < 0) return ''
  const mins = Math.floor(seconds / 60)
  const secs = Math.round(seconds % 60)
  return mins ? `${mins}m ${secs}s` : `${secs}s`
}

function transferredToLabel(thread) {
  const raw = String(thread?.voiceTransferredTo || thread?.transferredTo || '').trim()
  const summary = String(thread?.voiceSummary || '')
  const fromSummary = summary.match(/Transferred to ([^.]+)/i)
  const value = raw || (fromSummary ? fromSummary[1].trim() : '')
  if (!value) return ''
  if (/bdc/i.test(value)) return 'Transferred to BDC team'
  if (/closer/i.test(value)) return 'Transferred to Senior Closer'
  return `Transferred to ${value}`
}

function missedTransferLabel(thread) {
  if (thread?.voiceMissed || thread?.missed) return 'Missed → SMS sent'
  const summary = String(thread?.voiceSummary || '')
  if (/transfer missed|missed/i.test(summary)) return 'Missed → SMS sent'
  return ''
}

function callTranscript(thread, messages = []) {
  const saved = String(thread?.voiceTranscript || '').trim()
  if (saved) return saved
  return messages
    .filter((message) => String(message?.channel || '').toLowerCase() === 'voice')
    .map((message) => message.text)
    .filter(Boolean)
    .join('\n')
}

export default function DealershipConversationsPage() {
  const { showToast } = useToast()
  const [params] = useSearchParams()
  const [threads, setThreads] = useState([])
  const [selectedId, setSelectedId] = useState(params.get('lead') || '')
  const [messages, setMessages] = useState([])
  const [selectedLead, setSelectedLead] = useState(null)
  const [people, setPeople] = useState([])
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [takeoverBusy, setTakeoverBusy] = useState(false)
  const [tierBusy, setTierBusy] = useState(false)
  const [selling, setSelling] = useState(false)
  const [reassigning, setReassigning] = useState(false)
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [blockReason, setBlockReason] = useState('')
  const [copiedNote, setCopiedNote] = useState(false)
  const [copyNotePreview, setCopyNotePreview] = useState('')

  const selectedThread = useMemo(
    () => threads.find((thread) => String(thread.id) === String(selectedId)) || null,
    [threads, selectedId],
  )

  const patchThread = useCallback((leadId, patch) => {
    setThreads((rows) =>
      rows.map((row) => (String(row.id) === String(leadId) ? { ...row, ...patch } : row)),
    )
  }, [])

  const loadPeople = useCallback(async () => {
    try {
      const result = await dealershipSalespersonService.getDealershipSalespeople({
        page: 1,
        limit: 100,
      })
      setPeople(result.items)
    } catch {
      setPeople([])
    }
  }, [])

  const loadThreads = useCallback(async () => {
    try {
      const rows = await dealershipConversationService.getDealershipConversations(debouncedSearch)
      setThreads(rows)
      setSelectedId((current) => {
        if (current && rows.some((row) => String(row.id) === String(current))) return current
        const fromUrl = params.get('lead')
        if (!debouncedSearch && fromUrl && rows.some((row) => String(row.id) === String(fromUrl))) {
          return fromUrl
        }
        return rows[0]?.id || ''
      })
    } catch (err) {
      setThreads([])
      showToast(err.message || 'Unable to load inbox.', 'error')
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, params, showToast])

  const loadThreadDetail = useCallback(
    async (leadId) => {
      if (!leadId) {
        setMessages([])
        setSelectedLead(null)
        setBlockReason('')
        return
      }
      try {
        const [{ messages: nextMessages, thread }, lead] = await Promise.all([
          dealershipConversationService.getDealershipConversation(leadId),
          dealershipLeadService.getDealershipLead(leadId).catch(() => null),
        ])
        setMessages(nextMessages)
        if (thread) {
          patchThread(leadId, {
            copyNote: thread.copyNote || undefined,
            humanTakeover: thread.humanTakeover,
            humanUntil: thread.humanUntil || undefined,
            humanUntilLabel: thread.humanUntilLabel || undefined,
            sourceCode: thread.sourceCode || undefined,
            vipOnLot: thread.vipOnLot,
            onLotBadge: thread.onLotBadge || undefined,
            buyerTier: thread.buyerTier || undefined,
            tierBadge: thread.tierBadge || undefined,
            tierLabel: thread.tierLabel || undefined,
            salespersonName: thread.salespersonName || undefined,
            salespersonId: thread.salespersonId ?? undefined,
            channel: thread.channel || undefined,
            channelBadge: thread.channelBadge || undefined,
            appointment: thread.appointment || undefined,
            appointmentTime: thread.appointmentTime || undefined,
            aiRedirectStage: thread.aiRedirectStage ?? undefined,
            aiRedirectTurn: thread.aiRedirectTurn ?? undefined,
            aiRedirectBadge: thread.aiRedirectBadge || undefined,
            aiRedirectScript: thread.aiRedirectScript || undefined,
            channels: thread.channels || undefined,
            voiceCallId: thread.voiceCallId || undefined,
            voiceRecordingUrl: thread.voiceRecordingUrl || undefined,
            voiceTranscript: thread.voiceTranscript || undefined,
            voiceSummary: thread.voiceSummary || undefined,
            voiceDuration: thread.voiceDuration ?? undefined,
            voiceLeadId: thread.voiceLeadId || undefined,
            voiceTransferredTo: thread.voiceTransferredTo || undefined,
            voiceMissed: thread.voiceMissed,
          })
        }
        if (lead) {
          setSelectedLead(lead)
          setBlockReason(lead.optedOut ? 'Customer opted out' : '')
          patchThread(leadId, {
            optedOut: lead.optedOut,
            sourceCode: lead.sourceCode || undefined,
            locked: lead.locked,
            salespersonId: lead.salespersonId,
            salespersonName: lead.salesperson !== 'Unassigned' ? lead.salesperson : undefined,
            sold: /sold/i.test(String(lead.status || '')),
          })
        } else {
          setSelectedLead(null)
        }
      } catch (err) {
        setMessages([])
        showToast(err.message || 'Unable to load thread.', 'error')
      }
    },
    [patchThread, showToast],
  )

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadThreads()
      void loadPeople()
    }, 0)
    return () => window.clearTimeout(t)
  }, [loadThreads, loadPeople])

  useEffect(() => {
    if (!selectedId) return undefined
    setDraft('')
    setBlockReason('')
    setCopiedNote(false)
    setCopyNotePreview('')
    setMessages([])
    const t = window.setTimeout(() => void loadThreadDetail(selectedId), 0)
    return () => window.clearTimeout(t)
  }, [selectedId, loadThreadDetail])

  const optedOut = Boolean(selectedLead?.optedOut || selectedThread?.optedOut)
  const humanPauseLabel = humanUntilLabel(selectedThread)
  const humanTakeover = Boolean(selectedThread?.humanTakeover) || Boolean(humanPauseLabel)
  const isAdvocate = String(selectedThread?.buyerTier || selectedThread?.tierBadge || '')
    .toUpperCase()
    .includes('ADVOCATE')
  const sendDisabled = sending || !draft.trim() || optedOut

  const copyNote = async () => {
    const note = String(selectedThread?.copyNote || '').trim()
    if (!note) {
      showToast('No copy note on this thread yet.', 'error')
      return
    }
    const markCopied = () => {
      setCopiedNote(true)
      showToast('Copy note copied.')
      window.setTimeout(() => setCopiedNote(false), 2000)
    }

    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
      await navigator.clipboard.writeText(note)
      markCopied()
      return
    } catch {
      // Fall through to the selected-textarea copy path
    }

    const area = document.createElement('textarea')
    area.value = note
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.top = '8px'
    area.style.left = '8px'
    area.style.width = '1px'
    area.style.height = '1px'
    area.style.opacity = '0.01'
    document.body.appendChild(area)
    area.focus()
    area.select()
    area.setSelectionRange(0, note.length)
    const copied = document.execCommand('copy')
    document.body.removeChild(area)
    if (copied) {
      markCopied()
      return
    }
    setCopyNotePreview(note)
    showToast('Note is selected. Press Ctrl+C to copy.')
  }

  const toggleTakeover = async (nextValue) => {
    if (!selectedId || takeoverBusy) return
    setTakeoverBusy(true)
    try {
      const result = await dealershipConversationService.setHumanTakeover(selectedId, nextValue)
      patchThread(selectedId, { humanTakeover: result.humanTakeover })
      showToast(
        result.message ||
          (result.humanTakeover ? 'Human takeover ON — AI will not reply.' : 'Human takeover OFF — AI can reply.'),
      )
    } catch (err) {
      showToast(err.message || 'Unable to update human takeover.', 'error')
    } finally {
      setTakeoverBusy(false)
    }
  }

  const toggleBuyerTier = async (nextAdvocate) => {
    if (!selectedId || tierBusy) return
    setTierBusy(true)
    const nextTier = nextAdvocate ? 'ADVOCATE' : 'REGULAR'
    try {
      const result = await dealershipConversationService.setBuyerTier(selectedId, nextTier)
      patchThread(selectedId, {
        buyerTier: result.buyerTier,
        tierBadge: result.tierBadge,
        tierLabel: result.tierLabel,
      })
      showToast(
        result.message ||
          (result.buyerTier === 'ADVOCATE'
            ? 'Buyer set to ADVOCATE.'
            : 'Buyer set to REGULAR.'),
      )
    } catch (err) {
      if (err?.status === 403) {
        showToast('Only a manager can change buyer tier.', 'error')
      } else {
        showToast(err.message || 'Unable to update buyer tier.', 'error')
      }
    } finally {
      setTierBusy(false)
    }
  }

  const markSold = async () => {
    if (!selectedId || selling) return
    setSelling(true)
    try {
      const result = await dealershipLeadService.markDealershipLeadSold(selectedId)
      patchThread(selectedId, { sold: true })
      showToast(result.message)
    } catch (err) {
      showToast(err.message || 'Unable to mark sold.', 'error')
    } finally {
      setSelling(false)
    }
  }

  const reassignOptions = useMemo(() => {
    const activePeople = people.filter((person) => person.isActive !== false)
    const options = [
      { value: '', label: 'Dealership pool (DEALER)' },
      ...activePeople.map((person) => ({
        value: String(person.id),
        label: person.repCode ? `${person.name} (${person.repCode})` : person.name,
      })),
    ]
    if (
      selectedThread?.salespersonId &&
      !options.some((option) => String(option.value) === String(selectedThread.salespersonId))
    ) {
      options.push({
        value: String(selectedThread.salespersonId),
        label: `${selectedThread.salespersonName || 'Salesperson'}${
          selectedThread.sourceCode ? ` (${selectedThread.sourceCode})` : ''
        }`,
      })
    }
    return options
  }, [people, selectedThread])

  const reassign = async (salespersonId) => {
    if (!selectedId || reassigning) return
    const nextId = salespersonId || null
    const currentId = selectedThread?.salespersonId || null
    if (String(nextId || '') === String(currentId || '')) return

    setReassigning(true)
    try {
      const result = await dealershipLeadService.reassignDealershipLead(selectedId, nextId)
      const lead = result.lead
      patchThread(selectedId, {
        salespersonId: lead?.salespersonId ?? nextId,
        salespersonName:
          lead?.salesperson && lead.salesperson !== 'Unassigned'
            ? lead.salesperson
            : nextId
              ? selectedThread?.salespersonName
              : '',
        sourceCode: lead?.sourceCode || (nextId ? selectedThread?.sourceCode : 'DEALER'),
        locked: lead?.locked ?? Boolean(nextId),
      })
      showToast(result.message)
    } catch (err) {
      showToast(err.message || 'Unable to reassign this lead.', 'error')
    } finally {
      setReassigning(false)
    }
  }

  const send = async (e) => {
    e.preventDefault()
    if (!selectedId || !draft.trim() || optedOut) return
    setSending(true)
    setBlockReason('')
    try {
      await dealershipConversationService.sendDealershipMessage(selectedId, {
        senderType: 'STAFF',
        message: draft.trim(),
      })
      setDraft('')
      if (!humanTakeover) {
        try {
          const result = await dealershipConversationService.setHumanTakeover(selectedId, true)
          patchThread(selectedId, { humanTakeover: result.humanTakeover })
        } catch {
          // Reply already sent; takeover flag can be set manually
        }
      }
      await loadThreadDetail(selectedId)
    } catch (err) {
      const integrityBlocked = integrityBlockMessage(err)
      if (integrityBlocked) {
        setBlockReason(integrityBlocked)
        showToast(integrityBlocked, 'error')
      } else {
        const blocked = tcpaBlockMessage(err)
        if (blocked) {
          setBlockReason(blocked)
          showToast(blocked, 'error')
          if (/opted out/i.test(blocked)) {
            setSelectedLead((prev) => (prev ? { ...prev, optedOut: true } : prev))
            patchThread(selectedId, { optedOut: true })
          }
        } else {
          showToast(err.message || 'Unable to send message.', 'error')
        }
      }
    } finally {
      setSending(false)
    }
  }

  const vip = isVip(selectedThread)
  const hasVoiceCall = threadHasVoice(selectedThread, messages)
  const durationLabel = formatCallDuration(selectedThread?.voiceDuration)
  const transferLabel = transferredToLabel(selectedThread)
  const missedLabel = missedTransferLabel(selectedThread)
  const transcript = hasVoiceCall ? callTranscript(selectedThread, messages) : ''

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      <Breadcrumbs />
      <PageHeader
        title="Inbox"
        description="SMS, email, and voice threads in one list."
        actions={
          <SearchInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, phone, email, or message"
            className="w-full sm:w-72"
          />
        }
      />

      {loading ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <LoadingSpinner label="Loading inbox…" />
        </div>
      ) : threads.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No threads"
          description={
            debouncedSearch
              ? 'No threads match that search.'
              : 'SMS, email, and voice conversations will appear here.'
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
          {/* Thread list */}
          <Card className="max-h-[70vh] overflow-y-auto p-0">
            <ul>
              {threads.map((thread) => {
                const badges = threadChannelBadges(thread)
                const tier = tierBadge(thread)
                const active = String(thread.id) === String(selectedId)
                const threadVip = isVip(thread)
                return (
                  <li key={thread.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(thread.id)}
                      className={`w-full border-b border-[var(--border-default)] px-3 py-3 text-left hover:bg-[var(--bg-muted)] ${
                        active ? 'bg-[var(--brand-accent-soft)]' : ''
                      } ${
                        threadVip
                          ? 'border-l-4 border-l-orange-500 bg-orange-50/80'
                          : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-[var(--text-primary)]">
                          {thread.customerName}
                        </p>
                        <div className="flex flex-wrap justify-end gap-1">
                          {badges.map((badge) => (
                            <Badge key={badge.label} variant={badge.variant}>
                              {badge.label}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <Badge variant={tier.variant}>{tier.label}</Badge>
                        {threadVip ? (
                          <Badge variant="warn">
                            🟠 {thread.onLotBadge || 'VIP ON LOT'}
                          </Badge>
                        ) : null}
                        {aiRedirectBadge(thread) ? (
                          <Badge variant="pending">{aiRedirectBadge(thread)}</Badge>
                        ) : null}
                      </div>
                      {threadMeta(thread) ? (
                        <p className="mt-1 truncate text-xs text-[var(--text-muted)]">
                          {threadMeta(thread)}
                        </p>
                      ) : null}
                      {appointmentLabel(thread) ? (
                        <p className="mt-1 truncate text-[11px] text-[var(--text-muted)]">
                          Appt {appointmentLabel(thread)}
                        </p>
                      ) : null}
                      {humanUntilLabel(thread) ? (
                        <p className="mt-1 truncate text-[11px] font-medium text-amber-700">
                          {humanUntilLabel(thread)}
                        </p>
                      ) : null}
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {thread.lastMessage || 'No messages yet'}
                      </p>
                    </button>
                  </li>
                )
              })}
            </ul>
          </Card>

          {/* Thread detail */}
          <Card
            className={`flex max-h-[78vh] flex-col overflow-hidden p-4 ${
              vip ? 'ring-2 ring-orange-400/70' : ''
            }`}
          >
            <div className="mb-3 max-h-[52vh] space-y-3 overflow-y-auto border-b border-[var(--border-default)] pb-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-[var(--text-primary)]">
                      {selectedThread?.customerName || 'Thread'}
                    </p>
                    {selectedThread
                      ? threadChannelBadges(selectedThread).map((badge) => (
                          <Badge key={badge.label} variant={badge.variant}>
                            {badge.label}
                          </Badge>
                        ))
                      : null}
                    {selectedThread ? (
                      <Badge variant={tierBadge(selectedThread).variant}>
                        {tierBadge(selectedThread).label}
                      </Badge>
                    ) : null}
                    {isVip(selectedThread) ? (
                      <Badge variant="warn">
                        🟠 {selectedThread.onLotBadge || 'VIP ON LOT'}
                      </Badge>
                    ) : null}
                    {selectedLead ? <ConsentBadge lead={selectedLead} /> : null}
                  </div>
                  {threadMeta(selectedThread) ? (
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {threadMeta(selectedThread)}
                    </p>
                  ) : null}
                  {appointmentLabel(selectedThread) ? (
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      Appointment · {appointmentLabel(selectedThread)}
                    </p>
                  ) : null}
                  {humanPauseLabel ? (
                    <p className="mt-1 text-xs font-medium text-amber-700">{humanPauseLabel}</p>
                  ) : null}
                </div>
              </div>

              {vip ? (
                <div
                  role="status"
                  className="rounded-[var(--radius-md)] border border-orange-400 bg-orange-50 px-3 py-2 text-sm font-semibold text-orange-800"
                >
                  🟠 {selectedThread?.onLotBadge || 'VIP ON LOT'} — buyer texted HERE
                </div>
              ) : null}

              {hasVoiceCall ? (
                <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-muted)] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="warn">Voice</Badge>
                    {durationLabel ? (
                      <span className="text-sm font-medium text-[var(--text-primary)]">
                        Duration {durationLabel}
                      </span>
                    ) : null}
                    {transferLabel ? <Badge variant="ready">{transferLabel}</Badge> : null}
                    {missedLabel ? <Badge variant="pending">{missedLabel}</Badge> : null}
                  </div>
                  {selectedThread?.voiceRecordingUrl ? (
                    <audio
                      key={selectedThread.voiceRecordingUrl}
                      controls
                      preload="metadata"
                      src={selectedThread.voiceRecordingUrl}
                      className="w-full"
                    >
                      Your browser cannot play this recording.
                    </audio>
                  ) : (
                    <p className="text-sm text-[var(--text-secondary)]">No recording URL on this call yet.</p>
                  )}
                  {selectedThread?.voiceSummary ? (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Summary
                      </p>
                      <p className="mt-1 text-sm text-[var(--text-primary)]">{selectedThread.voiceSummary}</p>
                    </div>
                  ) : null}
                  {transcript ? (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Transcript
                      </p>
                      <pre className="mt-1 whitespace-pre-wrap font-sans text-sm text-[var(--text-primary)]">
                        {transcript}
                      </pre>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={copyNote}>
                  {copiedNote ? <Check size={14} /> : <Copy size={14} />}
                  {copiedNote ? 'Copied' : 'Copy Note'}
                </Button>
                {copyNotePreview ? (
                  <textarea
                    readOnly
                    value={copyNotePreview}
                    aria-label="Copy note text"
                    onFocus={(event) => event.target.select()}
                    ref={(node) => {
                      if (node) {
                        node.focus()
                        node.select()
                      }
                    }}
                    className="input-field min-h-[88px] w-full resize-y text-xs"
                  />
                ) : null}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={markSold}
                  disabled={selling || selectedThread?.sold}
                >
                  {selling ? <LoadingSpinner size={14} /> : null}
                  {selectedThread?.sold ? 'Sold' : 'Mark Sold'}
                </Button>
                <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-default)] px-2.5 py-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Human Takeover
                  </span>
                  <Toggle
                    checked={humanTakeover}
                    disabled={takeoverBusy || !selectedId}
                    onChange={toggleTakeover}
                    aria-label="Human Takeover"
                  />
                  <span className="text-xs text-[var(--text-muted)]">
                    {humanTakeover ? 'ON' : 'OFF'}
                  </span>
                </div>
                {humanPauseLabel ? (
                  <Badge variant="pending">{humanPauseLabel}</Badge>
                ) : null}
                {aiRedirectBadge(selectedThread) ? (
                  <Badge variant="pending">{aiRedirectBadge(selectedThread)}</Badge>
                ) : null}
                <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-default)] px-2.5 py-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    ADVOCATE
                  </span>
                  <Toggle
                    checked={isAdvocate}
                    disabled={tierBusy || !selectedId}
                    onChange={toggleBuyerTier}
                    aria-label="Buyer tier ADVOCATE"
                  />
                  <span className="text-xs text-[var(--text-muted)]">
                    {isAdvocate ? '🟣 ON' : '🔵 OFF'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[140px]">
                  <p className="mb-1 text-xs font-medium text-[var(--text-secondary)]">Source</p>
                  <BillboardSourceBadge
                    lead={{
                      sourceCode: selectedThread?.sourceCode,
                      salesperson: selectedThread?.salespersonName,
                      salespersonId: selectedThread?.salespersonId,
                      locked: selectedThread?.locked,
                      source: selectedThread?.source,
                    }}
                  />
                </div>
                <div className="min-w-[200px] flex-1">
                  <Select
                    label="Reassign"
                    value={selectedThread?.salespersonId ? String(selectedThread.salespersonId) : ''}
                    options={reassignOptions}
                    disabled={reassigning || !selectedId}
                    onChange={(event) => void reassign(event.target.value || null)}
                  />
                </div>
              </div>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto">
              {messages.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">No messages on this thread yet.</p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-[var(--radius-md)] px-3 py-2 text-sm ${
                      String(m.sender).toLowerCase().includes('customer') ||
                      String(m.sender).toLowerCase().includes('buyer')
                        ? 'ml-8 bg-[var(--bg-muted)]'
                        : 'mr-8 bg-[var(--brand-accent-soft)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[11px] font-medium uppercase text-[var(--text-muted)]">
                        {senderLabel(m.sender, m.channel || selectedThread?.channel)}
                      </p>
                      {m.channel ? (
                        <Badge variant={channelBadge(m.channel).variant}>
                          {channelBadge(m.channel).label}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 whitespace-pre-wrap">{m.text}</p>
                    {m.timestamp ? (
                      <p className="mt-1 text-[11px] text-[var(--text-muted)]">{m.timestamp}</p>
                    ) : null}
                  </div>
                ))
              )}
            </div>

            {(blockReason || optedOut) && (
              <div
                role="alert"
                className="mt-3 rounded-[var(--radius-md)] border border-[var(--status-error)]/30 bg-[var(--status-error-bg)] px-3 py-2.5 text-sm text-[var(--status-error)]"
              >
                {optedOut ? 'Customer opted out' : blockReason}
              </div>
            )}

            <form className="mt-3 space-y-2 border-t border-[var(--border-default)] pt-3" onSubmit={send}>
              <textarea
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value)
                  if (blockReason && !optedOut) setBlockReason('')
                }}
                rows={4}
                placeholder={
                  optedOut
                    ? 'Sending is blocked — customer opted out'
                    : humanTakeover
                      ? 'Write a staff reply'
                      : 'Write a reply (turns Human Takeover ON)'
                }
                disabled={optedOut}
                className="input-field min-h-[110px] w-full resize-y"
              />
              <div className="flex justify-end">
                <Button type="submit" disabled={sendDisabled}>
                  {sending ? <LoadingSpinner size={16} /> : 'Send'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  )
}
