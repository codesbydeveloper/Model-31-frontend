import { useCallback, useEffect, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Copy, Eye, EyeOff } from 'lucide-react'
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

const PROFILE_PROVIDERS = new Set(['Sinch', 'Bandwidth'])

const EMPTY_FORM = {
  providerType: 'Twilio',
  accountSid: '',
  authToken: '',
  phoneNumber: '',
  profileAppId: '',
  carrierProfileId: '',
  managerMobile: '',
  seniorCloserMobile: '',
  managerEmail: '',
  crmAdfEmail: '',
  legalName: '',
  intakeEmail: '',
  dailyCrmFeedEmail: '',
  firstMessagePreview: '',
  smsA2pStatus: 'none',
  hasAuthToken: false,
  connected: false,
}

const EMPTY_QUICK_START = {
  name: '',
  managerMobile: '',
  managerEmail: '',
}

const VOICE_DAYS = [
  ['sun', 'Sunday'],
  ['mon', 'Monday'],
  ['tue', 'Tuesday'],
  ['wed', 'Wednesday'],
  ['thu', 'Thursday'],
  ['fri', 'Friday'],
  ['sat', 'Saturday'],
]

const EMPTY_VOICE = {
  hours: {
    sun: null,
    mon: { open: '09:00', close: '19:00' },
    tue: { open: '09:00', close: '19:00' },
    wed: { open: '09:00', close: '19:00' },
    thu: { open: '09:00', close: '19:00' },
    fri: { open: '09:00', close: '19:00' },
    sat: { open: '09:00', close: '18:00' },
  },
  staffRingPhones: '',
  bdcPhones: '',
}

function phonesToText(list) {
  return Array.isArray(list) ? list.join(', ') : String(list || '')
}

function parsePhoneList(value) {
  return String(value || '')
    .split(/[\n,;]+/)
    .map((item) => item.replace(/\s/g, ''))
    .filter(Boolean)
}

function needsProfileId(providerType) {
  return PROFILE_PROVIDERS.has(providerType)
}

function isValidPhone(value) {
  return /^\+[1-9]\d{7,14}$/.test(String(value || '').replace(/\s/g, ''))
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim())
}

/** A2P colors: 🟧 none · 🟩 registered · 🟨 pending · 🟥 failed */
function a2pBadgeFor(status) {
  const value = String(status || 'none').toLowerCase()
  if (value === 'registered' || value === 'approved' || value === 'active') {
    return { variant: 'ready', label: 'Registered', swatch: '🟩' }
  }
  if (value === 'pending' || value === 'in_review' || value === 'submitted') {
    return { variant: 'pending', label: 'Pending', swatch: '🟨' }
  }
  if (value === 'failed' || value === 'rejected' || value === 'error') {
    return { variant: 'error', label: 'Failed', swatch: '🟥' }
  }
  return { variant: 'warn', label: 'Not registered', swatch: '🟧' }
}

function defaultFirstPreview(legalName) {
  const name = String(legalName || '').trim() || 'BMW of Miami LLC'
  return `Hi John, this is ${name}. Your Accord is still available. Reply STOP to opt out.`
}

export default function DealershipSettingsPage({ readOnly = false }) {
  const { user } = useAuth()
  const { showToast } = useToast()
  const locked = Boolean(readOnly)
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState({})
  const [quickStart, setQuickStart] = useState(EMPTY_QUICK_START)
  const [quickErrors, setQuickErrors] = useState({})
  const [showSecret, setShowSecret] = useState(false)
  const [loading, setLoading] = useState(true)
  const [savingCarrier, setSavingCarrier] = useState(false)
  const [savingContact, setSavingContact] = useState(false)
  const [savingLegal, setSavingLegal] = useState(false)
  const [activating, setActivating] = useState(false)
  const [copiedIntake, setCopiedIntake] = useState(false)
  const [copiedFeed, setCopiedFeed] = useState(false)
  const [showCarrierKeys, setShowCarrierKeys] = useState(false)
  const [oemLegalDisclaimer, setOemLegalDisclaimer] = useState('')
  const [savingOem, setSavingOem] = useState(false)
  const [emailDomain, setEmailDomain] = useState('')
  const [savingEmailDomain, setSavingEmailDomain] = useState(false)
  const [voiceForm, setVoiceForm] = useState(EMPTY_VOICE)
  const [voiceError, setVoiceError] = useState('')
  const [savingVoice, setSavingVoice] = useState(false)

  const applyAccount = useCallback((account, dealershipName = '') => {
    if (!account) {
      setForm(EMPTY_FORM)
      setQuickStart({ name: dealershipName, managerMobile: '', managerEmail: '' })
      return
    }
    setForm({
      ...EMPTY_FORM,
      ...account,
      authToken: '',
    })
    setQuickStart({
      name: dealershipName,
      managerMobile: account.managerMobile || '',
      managerEmail: account.managerEmail || '',
    })
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [account, settings, voice] = await Promise.all([
        dealershipSettingsService.getDealershipSmsAccount(),
        dealershipSettingsService.getDealershipSettings().catch(() => null),
        dealershipSettingsService.getVoiceSettings().catch((err) => ({
          __error: err?.message || 'Voice settings could not be loaded.',
        })),
      ])
      applyAccount(account, user?.dealership || '')
      setOemLegalDisclaimer(settings?.oemLegalDisclaimer || '')
      setEmailDomain(settings?.emailDomain || '')
      if (voice?.__error) {
        setVoiceForm(EMPTY_VOICE)
        setVoiceError(voice.__error)
      } else {
        setVoiceForm({
          hours: voice?.hours || EMPTY_VOICE.hours,
          staffRingPhones: phonesToText(voice?.staffRingPhones),
          bdcPhones: phonesToText(voice?.bdcPhones),
        })
        setVoiceError('')
      }
    } catch (err) {
      showToast(err?.message || 'Unable to load settings.', 'error')
      applyAccount(null, user?.dealership || '')
      setOemLegalDisclaimer('')
      setEmailDomain('')
      setVoiceForm(EMPTY_VOICE)
      setVoiceError(err?.message || 'Voice settings could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [applyAccount, showToast, user?.dealership])

  const saveOemDisclaimer = async () => {
    setSavingOem(true)
    try {
      const saved = await dealershipSettingsService.updateOemLegalDisclaimer(oemLegalDisclaimer)
      setOemLegalDisclaimer(saved?.oemLegalDisclaimer ?? oemLegalDisclaimer)
      showToast('OEM disclaimer saved.')
    } catch (err) {
      showToast(err.message || 'Unable to save the OEM disclaimer.', 'error')
    } finally {
      setSavingOem(false)
    }
  }

  const saveEmailDomain = async () => {
    setSavingEmailDomain(true)
    try {
      const saved = await dealershipSettingsService.updateEmailDomain(emailDomain)
      setEmailDomain(saved?.emailDomain ?? emailDomain)
      showToast('Dealer email domain saved.')
    } catch (err) {
      showToast(err.message || 'Unable to save the email domain.', 'error')
    } finally {
      setSavingEmailDomain(false)
    }
  }

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(t)
  }, [load])

  const patchForm = (patch) => {
    setForm((prev) => ({ ...prev, ...patch }))
    setErrors((prev) => {
      const next = { ...prev }
      Object.keys(patch).forEach((key) => {
        delete next[key]
      })
      return next
    })
  }

  const patchQuick = (patch) => {
    setQuickStart((prev) => ({ ...prev, ...patch }))
    setQuickErrors((prev) => {
      const next = { ...prev }
      Object.keys(patch).forEach((key) => {
        delete next[key]
      })
      return next
    })
  }

  const saveCarrier = async () => {
    const nextErrors = {}
    if (!form.providerType) nextErrors.providerType = 'Choose the text company.'
    if (!form.accountSid.trim() && !form.hasAuthToken) {
      nextErrors.accountSid = 'Enter the account key from the text company.'
    }
    if (!form.authToken.trim() && !form.hasAuthToken) {
      nextErrors.authToken = 'Enter the secret key from the text company.'
    }
    const phone = form.phoneNumber.replace(/\s/g, '')
    if (!phone) nextErrors.phoneNumber = 'Enter the phone number customers will text.'
    else if (!isValidPhone(phone)) {
      nextErrors.phoneNumber = 'Start with + and the country code, like +13051112222.'
    }
    const profileAppId = String(form.profileAppId || form.carrierProfileId || '').trim()
    if (needsProfileId(form.providerType) && !profileAppId && !form.hasAuthToken) {
      nextErrors.profileAppId = 'Sinch and Bandwidth need a Profile / App ID.'
    }
    setErrors((prev) => ({ ...prev, ...nextErrors }))
    if (Object.keys(nextErrors).length > 0) {
      if (
        nextErrors.accountSid ||
        nextErrors.authToken ||
        nextErrors.profileAppId ||
        nextErrors.carrierProfileId
      ) {
        setShowCarrierKeys(true)
      }
      return
    }

    setSavingCarrier(true)
    try {
      const body = {
        providerType: form.providerType,
        phoneNumber: phone,
        profileAppId,
      }
      if (form.accountSid.trim()) body.accountSid = form.accountSid.trim()
      if (form.authToken.trim()) body.authToken = form.authToken.trim()

      const saved = await dealershipSettingsService.updateDealershipSmsAccount(body)
      setForm((prev) => ({
        ...prev,
        ...saved,
        authToken: '',
        hasAuthToken: true,
        connected: true,
      }))
      setShowSecret(false)
      showToast('Carrier settings saved.')
    } catch (err) {
      showToast(err.message || 'Unable to save carrier settings.', 'error')
    } finally {
      setSavingCarrier(false)
    }
  }

  const saveContact = async () => {
    const nextErrors = {}
    const managerMobile = form.managerMobile.replace(/\s/g, '')
    if (!managerMobile) nextErrors.managerMobile = 'Enter the manager’s personal cell phone.'
    else if (!isValidPhone(managerMobile)) {
      nextErrors.managerMobile = 'Start with + and the country code, like +13059998888.'
    }

    const seniorCloserMobile = String(form.seniorCloserMobile || '').replace(/\s/g, '')
    if (seniorCloserMobile && !isValidPhone(seniorCloserMobile)) {
      nextErrors.seniorCloserMobile =
        'Start with + and the country code, like +13058887777, or leave blank.'
    }

    const managerEmail = String(form.managerEmail || '').trim()
    if (managerEmail && !isValidEmail(managerEmail)) {
      nextErrors.managerEmail = 'Enter a valid email, or leave this blank.'
    }

    const crmAdfEmail = String(form.crmAdfEmail || '').trim()
    if (crmAdfEmail && !isValidEmail(crmAdfEmail)) {
      nextErrors.crmAdfEmail = 'Enter a valid CRM email, or leave this blank.'
    }

    setErrors((prev) => ({ ...prev, ...nextErrors }))
    if (Object.keys(nextErrors).length > 0) return

    setSavingContact(true)
    try {
      // Partial PUT — no carrier keys required
      const saved = await dealershipSettingsService.updateDealershipSmsAccount({
        managerMobile,
        seniorCloserMobile,
        managerEmail,
        crmAdfEmail,
      })
      setForm((prev) => ({
        ...prev,
        managerMobile: saved.managerMobile || managerMobile,
        seniorCloserMobile: saved.seniorCloserMobile ?? seniorCloserMobile,
        managerEmail: saved.managerEmail ?? managerEmail,
        crmAdfEmail: saved.crmAdfEmail ?? crmAdfEmail,
        intakeEmail: saved.intakeEmail || prev.intakeEmail,
        dailyCrmFeedEmail: saved.dailyCrmFeedEmail || prev.dailyCrmFeedEmail,
      }))
      showToast('Manager and CRM settings saved.')
    } catch (err) {
      showToast(err.message || 'Unable to save manager settings.', 'error')
    } finally {
      setSavingContact(false)
    }
  }

  const saveLegalName = async () => {
    const legalName = String(form.legalName || '').trim()
    if (!legalName) {
      setErrors((prev) => ({ ...prev, legalName: 'Enter the legal dealership name.' }))
      return
    }
    if (legalName.length > 191) {
      setErrors((prev) => ({ ...prev, legalName: 'Legal dealership name is too long.' }))
      return
    }

    setSavingLegal(true)
    try {
      const saved = await dealershipSettingsService.updateDealershipSmsAccount({ legalName })
      setForm((prev) => ({
        ...prev,
        legalName: saved.legalName || legalName,
        smsA2pStatus: saved.smsA2pStatus || prev.smsA2pStatus,
        firstMessagePreview: saved.firstMessagePreview || prev.firstMessagePreview,
      }))
      showToast('Legal dealership name saved.')
    } catch (err) {
      showToast(err.message || 'Unable to save the legal dealership name.', 'error')
    } finally {
      setSavingLegal(false)
    }
  }

  const runQuickStart = async () => {
    const nextErrors = {}
    const name = String(quickStart.name || '').trim()
    if (!name) nextErrors.name = 'Enter the dealership name.'
    else if (name.length > 191) nextErrors.name = 'Dealership name is too long.'

    const managerMobile = String(quickStart.managerMobile || '').replace(/\s/g, '')
    if (!managerMobile) nextErrors.managerMobile = 'Enter the manager’s personal cell phone.'
    else if (!isValidPhone(managerMobile)) {
      nextErrors.managerMobile = 'Start with + and the country code, like +13059998888.'
    }

    const managerEmail = String(quickStart.managerEmail || '').trim()
    if (!managerEmail) nextErrors.managerEmail = 'Enter the manager’s email.'
    else if (!isValidEmail(managerEmail)) {
      nextErrors.managerEmail = 'Enter a valid email, like manager@miamimotors.com.'
    }

    setQuickErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setActivating(true)
    try {
      const created = await dealershipSettingsService.onboardEmailOnly({
        name,
        managerMobile,
        managerEmail,
      })
      showToast(created.message || 'Intake email created.')
      await load()
    } catch (err) {
      showToast(err.message || 'Unable to create the intake email.', 'error')
    } finally {
      setActivating(false)
    }
  }

  const copyText = async (value, kind) => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      if (kind === 'intake') {
        setCopiedIntake(true)
        window.setTimeout(() => setCopiedIntake(false), 2000)
      } else {
        setCopiedFeed(true)
        window.setTimeout(() => setCopiedFeed(false), 2000)
      }
      showToast('Copied.')
    } catch {
      showToast('Unable to copy.', 'error')
    }
  }

  const a2pBadge = a2pBadgeFor(form.smsA2pStatus)
  const preview = form.firstMessagePreview || defaultFirstPreview(form.legalName)
  const voiceBadge = dealershipSettingsService.voiceStatusFor({
    account: form,
    voiceError,
  })

  const patchVoiceHours = (day, patch) => {
    setVoiceForm((prev) => {
      const current = prev.hours?.[day]
      if (patch.closed) {
        return { ...prev, hours: { ...prev.hours, [day]: null } }
      }
      const nextDay = {
        open: patch.open ?? current?.open ?? '09:00',
        close: patch.close ?? current?.close ?? '19:00',
      }
      return { ...prev, hours: { ...prev.hours, [day]: nextDay } }
    })
  }

  const saveVoice = async () => {
    const staffRingPhones = parsePhoneList(voiceForm.staffRingPhones)
    const bdcPhones = parsePhoneList(voiceForm.bdcPhones)
    const badStaff = staffRingPhones.find((phone) => !isValidPhone(phone))
    const badBdc = bdcPhones.find((phone) => !isValidPhone(phone))
    if (badStaff) {
      showToast('Staff ring phones must start with + and the country code.', 'error')
      return
    }
    if (badBdc) {
      showToast('BDC team phones must start with + and the country code.', 'error')
      return
    }

    setSavingVoice(true)
    try {
      const saved = await dealershipSettingsService.updateVoiceSettings({
        hours: voiceForm.hours,
        staffRingPhones,
        bdcPhones,
      })
      setVoiceForm({
        hours: saved.hours || voiceForm.hours,
        staffRingPhones: phonesToText(saved.staffRingPhones),
        bdcPhones: phonesToText(saved.bdcPhones),
      })
      setVoiceError('')
      showToast('Voice settings saved.')
    } catch (err) {
      showToast(err.message || 'Unable to save Voice settings.', 'error')
    } finally {
      setSavingVoice(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <Breadcrumbs />
      <PageHeader
        title="Settings"
        description={
          locked
            ? `View-only settings for ${user?.dealership || 'this store'}.`
            : `Dealership setup for ${user?.dealership || 'this store'}.`
        }
      />
      {locked ? (
        <p className="mb-4 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-muted)] px-3 py-2 text-sm text-[var(--text-secondary)]">
          View only — ask a Dealership Admin to change these settings.
        </p>
      ) : null}

      {loading ? (
        <Card className="flex justify-center py-12">
          <LoadingSpinner size={24} />
        </Card>
      ) : (
        <fieldset disabled={locked} className="m-0 grid min-w-0 gap-6 border-0 p-0">
          {/* Carrier — simple fields first; API keys collapsed (Step 7) */}
          <Card className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Carrier &amp; phone</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Pick the carrier and the customer-facing phone number. API keys are optional for most dealers.
                </p>
              </div>
              <Badge variant={form.connected ? 'ready' : 'warn'}>
                {form.connected ? '🟩 Connected' : '🟧 Not connected'}
              </Badge>
            </div>

            <Select
              label="Carrier"
              name="providerType"
              value={form.providerType}
              error={errors.providerType}
              options={PROVIDERS}
              onChange={(event) => patchForm({ providerType: event.target.value })}
            />
            <Input
              label="Phone number"
              name="phoneNumber"
              value={form.phoneNumber}
              error={errors.phoneNumber}
              placeholder="+13051112222"
              autoComplete="off"
              onChange={(event) => patchForm({ phoneNumber: event.target.value })}
            />

            <div className="rounded-[var(--radius-md)] border border-[var(--border-default)]">
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-3 text-left text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
                aria-expanded={showCarrierKeys}
                onClick={() => setShowCarrierKeys((value) => !value)}
              >
                {showCarrierKeys ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                <span>Have your own Twilio/Telnyx keys? Click here</span>
              </button>

              {showCarrierKeys ? (
                <div className="space-y-4 border-t border-[var(--border-default)] px-3 py-4">
                  <p className="text-xs text-[var(--text-secondary)]">
                    Only needed if this rooftop brings its own carrier account. Most small dealers can skip this.
                  </p>
                  <Input
                    label="Account key"
                    name="accountSid"
                    value={form.accountSid}
                    error={errors.accountSid}
                    placeholder={
                      form.hasAuthToken ? 'Leave blank to keep the saved key' : 'Account ID from the carrier'
                    }
                    autoComplete="off"
                    onChange={(event) => patchForm({ accountSid: event.target.value })}
                  />
                  <div>
                    <Input
                      label="Secret key"
                      name="authToken"
                      type={showSecret ? 'text' : 'password'}
                      value={form.authToken}
                      error={errors.authToken}
                      placeholder={
                        form.hasAuthToken
                          ? 'Leave blank to keep the saved secret'
                          : 'Secret key from the carrier'
                      }
                      autoComplete="new-password"
                      onChange={(event) => patchForm({ authToken: event.target.value })}
                    />
                    <button
                      type="button"
                      className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--brand-accent)] hover:underline"
                      onClick={() => setShowSecret((value) => !value)}
                    >
                      {showSecret ? <EyeOff size={14} /> : <Eye size={14} />}
                      {showSecret ? 'Hide secret key' : 'Show secret key'}
                    </button>
                  </div>
                  <div>
                    <Input
                      label="Profile / App ID (optional)"
                      name="profileAppId"
                      value={form.profileAppId || form.carrierProfileId}
                      error={errors.profileAppId || errors.carrierProfileId}
                      placeholder={
                        form.providerType === 'Sinch'
                          ? 'Sinch service plan ID'
                          : form.providerType === 'Bandwidth'
                            ? 'Bandwidth application ID'
                            : form.providerType === 'Telnyx'
                              ? 'Telnyx profile / app ID'
                              : 'Profile or App ID from the carrier'
                      }
                      autoComplete="off"
                      onChange={(event) =>
                        patchForm({
                          profileAppId: event.target.value,
                          carrierProfileId: event.target.value,
                        })
                      }
                    />
                    <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                      Needed for Telnyx, Sinch, and Bandwidth. Leave blank for Twilio if you do not use one.
                    </p>
                  </div>
                </div>
              ) : null}
            </div>

            {!locked ? (
              <div className="flex justify-end">
                <Button
                  onClick={saveCarrier}
                  disabled={savingCarrier}
                  className="!border-transparent !bg-[#F97316] !text-white hover:!bg-[#EA580C] focus-visible:!outline-[#F97316] disabled:opacity-60"
                >
                  {savingCarrier ? (
                    <LoadingSpinner size={16} />
                  ) : (
                    'Connect Dealership Phone & Carrier'
                  )}
                </Button>
              </div>
            ) : null}
          </Card>

          {/* Step 8 — Voice card */}
          <Card className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Voice</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Business hours, staff ring phones, and BDC team phones. Hot buyers transfer to
                  the Senior Closer or BDC team.
                </p>
              </div>
              <Badge variant={voiceBadge.variant}>
                {voiceBadge.swatch} {voiceBadge.label}
              </Badge>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">{voiceBadge.message}</p>

            <div className="space-y-2">
              <p className="text-sm font-medium text-[var(--text-primary)]">Business hours</p>
              {VOICE_DAYS.map(([day, label]) => {
                const value = voiceForm.hours?.[day]
                const closed = !value
                return (
                  <div
                    key={day}
                    className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[7rem_auto_1fr_1fr]"
                  >
                    <p className="text-sm text-[var(--text-primary)]">{label}</p>
                    <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={closed}
                        disabled={locked}
                        onChange={(event) =>
                          patchVoiceHours(day, { closed: event.target.checked })
                        }
                      />
                      Closed
                    </label>
                    <Input
                      label="Open"
                      name={`${day}-open`}
                      type="time"
                      value={value?.open || '09:00'}
                      disabled={locked || closed}
                      onChange={(event) => patchVoiceHours(day, { open: event.target.value })}
                    />
                    <Input
                      label="Close"
                      name={`${day}-close`}
                      type="time"
                      value={value?.close || '19:00'}
                      disabled={locked || closed}
                      onChange={(event) => patchVoiceHours(day, { close: event.target.value })}
                    />
                  </div>
                )
              })}
            </div>

            <div>
              <Input
                label="Staff ring phones"
                name="staffRingPhones"
                value={voiceForm.staffRingPhones}
                placeholder="+13051112222, +13051113333"
                autoComplete="off"
                onChange={(event) =>
                  setVoiceForm((prev) => ({ ...prev, staffRingPhones: event.target.value }))
                }
              />
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                During business hours these phones ring first. Separate numbers with commas.
              </p>
            </div>
            <div>
              <Input
                label="BDC team phones"
                name="bdcPhones"
                value={voiceForm.bdcPhones}
                placeholder="+13053334444, +13053335555"
                autoComplete="off"
                onChange={(event) =>
                  setVoiceForm((prev) => ({ ...prev, bdcPhones: event.target.value }))
                }
              />
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                Used when a hot buyer asks for a person and the Senior Closer does not pick up.
              </p>
            </div>
            <div>
              <Input
                label="Senior Closer cell"
                name="voiceSeniorCloserMobile"
                value={form.seniorCloserMobile}
                disabled
                placeholder="Save the Senior Closer cell in Manager & CRM"
              />
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                Already saved in Manager &amp; CRM. Transfers go to the Senior Closer or BDC team
                only.
              </p>
            </div>
            {!locked ? (
              <div className="flex justify-end">
                <Button onClick={saveVoice} disabled={savingVoice || Boolean(voiceError)}>
                  {savingVoice ? <LoadingSpinner size={16} /> : 'Save Voice'}
                </Button>
              </div>
            ) : null}
          </Card>

          {/* Manager + CRM ADF */}
          <Card className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Manager &amp; CRM</h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Manager cell is required. Senior Closer cell, manager email, and CRM ADF email are
                optional.
              </p>
            </div>
            <div>
              <Input
                label="Manager cell"
                name="managerMobile"
                value={form.managerMobile}
                error={errors.managerMobile}
                placeholder="+13059998888"
                autoComplete="off"
                onChange={(event) => patchForm({ managerMobile: event.target.value })}
              />
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                Personal cell for the BDC or Sales Manager — not a dealership landline.
              </p>
            </div>
            <div>
              <Input
                label="Senior Closer cell (optional)"
                name="seniorCloserMobile"
                value={form.seniorCloserMobile}
                error={errors.seniorCloserMobile}
                placeholder="+13058887777"
                autoComplete="off"
                onChange={(event) => patchForm({ seniorCloserMobile: event.target.value })}
              />
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                VIP / CALL alerts go here first. Leave blank to use the manager cell instead.
              </p>
            </div>
            <Input
              label="Manager email (optional)"
              name="managerEmail"
              type="email"
              value={form.managerEmail}
              error={errors.managerEmail}
              placeholder="manager@miamimotors.com"
              autoComplete="off"
              onChange={(event) => patchForm({ managerEmail: event.target.value })}
            />
            <div>
              <Input
                label="CRM ADF email (optional)"
                name="crmAdfEmail"
                type="email"
                value={form.crmAdfEmail}
                error={errors.crmAdfEmail}
                placeholder="leads@yourcrm.com"
                autoComplete="off"
                onChange={(event) => patchForm({ crmAdfEmail: event.target.value })}
              />
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                Used when an appointment is booked or a buyer arrives. Leave blank to skip ADF notes.
              </p>
            </div>
            {!locked ? (
              <div className="flex justify-end">
                <Button onClick={saveContact} disabled={savingContact}>
                  {savingContact ? <LoadingSpinner size={16} /> : 'Save'}
                </Button>
              </div>
            ) : null}
          </Card>

          {/* Step 8 — dealer email domain for CC collision pause */}
          <Card className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Dealer email domain
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Optional. When a rep from this domain CCs intake, AI pauses for 48 hours (same as
                CLAIM). Example: driveusmiami.com
              </p>
            </div>
            <Input
              label="Email domain"
              name="emailDomain"
              value={emailDomain}
              disabled={locked}
              placeholder="driveusmiami.com"
              onChange={(event) => setEmailDomain(event.target.value)}
            />
            {!locked ? (
              <div className="flex justify-end">
                <Button onClick={saveEmailDomain} disabled={savingEmailDomain}>
                  {savingEmailDomain ? <LoadingSpinner size={16} /> : 'Save domain'}
                </Button>
              </div>
            ) : null}
          </Card>

          {/* OEM / Brand Legal Disclaimer (Step 9) */}
          <Card className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                OEM / Brand Legal Disclaimer
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Optional. Paste the monthly manufacturer disclaimer here. When an AI SMS or email
                reply includes a $ price, this text is appended at the end. AI never quotes below
                inventory MAP or floor price.
              </p>
            </div>
            <div>
              <label
                htmlFor="oemLegalDisclaimer"
                className="mb-1.5 block text-sm font-medium text-[var(--text-primary)]"
              >
                Disclaimer text
              </label>
              <textarea
                id="oemLegalDisclaimer"
                name="oemLegalDisclaimer"
                rows={5}
                value={oemLegalDisclaimer}
                disabled={locked}
                placeholder="Price excludes tax, title, license…"
                onChange={(event) => setOemLegalDisclaimer(event.target.value)}
                className="w-full rounded-[var(--radius-md)] border border-[var(--border-default)] bg-white px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)] focus:ring-2 focus:ring-[var(--brand-accent)]/20 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>
            {!locked ? (
              <div className="flex justify-end">
                <Button onClick={saveOemDisclaimer} disabled={savingOem}>
                  {savingOem ? <LoadingSpinner size={16} /> : 'Save disclaimer'}
                </Button>
              </div>
            ) : null}
          </Card>

          {/* Intake email */}
          <Card className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Intake email</h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Lead sites send leads here. Copy and paste it into CarGurus, Craigslist, Facebook, and your website.
              </p>
            </div>
            {form.intakeEmail ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="break-all font-mono text-sm text-[var(--text-primary)]">{form.intakeEmail}</p>
                <Button variant="secondary" onClick={() => copyText(form.intakeEmail, 'intake')}>
                  {copiedIntake ? <Check size={16} /> : <Copy size={16} />}
                  {copiedIntake ? 'Copied' : 'Copy'}
                </Button>
              </div>
            ) : (
              <p className="text-sm text-[var(--text-secondary)]">
                No intake email yet. Use Small dealer quick-start below to create one.
              </p>
            )}
          </Card>

          {/* TCPA */}
          <Card className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">TCPA</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Legal name and A2P registration used before any automatic text is sent.
                </p>
              </div>
              <Badge variant={a2pBadge.variant}>
                {a2pBadge.swatch} {a2pBadge.label}
              </Badge>
            </div>

            <div>
              <Input
                label="Legal dealership name"
                name="legalName"
                value={form.legalName}
                error={errors.legalName}
                placeholder="BMW of Miami LLC"
                autoComplete="organization"
                onChange={(event) => patchForm({ legalName: event.target.value })}
              />
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                Full legal name as it should appear in the first text.
              </p>
              {!locked ? (
                <div className="mt-3 flex justify-end">
                  <Button onClick={saveLegalName} disabled={savingLegal}>
                    {savingLegal ? <LoadingSpinner size={16} /> : 'Save legal name'}
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] pt-4">
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">A2P 10DLC status</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  🟧 Not registered · 🟩 Registered · 🟨 Pending · 🟥 Failed
                </p>
              </div>
              <Badge variant={a2pBadge.variant}>
                {a2pBadge.swatch} {a2pBadge.label}
              </Badge>
            </div>

            <div className="border-t border-[var(--border-default)] pt-4">
              <p className="text-sm font-medium text-[var(--text-primary)]">First message preview</p>
              <div className="mt-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-muted)] px-4 py-3">
                <p className="text-sm text-[var(--text-primary)]">{preview}</p>
              </div>
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                Added automatically to the first text. Not editable here.
              </p>
            </div>
          </Card>

          {/* Small dealer quick-start */}
          <Card className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Small dealer quick-start</h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Name + cell + email creates the intake email. Carrier keys can be added later.
              </p>
            </div>
            <Input
              label="Dealership name"
              name="quickName"
              value={quickStart.name}
              error={quickErrors.name}
              placeholder="Miami Motors"
              autoComplete="organization"
              onChange={(event) => patchQuick({ name: event.target.value })}
            />
            <Input
              label="Manager cell"
              name="quickManagerMobile"
              value={quickStart.managerMobile}
              error={quickErrors.managerMobile}
              placeholder="+13059998888"
              autoComplete="off"
              onChange={(event) => patchQuick({ managerMobile: event.target.value })}
            />
            <Input
              label="Manager email"
              name="quickManagerEmail"
              type="email"
              value={quickStart.managerEmail}
              error={quickErrors.managerEmail}
              placeholder="manager@miamimotors.com"
              autoComplete="off"
              onChange={(event) => patchQuick({ managerEmail: event.target.value })}
            />
            {!locked ? (
              <div className="flex justify-end">
                <Button onClick={runQuickStart} disabled={activating}>
                  {activating ? <LoadingSpinner size={16} /> : 'Create intake email'}
                </Button>
              </div>
            ) : null}
          </Card>

          {/* Daily CRM Feed */}
          <Card className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Daily CRM Feed</h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Nightly inventory and lead files land on this address.
              </p>
            </div>
            {form.dailyCrmFeedEmail ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="break-all font-mono text-sm text-[var(--text-primary)]">
                  {form.dailyCrmFeedEmail}
                </p>
                <Button variant="secondary" onClick={() => copyText(form.dailyCrmFeedEmail, 'feed')}>
                  {copiedFeed ? <Check size={16} /> : <Copy size={16} />}
                  {copiedFeed ? 'Copied' : 'Copy'}
                </Button>
              </div>
            ) : (
              <p className="text-sm text-[var(--text-secondary)]">
                No Daily CRM Feed email yet. It appears after intake is created.
              </p>
            )}
            <ol className="list-decimal space-y-2 pl-5 text-sm text-[var(--text-secondary)]">
              <li>Copy the Daily CRM Feed email above.</li>
              <li>Paste it as the destination for your CRM’s nightly export.</li>
              <li>Confirm the first file arrives — Model 31 imports it automatically.</li>
            </ol>
          </Card>
        </fieldset>
      )}
    </div>
  )
}
