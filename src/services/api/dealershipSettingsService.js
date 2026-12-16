import { ApiError, apiRequest } from './http'

function boolValue(value, fallback = false) {
  if (typeof value === 'boolean') return value
  if (value == null || value === '') return fallback
  const text = String(value).toLowerCase()
  if (text === 'true' || text === 'on' || text === '1') return true
  if (text === 'false' || text === 'off' || text === '0') return false
  return fallback
}

function unwrapRecord(payload) {
  if (!payload || typeof payload !== 'object') return payload
  if (payload.data?.settings && typeof payload.data.settings === 'object') {
    return payload.data.settings
  }
  if (payload.settings && typeof payload.settings === 'object') return payload.settings
  if (payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
    return payload.data
  }
  return payload
}

function mapSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  return {
    leadAlerts: boolValue(source.leadAlerts, true),
    crmAutoSync: boolValue(source.crmAutoSync, true),
    appointmentReminders: boolValue(source.appointmentReminders, true),
    afterHoursRouting: boolValue(source.afterHoursRouting, false),
    oemLegalDisclaimer: String(
      source.oemLegalDisclaimer ?? source.oem_legal_disclaimer ?? '',
    ),
    // Step 8 — optional domain for email CC → AI pause
    emailDomain: String(
      source.emailDomain ??
        source.email_domain ??
        source.dealerEmailDomain ??
        source.dealer_email_domain ??
        '',
    ).trim(),
  }
}

export async function getDealershipSettings() {
  const payload = await apiRequest('/api/dealership/settings')
  return mapSettings(unwrapRecord(payload))
}

export async function updateDealershipSettings(settings) {
  const payload = await apiRequest('/api/dealership/settings', {
    method: 'PUT',
    body: mapSettings(settings),
  })
  return mapSettings(unwrapRecord(payload) || settings)
}

/** Step 9 — partial PUT so other settings fields are not wiped. */
export async function updateOemLegalDisclaimer(oemLegalDisclaimer) {
  const payload = await apiRequest('/api/dealership/settings', {
    method: 'PUT',
    body: { oemLegalDisclaimer: String(oemLegalDisclaimer ?? '') },
  })
  return mapSettings(unwrapRecord(payload))
}

/** Step 8 — optional dealer email domain for collision-guard CC pause. */
export async function updateEmailDomain(emailDomain) {
  const value = String(emailDomain ?? '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
  const payload = await apiRequest('/api/dealership/settings', {
    method: 'PUT',
    body: {
      emailDomain: value,
      dealerEmailDomain: value,
    },
  })
  return mapSettings(unwrapRecord(payload))
}

function textValue(value) {
  if (value == null) return ''
  return String(value).trim()
}

function smsRecord(payload) {
  if (payload?.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
    return payload.data
  }
  return payload && typeof payload === 'object' ? payload : {}
}

function mapSmsAccount(raw) {
  const source = smsRecord(raw)
  const hasAuthToken = Boolean(source.hasAuthToken || source.has_auth_token || source.connected)
  const a2p =
    textValue(
      source.a2pStatus || source.a2p_status || source.smsA2pStatus || source.sms_a2p_status,
    ).toLowerCase() || 'none'

  return {
    providerType: textValue(source.providerType || source.provider_type) || 'Twilio',
    accountSid: textValue(source.accountSid || source.account_sid || source.twilio_account_sid),
    phoneNumber: textValue(source.phoneNumber || source.phone_number || source.twilio_phone_number),
    managerMobile: textValue(
      source.managerMobile || source.manager_mobile || source.sales_alert_phones,
    ),
    seniorCloserMobile: textValue(
      source.seniorCloserMobile || source.senior_closer_mobile,
    ),
    managerEmail: textValue(source.managerEmail || source.manager_email),
    crmAdfEmail: textValue(source.crmAdfEmail || source.crm_adf_email),
    intakeEmail: textValue(
      source.intakeEmail || source.intake_email || source.inboundEmail || source.inbound_email,
    ),
    dailyCrmFeedEmail: textValue(
      source.dailyCrmFeedEmail ||
        source.daily_crm_feed_email ||
        source.crmFeedEmail ||
        source.crm_feed_email,
    ),
    serviceInboundEmail: textValue(
      source.serviceInboundEmail || source.service_inbound_email,
    ),
    timezone: textValue(source.timezone || source.dealership_timezone) || 'America/New_York',
    profileAppId: textValue(
      source.profileAppId ||
        source.profile_app_id ||
        source.carrierProfileId ||
        source.carrier_profile_id ||
        source.appId ||
        source.app_id ||
        source.profileId ||
        source.profile_id,
    ),
    carrierProfileId: textValue(
      source.profileAppId ||
        source.profile_app_id ||
        source.carrierProfileId ||
        source.carrier_profile_id ||
        source.appId ||
        source.app_id ||
        source.profileId ||
        source.profile_id,
    ),
    legalName: textValue(
      source.legalName || source.legal_name || source.dealership?.legalName || source.dealership?.legal_name,
    ),
    smsA2pStatus: a2p,
    a2pStatus: a2p,
    firstMessagePreview: textValue(source.firstMessagePreview || source.first_message_preview),
    status: textValue(source.status),
    hasAuthToken,
    connected: Boolean(source.connected || hasAuthToken),
  }
}

function isMissingSmsAccount(err) {
  if (!(err instanceof ApiError)) return false
  if (err.status === 404) return true
  return String(err.message || '').toLowerCase().includes('not connected')
}

export async function getDealershipSmsAccount() {
  try {
    const payload = await apiRequest('/api/dealership/sms-account')
    return mapSmsAccount(payload)
  } catch (err) {
    if (isMissingSmsAccount(err)) return null
    throw err
  }
}

/** Partial PUT — only sends fields present on `form`. Carrier keys optional. */
export async function updateDealershipSmsAccount(form = {}) {
  const body = {}

  if (form.providerType != null) body.providerType = form.providerType
  // Never send blank keys — blank would wipe a saved carrier key on partial saves
  if (form.accountSid != null) {
    const accountSid = textValue(form.accountSid)
    if (accountSid) body.accountSid = accountSid
  }
  if (form.phoneNumber != null) {
    body.phoneNumber = textValue(form.phoneNumber).replace(/\s/g, '')
  }
  if (form.timezone != null) body.timezone = form.timezone
  if (form.profileAppId !== undefined || form.carrierProfileId !== undefined) {
    const profileAppId = textValue(
      form.profileAppId !== undefined ? form.profileAppId : form.carrierProfileId,
    )
    body.profileAppId = profileAppId || null
    body.carrierProfileId = profileAppId || null
  }
  if (form.managerMobile != null) {
    body.managerMobile = textValue(form.managerMobile).replace(/\s/g, '')
  }
  if (form.seniorCloserMobile !== undefined) {
    body.seniorCloserMobile = textValue(form.seniorCloserMobile).replace(/\s/g, '')
  }
  if (form.managerEmail != null) {
    body.managerEmail = textValue(form.managerEmail).toLowerCase()
  }
  if (form.crmAdfEmail !== undefined) {
    body.crmAdfEmail = textValue(form.crmAdfEmail).toLowerCase()
  }
  if (form.legalName != null) body.legalName = textValue(form.legalName)

  const authToken = textValue(form.authToken)
  if (authToken) body.authToken = authToken

  const payload = await apiRequest('/api/dealership/sms-account', {
    method: 'PUT',
    body,
  })
  return mapSmsAccount(payload)
}

export async function updateDealershipLegalName(legalName) {
  return updateDealershipSmsAccount({ legalName })
}

export async function connectDealershipSmsAccount() {
  const payload = await apiRequest('/api/dealership/sms-account/connect', { method: 'POST' })
  return textValue(payload?.message) || 'Text account connected.'
}

export async function disconnectDealershipSmsAccount() {
  const payload = await apiRequest('/api/dealership/sms-account/disconnect', { method: 'POST' })
  return textValue(payload?.message) || 'Text account disconnected.'
}

export async function deleteDealershipSmsAccount() {
  const payload = await apiRequest('/api/dealership/sms-account', { method: 'DELETE' })
  return textValue(payload?.message) || 'Text account deleted.'
}

function mapEmailAi(raw) {
  const source = smsRecord(raw)
  const planType = textValue(source.planType || source.plan_type).toLowerCase()
  return {
    planType,
    emailAiEnabled: boolValue(source.emailAiEnabled ?? source.email_ai_enabled, false),
    inboundEmail: textValue(
      source.inboundEmail || source.inbound_email || source.intakeEmail || source.intake_email,
    ),
    intakeEmail: textValue(
      source.intakeEmail || source.intake_email || source.inboundEmail || source.inbound_email,
    ),
    dailyCrmFeedEmail: textValue(source.dailyCrmFeedEmail || source.daily_crm_feed_email),
    serviceInboundEmail: textValue(source.serviceInboundEmail || source.service_inbound_email),
    crmAdfEmail: textValue(source.crmAdfEmail || source.crm_adf_email),
    dealershipName: textValue(source.dealershipName || source.dealership_name || source.name),
    managerMobile: textValue(source.managerMobile || source.manager_mobile),
    managerEmail: textValue(source.managerEmail || source.manager_email),
    signupAt: source.signupAt || source.signup_at || null,
    lastSyncedAt: source.lastSyncedAt || source.last_synced_at || null,
    smsEnabled: boolValue(source.smsEnabled ?? source.sms_enabled, planType === 'full'),
    welcomeEmailSent: boolValue(source.welcomeEmailSent ?? source.welcome_email_sent, false),
    message: textValue(source.message),
  }
}

export async function getEmailAi() {
  try {
    const payload = await apiRequest('/api/dealership/email-ai')
    return mapEmailAi(payload)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

export async function updateEmailAiEnabled(emailAiEnabled) {
  const payload = await apiRequest('/api/dealership/email-ai', {
    method: 'PUT',
    body: { emailAiEnabled: Boolean(emailAiEnabled) },
  })
  return mapEmailAi(payload)
}

/** Small-dealer quick-start: name + cell + email → creates intake email. */
export async function onboardEmailOnly(form) {
  const body = {
    name: textValue(form.dealershipName || form.name),
    managerMobile: textValue(form.managerMobile).replace(/\s/g, ''),
    managerEmail: textValue(form.managerEmail).toLowerCase(),
  }
  if (form.crmAdfEmail !== undefined) {
    body.crmAdfEmail = textValue(form.crmAdfEmail).toLowerCase()
  }

  const payload = await apiRequest('/api/dealership/onboard-email-only', {
    method: 'POST',
    body,
  })
  return mapEmailAi(payload)
}

const dealershipSettingsService = {
  getDealershipSettings,
  updateDealershipSettings,
  updateOemLegalDisclaimer,
  updateEmailDomain,
  getDealershipSmsAccount,
  updateDealershipSmsAccount,
  updateDealershipLegalName,
  connectDealershipSmsAccount,
  disconnectDealershipSmsAccount,
  deleteDealershipSmsAccount,
  getEmailAi,
  updateEmailAiEnabled,
  onboardEmailOnly,
}

export default dealershipSettingsService
