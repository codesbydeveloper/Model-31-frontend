import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MessageSquare } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import Button from '../../components/common/Button'
import SearchInput from '../../components/common/SearchInput'
import Input from '../../components/common/Input'
import Select from '../../components/common/Select'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import EmptyState from '../../components/ui/EmptyState'
import ConsentBadge from '../../components/leads/ConsentBadge'
import { useToast } from '../../hooks/useToast'
import dealershipConversationService from '../../services/api/dealershipConversationService'
import dealershipLeadService from '../../services/api/dealershipLeadService'
import { tcpaBlockMessage } from '../../utils/tcpaGuard'

const SEARCH_DEBOUNCE_MS = 400

function senderLabel(sender) {
  const value = String(sender || '').toUpperCase()
  if (value.includes('CUSTOMER')) return 'Buyer'
  if (value === 'AI') return 'Email reply'
  if (value === 'STAFF') return 'Staff'
  return sender || 'Message'
}

function threadDetail(thread) {
  return [thread?.source, thread?.vehicle, thread?.email].filter(Boolean).join(' · ')
}

export default function DealershipConversationsPage() {
  const { showToast } = useToast()
  const [params] = useSearchParams()
  const [threads, setThreads] = useState([])
  const [selectedId, setSelectedId] = useState(params.get('lead') || '')
  const [messages, setMessages] = useState([])
  const [selectedLead, setSelectedLead] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [draft, setDraft] = useState('')
  const [senderType, setSenderType] = useState('AI')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [blockReason, setBlockReason] = useState('')

  const loadThreads = useCallback(async () => {
    try {
      const rows = await dealershipConversationService.getDealershipConversations(debouncedSearch)
      setThreads(rows)
      setSelectedId((current) => {
        if (current && rows.some((row) => row.id === current)) return current
        const fromUrl = params.get('lead')
        if (!debouncedSearch && fromUrl && rows.some((row) => row.id === fromUrl)) return fromUrl
        return rows[0]?.id || ''
      })
    } catch (err) {
      setThreads([])
      showToast(err.message || 'Unable to load conversations.', 'error')
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, params, showToast])

  const loadMessages = useCallback(
    async (leadId) => {
      if (!leadId) {
        setMessages([])
        return
      }
      try {
        setMessages(await dealershipConversationService.getDealershipConversation(leadId))
      } catch (err) {
        setMessages([])
        showToast(err.message || 'Unable to load messages.', 'error')
      }
    },
    [showToast],
  )

  const loadLeadConsent = useCallback(async (leadId) => {
    if (!leadId) {
      setSelectedLead(null)
      setBlockReason('')
      return
    }
    try {
      const lead = await dealershipLeadService.getDealershipLead(leadId)
      if (lead) {
        setSelectedLead(lead)
        setBlockReason(lead.optedOut ? 'Customer opted out' : '')
      } else {
        setSelectedLead(null)
      }
    } catch {
      setSelectedLead(null)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const t = window.setTimeout(() => void loadThreads(), 0)
    return () => window.clearTimeout(t)
  }, [loadThreads])

  useEffect(() => {
    if (!selectedId) return undefined
    setDraft('')
    setBlockReason('')
    const t = window.setTimeout(() => {
      void loadMessages(selectedId)
      void loadLeadConsent(selectedId)
    }, 0)
    return () => window.clearTimeout(t)
  }, [selectedId, loadMessages, loadLeadConsent])

  const optedOut = Boolean(selectedLead?.optedOut)
  const sendDisabled = sending || !draft.trim() || optedOut

  const send = async (e) => {
    e.preventDefault()
    if (!selectedId || !draft.trim() || optedOut) return
    setSending(true)
    setBlockReason('')
    try {
      await dealershipConversationService.sendDealershipMessage(selectedId, {
        senderType,
        message: draft.trim(),
      })
      setDraft('')
      await loadMessages(selectedId)
    } catch (err) {
      const blocked = tcpaBlockMessage(err)
      if (blocked) {
        setBlockReason(blocked)
        showToast(blocked, 'error')
        if (/opted out/i.test(blocked)) {
          setSelectedLead((prev) => (prev ? { ...prev, optedOut: true } : prev))
        }
      } else {
        showToast(err.message || 'Unable to send message.', 'error')
      }
    } finally {
      setSending(false)
    }
  }

  const selectedThread = threads.find((thread) => thread.id === selectedId)

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      <Breadcrumbs />
      <PageHeader
        title="Conversations"
        description="Email threads for leads from CarGurus, Autotrader, Craigslist, Facebook, and the website."
        actions={
          <SearchInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, email, car, or message"
            className="w-full sm:w-72"
          />
        }
      />
      {loading ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <LoadingSpinner label="Loading conversations…" />
        </div>
      ) : threads.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No conversations"
          description={
            debouncedSearch
              ? 'No conversations match that search.'
              : 'Lead conversations will appear here.'
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <Card className="max-h-[70vh] overflow-y-auto p-0">
            <ul>
              {threads.map((thread) => (
                <li key={thread.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(thread.id)}
                    className={`w-full border-b border-[var(--border-default)] px-3 py-3 text-left hover:bg-[var(--bg-muted)] ${
                      selectedId === thread.id ? 'bg-[var(--brand-accent-soft)]' : ''
                    }`}
                  >
                    <p className="text-sm font-medium">{thread.customerName}</p>
                    {threadDetail(thread) ? (
                      <p className="truncate text-xs text-[var(--text-muted)]">{threadDetail(thread)}</p>
                    ) : null}
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                      {thread.lastMessage || 'No email yet'}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="flex max-h-[70vh] flex-col p-4">
            <div className="mb-3 border-b border-[var(--border-default)] pb-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{selectedThread?.customerName || 'Thread'}</p>
                  {threadDetail(selectedThread) ? (
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {threadDetail(selectedThread)}
                    </p>
                  ) : null}
                </div>
                {selectedLead ? <ConsentBadge lead={selectedLead} /> : null}
              </div>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto">
              {messages.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  No email on this lead yet.
                </p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-[var(--radius-md)] px-3 py-2 text-sm ${
                      String(m.sender).toLowerCase().includes('customer')
                        ? 'ml-8 bg-[var(--bg-muted)]'
                        : 'mr-8 bg-[var(--brand-accent-soft)]'
                    }`}
                  >
                    <p className="text-[11px] font-medium uppercase text-[var(--text-muted)]">
                      {senderLabel(m.sender)}
                    </p>
                    <p className="whitespace-pre-wrap">{m.text}</p>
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
            <form
              className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[140px_1fr_auto]"
              onSubmit={send}
            >
              <Select
                value={senderType}
                onChange={(e) => setSenderType(e.target.value)}
                options={['AI', 'STAFF', 'CUSTOMER']}
                disabled={optedOut}
              />
              <Input
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value)
                  if (blockReason && !optedOut) setBlockReason('')
                }}
                placeholder={optedOut ? 'Sending is blocked — customer opted out' : 'Write a message'}
                disabled={optedOut}
              />
              <Button type="submit" disabled={sendDisabled}>
                {sending ? <LoadingSpinner size={16} /> : 'Send'}
              </Button>
            </form>
          </Card>
        </div>
      )}
    </div>
  )
}
