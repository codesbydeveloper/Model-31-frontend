import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, Eye, EyeOff } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import Select from '../../components/common/Select'
import Badge from '../../components/common/Badge'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../hooks/useToast'
import dealershipSettingsService from '../../services/api/dealershipSettingsService'

const PROVIDERS = [
  { value: 'Twilio', label: 'Twilio' },
  { value: 'Telnyx', label: 'Telnyx' },
  { value: 'Plivo', label: 'Plivo' },
  { value: 'Sinch', label: 'Sinch' },
  { value: 'Bandwidth', label: 'Bandwidth' },
]

const TIMEZONES = [
  { value: 'America/New_York', label: 'Eastern — New York' },
  { value: 'America/Toronto', label: 'Eastern — Toronto' },
  { value: 'America/Chicago', label: 'Central — Chicago' },
  { value: 'America/Winnipeg', label: 'Central — Winnipeg' },
  { value: 'America/Denver', label: 'Mountain — Denver' },
  { value: 'America/Edmonton', label: 'Mountain — Edmonton' },
  { value: 'America/Phoenix', label: 'Arizona' },
  { value: 'America/Los_Angeles', label: 'Pacific — Los Angeles' },
  { value: 'America/Vancouver', label: 'Pacific — Vancouver' },
  { value: 'America/Halifax', label: 'Atlantic — Halifax' },
  { value: 'America/St_Johns', label: 'Newfoundland' },
  { value: 'America/Anchorage', label: 'Alaska' },
  { value: 'Pacific/Honolulu', label: 'Hawaii' },
  { value: 'Asia/Kolkata', label: 'India — Kolkata' },
]

const PROFILE_PROVIDERS = new Set(['Sinch', 'Bandwidth'])

const EMPTY_SMS = {
  providerType: 'Twilio',
  accountSid: '',
  authToken: '',
  phoneNumber: '',
  managerMobile: '',
  managerEmail: '',
  timezone: 'America/New_York',
  carrierProfileId: '',
  legalName: '',
  smsA2pStatus: 'none',
  hasAuthToken: false,
  connected: false,
}

const EMPTY_EMAIL = {
  dealershipName: '',
  managerMobile: '',
  managerEmail: '',
  crmAdfEmail: '',
}

function needsProfileId(providerType) {
  return PROFILE_PROVIDERS.has(providerType)
}

function validateSms(form) {
  const errors = {}
  if (!form.providerType) errors.providerType = 'Choose the text company.'
  if (!form.accountSid.trim()) errors.accountSid = 'Enter the account key from the text company.'
  if (!form.authToken.trim() && !form.hasAuthToken) {
    errors.authToken = 'Enter the secret key from the text company.'
  }
  const phone = form.phoneNumber.replace(/\s/g, '')
  if (!phone) {
    errors.phoneNumber = 'Enter the phone number customers will text.'
  } else if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    errors.phoneNumber = 'Start with + and the country code, like +13051112222.'
  }
  const managerMobile = form.managerMobile.replace(/\s/g, '')
  if (!managerMobile) {
    errors.managerMobile = 'Enter the manager’s personal cell phone.'
  } else if (!/^\+[1-9]\d{7,14}$/.test(managerMobile)) {
    errors.managerMobile = 'Start with + and the country code, like +13059998888.'
  }
  const managerEmail = String(form.managerEmail || '').trim()
  if (!managerEmail) {
    errors.managerEmail = 'Enter the manager’s email.'
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(managerEmail)) {
    errors.managerEmail = 'Enter a valid email, like manager@miamimotors.com.'
  }
  if (!form.timezone) errors.timezone = 'Choose the dealership timezone.'
  if (needsProfileId(form.providerType) && !form.carrierProfileId.trim()) {
    errors.carrierProfileId = 'Sinch and Bandwidth need this extra ID.'
  }
  return errors
}

function validateEmailOnly(form) {
  const errors = {}
  const name = String(form.dealershipName || '').trim()
  if (!name) errors.dealershipName = 'Enter the dealership name.'
  else if (name.length > 191) errors.dealershipName = 'Dealership name is too long.'

  const managerMobile = String(form.managerMobile || '').replace(/\s/g, '')
  if (!managerMobile) {
    errors.managerMobile = 'Enter the manager’s personal cell phone.'
  } else if (!/^\+[1-9]\d{7,14}$/.test(managerMobile)) {
    errors.managerMobile = 'Start with + and the country code, like +13059998888.'
  }

  const managerEmail = String(form.managerEmail || '').trim()
  if (!managerEmail) {
    errors.managerEmail = 'Enter the manager’s email.'
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(managerEmail)) {
    errors.managerEmail = 'Enter a valid email, like manager@miamimotors.com.'
  }

  const crmAdfEmail = String(form.crmAdfEmail || '').trim()
  if (crmAdfEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(crmAdfEmail)) {
    errors.crmAdfEmail = 'Enter a valid CRM email, or leave this blank.'
  }
  return errors
}

function formatSyncedAt(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function TextAccountForm({
  sms,
  smsErrors,
  showSecret,
  onToggleSecret,
  savingSms,
  onChange,
  onSave,
  title,
  hint,
}) {
  const profileNeeded = needsProfileId(sms.providerType)

  return (
    <div className="grid gap-4">
      {title && <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>}
      {hint && <p className="text-sm text-[var(--text-secondary)]">{hint}</p>}
      <Select
        label="Text company"
        name="providerType"
        value={sms.providerType}
        error={smsErrors.providerType}
        options={PROVIDERS}
        onChange={(event) => onChange({ providerType: event.target.value })}
      />
      <Input
        label="Account key"
        name="accountSid"
        value={sms.accountSid}
        error={smsErrors.accountSid}
        placeholder="The account ID from the text company"
        autoComplete="off"
        onChange={(event) => onChange({ accountSid: event.target.value })}
      />
      <div>
        <Input
          label="Secret key"
          name="authToken"
          type={showSecret ? 'text' : 'password'}
          value={sms.authToken}
          error={smsErrors.authToken}
          placeholder={sms.hasAuthToken ? 'Leave blank to keep the saved secret' : 'The secret key from the text company'}
          autoComplete="new-password"
          onChange={(event) => onChange({ authToken: event.target.value })}
        />
        <button
          type="button"
          className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--brand-accent)] hover:underline"
          onClick={onToggleSecret}
        >
          {showSecret ? <EyeOff size={14} /> : <Eye size={14} />}
          {showSecret ? 'Hide secret key' : 'Show secret key'}
        </button>
      </div>
      {profileNeeded && (
        <Input
          label="Extra ID"
          name="carrierProfileId"
          value={sms.carrierProfileId}
          error={smsErrors.carrierProfileId}
          placeholder={sms.providerType === 'Sinch' ? 'Sinch service plan ID' : 'Bandwidth application ID'}
          autoComplete="off"
          onChange={(event) => onChange({ carrierProfileId: event.target.value })}
        />
      )}
      <Input
        label="Phone number customers text"
        name="phoneNumber"
        value={sms.phoneNumber}
        error={smsErrors.phoneNumber}
        placeholder="+13051112222"
        autoComplete="off"
        onChange={(event) => onChange({ phoneNumber: event.target.value })}
      />
      <div>
        <Input
          label="Manager’s mobile"
          name="managerMobile"
          value={sms.managerMobile}
          error={smsErrors.managerMobile}
          placeholder="+13059998888"
          autoComplete="off"
          onChange={(event) => onChange({ managerMobile: event.target.value })}
        />
        <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
          Enter the BDC Manager or Sales Manager’s personal cell phone (do not enter a dealership landline).
        </p>
      </div>
      <div>
        <Input
          label="Manager’s email"
          name="managerEmail"
          type="email"
          value={sms.managerEmail}
          error={smsErrors.managerEmail}
          placeholder="manager@miamimotors.com"
          autoComplete="off"
          onChange={(event) => onChange({ managerEmail: event.target.value })}
        />
        <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
          Deal sheets are emailed here when a buyer arrives or an appointment is booked.
        </p>
      </div>
      <Select
        label="Dealership timezone"
        name="timezone"
        value={sms.timezone}
        error={smsErrors.timezone}
        options={TIMEZONES}
        onChange={(event) => onChange({ timezone: event.target.value })}
      />
      <p className="text-xs text-[var(--text-secondary)]">
        Texts that arrive at night are answered at 8 AM in this timezone. If a customer texts STOP, they are not texted again.
      </p>
      <div className="flex justify-end">
        <Button onClick={onSave} disabled={savingSms}>
          {savingSms ? <LoadingSpinner size={16} /> : 'Save text account'}
        </Button>
      </div>
    </div>
  )
}

export default function DealershipSettingsPage() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const [sms, setSms] = useState(EMPTY_SMS)
  const [smsErrors, setSmsErrors] = useState({})
  const [showSecret, setShowSecret] = useState(false)
  const [loading, setLoading] = useState(true)
  const [savingSms, setSavingSms] = useState(false)
  const [emailAi, setEmailAi] = useState(null)
  const [textChoice, setTextChoice] = useState(null)
  const [emailForm, setEmailForm] = useState(EMPTY_EMAIL)
  const [emailErrors, setEmailErrors] = useState({})
  const [activating, setActivating] = useState(false)
  const [savingLegal, setSavingLegal] = useState(false)
  const [legalError, setLegalError] = useState('')
  const [savingCrm, setSavingCrm] = useState(false)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const [smsResult, emailResult] = await Promise.allSettled([
      dealershipSettingsService.getDealershipSmsAccount(),
      dealershipSettingsService.getEmailAi(),
    ])

    let loadedSms = null
    if (smsResult.status === 'fulfilled' && smsResult.value) {
      loadedSms = smsResult.value
      const hideDetails = Boolean(loadedSms.connected)
      setSms({
        ...EMPTY_SMS,
        ...loadedSms,
        authToken: '',
        accountSid: hideDetails ? '' : loadedSms.accountSid,
        phoneNumber: hideDetails ? '' : loadedSms.phoneNumber,
        carrierProfileId: hideDetails ? '' : loadedSms.carrierProfileId || '',
      })
    } else if (smsResult.status === 'rejected') {
      showToast(smsResult.reason?.message || 'Unable to load text message settings.', 'error')
    }

    if (emailResult.status === 'fulfilled' && emailResult.value) {
      const loadedEmail = emailResult.value
      setEmailAi(loadedEmail)
      setEmailForm({
        dealershipName: loadedEmail.dealershipName || user?.dealership || '',
        managerMobile: loadedEmail.managerMobile || loadedSms?.managerMobile || '',
        managerEmail: loadedEmail.managerEmail || loadedSms?.managerEmail || '',
        crmAdfEmail: loadedEmail.crmAdfEmail || '',
      })
    } else {
      if (emailResult.status === 'rejected') {
        showToast(emailResult.reason?.message || 'Unable to load Email AI.', 'error')
      }
      setEmailForm({
        dealershipName: user?.dealership || '',
        managerMobile: loadedSms?.managerMobile || '',
        managerEmail: loadedSms?.managerEmail || '',
        crmAdfEmail: '',
      })
    }

    setLoading(false)
  }, [showToast, user?.dealership])

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(t)
  }, [load])

  const updateSms = (patch) => {
    setSms((prev) => ({ ...prev, ...patch }))
    setSmsErrors((prev) => {
      const next = { ...prev }
      Object.keys(patch).forEach((key) => {
        delete next[key]
      })
      return next
    })
  }

  const saveSms = async () => {
    const errors = validateSms(sms)
    setSmsErrors(errors)
    if (Object.keys(errors).length > 0) return

    setSavingSms(true)
    try {
      const saved = await dealershipSettingsService.updateDealershipSmsAccount({
        ...sms,
        phoneNumber: sms.phoneNumber.replace(/\s/g, ''),
        managerMobile: sms.managerMobile.replace(/\s/g, ''),
        managerEmail: String(sms.managerEmail || '').trim(),
        carrierProfileId: needsProfileId(sms.providerType) ? sms.carrierProfileId : '',
      })
      setSms({
        ...EMPTY_SMS,
        providerType: saved.providerType || sms.providerType,
        timezone: saved.timezone || sms.timezone,
        legalName: saved.legalName || sms.legalName,
        smsA2pStatus: saved.smsA2pStatus || sms.smsA2pStatus,
        managerMobile: saved.managerMobile || sms.managerMobile.replace(/\s/g, ''),
        managerEmail: saved.managerEmail || String(sms.managerEmail || '').trim(),
        hasAuthToken: true,
        connected: true,
        authToken: '',
        accountSid: '',
        phoneNumber: '',
        carrierProfileId: '',
      })
      setShowSecret(false)
      showToast('Text message account saved.')
    } catch (err) {
      showToast(
        err.message || 'Unable to save the text message account. The server API is not ready yet.',
        'error',
      )
    } finally {
      setSavingSms(false)
    }
  }

  const saveLegalName = async () => {
    const legalName = String(sms.legalName || '').trim()
    if (!legalName) {
      setLegalError('Enter the legal dealership name.')
      return
    }
    if (legalName.length > 191) {
      setLegalError('Legal dealership name is too long.')
      return
    }
    setLegalError('')
    setSavingLegal(true)
    try {
      const saved = await dealershipSettingsService.updateDealershipLegalName(legalName)
      setSms((prev) => ({
        ...prev,
        legalName: saved.legalName || legalName,
        smsA2pStatus: saved.smsA2pStatus || prev.smsA2pStatus,
      }))
      showToast('Legal dealership name saved.')
    } catch (err) {
      showToast(err.message || 'Unable to save the legal dealership name.', 'error')
    } finally {
      setSavingLegal(false)
    }
  }

  const updateEmail = (patch) => {
    setEmailForm((prev) => ({ ...prev, ...patch }))
    setEmailErrors((prev) => {
      const next = { ...prev }
      Object.keys(patch).forEach((key) => {
        delete next[key]
      })
      return next
    })
  }

  const activateEmail = async () => {
    const errors = validateEmailOnly(emailForm)
    setEmailErrors(errors)
    if (Object.keys(errors).length > 0) return

    setActivating(true)
    try {
      const saved = await dealershipSettingsService.onboardEmailOnly(emailForm)
      setEmailAi(saved)
      setEmailForm((prev) => ({
        ...prev,
        dealershipName: saved.dealershipName || prev.dealershipName,
        managerMobile: saved.managerMobile || prev.managerMobile,
        managerEmail: saved.managerEmail || prev.managerEmail,
        crmAdfEmail: saved.crmAdfEmail || '',
      }))
      setCopied(false)
      showToast(saved.message || 'Email AI is on. Copy the address below.')
    } catch (err) {
      showToast(err.message || 'Unable to activate Email AI.', 'error')
    } finally {
      setActivating(false)
    }
  }

  const saveCrmAdfEmail = async () => {
    const crmAdfEmail = String(emailForm.crmAdfEmail || '').trim()
    if (crmAdfEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(crmAdfEmail)) {
      setEmailErrors((prev) => ({
        ...prev,
        crmAdfEmail: 'Enter a valid CRM email, or leave this blank.',
      }))
      return
    }

    setSavingCrm(true)
    try {
      const saved = await dealershipSettingsService.onboardEmailOnly({
        dealershipName: emailForm.dealershipName || emailAi?.dealershipName || user?.dealership || '',
        managerMobile: emailForm.managerMobile || emailAi?.managerMobile || '',
        managerEmail: emailForm.managerEmail || emailAi?.managerEmail || '',
        crmAdfEmail,
      })
      setEmailAi(saved)
      setEmailForm((prev) => ({ ...prev, crmAdfEmail: saved.crmAdfEmail || '' }))
      showToast(
        saved.crmAdfEmail
          ? 'CRM email saved. Notes go there when an appointment is booked or a buyer arrives.'
          : 'CRM email cleared. No ADF notes will be emailed.',
      )
    } catch (err) {
      showToast(err.message || 'Unable to save the CRM email.', 'error')
    } finally {
      setSavingCrm(false)
    }
  }

  const copyAddress = async () => {
    const address = emailAi?.inboundEmail
    if (!address) return
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
      showToast('Address copied.')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      showToast('Unable to copy the address.', 'error')
    }
  }

  const emailLive = Boolean(emailAi?.inboundEmail) && emailAi?.planType === 'email_only'
  const planFull = emailAi?.planType === 'full'
  const textConnected = Boolean(sms.connected || sms.hasAuthToken)
  const showChoice = !loading && !emailLive && !planFull && !textConnected
  const showSmsForm = !loading && (planFull || textConnected || textChoice === 'yes' || emailLive)
  const showEmailForm = showChoice && textChoice === 'no'
  const syncedAt = formatSyncedAt(emailAi?.lastSyncedAt)
  const headerBadge = emailLive
    ? { variant: 'ready', label: 'Connected & Live' }
    : textConnected
      ? { variant: 'ready', label: 'Connected' }
      : { variant: 'pending', label: 'Not connected' }
  const a2pStatus = String(sms.smsA2pStatus || 'none').toLowerCase()
  const a2pBadge =
    a2pStatus === 'registered'
      ? { variant: 'ready', label: 'Registered' }
      : a2pStatus === 'pending'
        ? { variant: 'pending', label: 'Pending' }
        : { variant: 'error', label: 'Not registered' }
  const previewName = String(sms.legalName || '').trim() || 'BMW of Miami LLC'
  const firstMessagePreview = `Hi John, this is ${previewName}. Your Accord is still available. Reply STOP to opt out.`

  return (
    <div className="mx-auto w-full max-w-3xl">
      <Breadcrumbs />
      <PageHeader
        title="Dealership Settings"
        description={`Configuration for ${user?.dealership || 'this dealership'}.`}
      />
      <Card id="text-messages" className="space-y-4">
        <div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Text messages</h2>
            {!loading && <Badge variant={headerBadge.variant}>{headerBadge.label}</Badge>}
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {emailLive
              ? 'Lead sites and the nightly CRM files send mail to this address. Texting stays off until Twilio is added on this same store.'
              : 'Connect the text account this dealership already has. Customers text that number, and Model 31 replies with this account. The dealership keeps its own text bill and registration.'}
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center py-10">
            <LoadingSpinner size={24} />
          </div>
        ) : (
          <div className="grid gap-4">
            {emailLive && (
              <div className="grid gap-3 rounded-lg border border-[var(--border-default)] p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={syncedAt ? 'ready' : 'pending'}>
                    {syncedAt ? `Auto-Sync Active • Last synced ${syncedAt}` : 'Waiting for first feed'}
                  </Badge>
                </div>
                <div>
                  <p className="text-sm font-medium text-[var(--text-primary)]">Email address</p>
                  <p className="mt-1 break-all font-mono text-sm text-[var(--text-primary)]">{emailAi.inboundEmail}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={copyAddress}>
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                  <Link to="/dealership/crm" className="btn btn-secondary no-underline">
                    Upload CSV
                  </Link>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Put this address on CarGurus, Craigslist, Facebook, and the nightly CRM feed. The upload buttons stay as the backup until that feed arrives.
                </p>
                <div>
                  <Input
                    label="CRM email (optional)"
                    name="liveCrmAdfEmail"
                    type="email"
                    value={emailForm.crmAdfEmail}
                    error={emailErrors.crmAdfEmail}
                    placeholder="leads@yourcrm.com"
                    autoComplete="off"
                    onChange={(event) => updateEmail({ crmAdfEmail: event.target.value })}
                  />
                  <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                    Only used when an appointment is booked or a buyer arrives. Leave blank to skip CRM notes.
                  </p>
                  <div className="mt-3 flex justify-end">
                    <Button variant="secondary" onClick={saveCrmAdfEmail} disabled={savingCrm}>
                      {savingCrm ? <LoadingSpinner size={16} /> : 'Save CRM email'}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {showChoice && (
              <div className="grid gap-3">
                <p className="text-sm font-medium text-[var(--text-primary)]">Do you already have Twilio?</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    className={`rounded-lg border px-3 py-3 text-left text-sm ${
                      textChoice === 'yes'
                        ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)]/10'
                        : 'border-[var(--border-default)]'
                    }`}
                    onClick={() => setTextChoice('yes')}
                  >
                    <span className="font-medium text-[var(--text-primary)]">Yes</span>
                    <span className="mt-1 block text-[var(--text-secondary)]">Use the text account this store already has.</span>
                  </button>
                  <button
                    type="button"
                    className={`rounded-lg border px-3 py-3 text-left text-sm ${
                      textChoice === 'no'
                        ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)]/10'
                        : 'border-[var(--border-default)]'
                    }`}
                    onClick={() => setTextChoice('no')}
                  >
                    <span className="font-medium text-[var(--text-primary)]">No</span>
                    <span className="mt-1 block text-[var(--text-secondary)]">Start with email only. Texting can be added later.</span>
                  </button>
                </div>
              </div>
            )}

            {showEmailForm && (
              <div className="grid gap-4">
                <Input
                  label="Dealership name"
                  name="dealershipName"
                  value={emailForm.dealershipName}
                  error={emailErrors.dealershipName}
                  placeholder="Miami Motors"
                  autoComplete="organization"
                  onChange={(event) => updateEmail({ dealershipName: event.target.value })}
                />
                <div>
                  <Input
                    label="Manager’s mobile"
                    name="emailManagerMobile"
                    value={emailForm.managerMobile}
                    error={emailErrors.managerMobile}
                    placeholder="+13059998888"
                    autoComplete="off"
                    onChange={(event) => updateEmail({ managerMobile: event.target.value })}
                  />
                  <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                    Enter the BDC Manager or Sales Manager’s personal cell phone (do not enter a dealership landline).
                  </p>
                </div>
                <div>
                  <Input
                    label="Manager’s email"
                    name="emailManagerEmail"
                    type="email"
                    value={emailForm.managerEmail}
                    error={emailErrors.managerEmail}
                    placeholder="manager@miamimotors.com"
                    autoComplete="off"
                    onChange={(event) => updateEmail({ managerEmail: event.target.value })}
                  />
                  <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                    The new address is emailed here.
                  </p>
                </div>
                <div>
                  <Input
                    label="CRM email (optional)"
                    name="emailCrmAdfEmail"
                    type="email"
                    value={emailForm.crmAdfEmail}
                    error={emailErrors.crmAdfEmail}
                    placeholder="leads@yourcrm.com"
                    autoComplete="off"
                    onChange={(event) => updateEmail({ crmAdfEmail: event.target.value })}
                  />
                  <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                    Optional. When an appointment is booked or a buyer arrives, Model 31 emails that CRM an ADF note for the same customer.
                  </p>
                </div>
                <div className="flex justify-end">
                  <Button onClick={activateEmail} disabled={activating}>
                    {activating ? <LoadingSpinner size={16} /> : 'Activate Email AI'}
                  </Button>
                </div>
              </div>
            )}

            {showSmsForm && (
              <div className={emailLive && !textConnected ? 'rounded-lg border border-[var(--border-default)] p-4' : ''}>
                <TextAccountForm
                  sms={sms}
                  smsErrors={smsErrors}
                  showSecret={showSecret}
                  onToggleSecret={() => setShowSecret((value) => !value)}
                  savingSms={savingSms}
                  onChange={updateSms}
                  onSave={saveSms}
                  title={emailLive && !textConnected ? 'Add Twilio later' : ''}
                  hint={
                    emailLive && !textConnected
                      ? 'Paste the keys on this same store when texting should turn on. The leads and this email address stay.'
                      : ''
                  }
                />
              </div>
            )}
          </div>
        )}
      </Card>

      <Card className="mt-6 space-y-5">
        <div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Texting compliance (TCPA)
            </h2>
            {!loading && <Badge variant={a2pBadge.variant}>{a2pBadge.label}</Badge>}
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            The legal name and A2P registration used before any automatic text is sent.
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center py-10">
            <LoadingSpinner size={24} />
          </div>
        ) : (
          <div className="grid gap-5">
            <div>
              <Input
                label="Legal dealership name"
                name="legalName"
                value={sms.legalName}
                error={legalError}
                placeholder="BMW of Miami LLC"
                autoComplete="organization"
                onChange={(event) => {
                  setLegalError('')
                  updateSms({ legalName: event.target.value })
                }}
              />
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                The full legal name of the dealership, as it should appear in the first text.
              </p>
              <div className="mt-3 flex justify-end">
                <Button onClick={saveLegalName} disabled={savingLegal}>
                  {savingLegal ? <LoadingSpinner size={16} /> : 'Save legal name'}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] pt-4">
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">A2P 10DLC registration</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Automatic texts can only send from a registered number. Anything else is blocked.
                </p>
              </div>
              <Badge variant={a2pBadge.variant}>{a2pBadge.label}</Badge>
            </div>

            <div className="border-t border-[var(--border-default)] pt-4">
              <p className="text-sm font-medium text-[var(--text-primary)]">First message preview</p>
              <div className="mt-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-muted)] px-4 py-3">
                <p className="text-sm text-[var(--text-primary)]">{firstMessagePreview}</p>
              </div>
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                Added automatically to the first text to each customer. Not editable.
              </p>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
