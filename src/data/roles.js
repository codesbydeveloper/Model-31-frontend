export const ROLES = {
  SUPER_ADMIN: 'Super Admin',
  DEALERSHIP_ADMIN: 'Dealership Admin',
  BDC_MANAGER: 'BDC Manager',
  SALESPERSON: 'Salesperson',
  MARKETING_MANAGER: 'Marketing Manager',
  SERVICE_ADVISOR: 'Service Advisor',
  SERVICE_MANAGER: 'Service Manager',
  SERVICE_MERCHANDISING: 'Inventory Manager',
}

export const ROLE_DASHBOARD_PATHS = {
  [ROLES.SUPER_ADMIN]: '/super-admin/billing',
  // Step 6: setup done → Inbox; incomplete setup redirects to Settings in AuthContext.login
  [ROLES.DEALERSHIP_ADMIN]: '/dealership/conversations',
  [ROLES.BDC_MANAGER]: '/bdc/dashboard',
  [ROLES.SALESPERSON]: '/salesperson/conversations',
  [ROLES.MARKETING_MANAGER]: '/marketing/dashboard',
  [ROLES.SERVICE_ADVISOR]: '/service-advisor/dashboard',
  [ROLES.SERVICE_MANAGER]: '/service-manager/dashboard',
  [ROLES.SERVICE_MERCHANDISING]: '/merchandising/dashboard',
}

export const DEALERSHIP_SETTINGS_PATH = '/dealership/settings'
export const DEALERSHIP_INBOX_PATH = '/dealership/conversations'

export function getDashboardPathForRole(role) {
  return ROLE_DASHBOARD_PATHS[role] || '/login'
}

/** True when the store can use Inbox (phone / carrier / manager cell ready). */
export function isDealershipSetupComplete(smsAccount) {
  if (!smsAccount || typeof smsAccount !== 'object') return false
  if (smsAccount.connected) return true
  if (String(smsAccount.phoneNumber || '').trim()) return true
  if (String(smsAccount.managerMobile || '').trim()) return true
  return false
}

const ROLE_ALIASES = {
  SUPER_ADMIN: ROLES.SUPER_ADMIN,
  DEALERSHIP_ADMIN: ROLES.DEALERSHIP_ADMIN,
  DEALERSHIP_MANAGER: ROLES.DEALERSHIP_ADMIN,
  DEALER_ADMIN: ROLES.DEALERSHIP_ADMIN,
  BDC_MANAGER: ROLES.BDC_MANAGER,
  SALESPERSON: ROLES.SALESPERSON,
  SALES_PERSON: ROLES.SALESPERSON,
  MARKETING_MANAGER: ROLES.MARKETING_MANAGER,
  SERVICE_ADVISOR: ROLES.SERVICE_ADVISOR,
  SERVICE_MANAGER: ROLES.SERVICE_MANAGER,
  SERVICE_MERCHANDISING: ROLES.SERVICE_MERCHANDISING,
  INVENTORY_MANAGER: ROLES.SERVICE_MERCHANDISING,
  SERVICE_MERCHANDISING_INVENTORY_MANAGER: ROLES.SERVICE_MERCHANDISING,
  MERCHANDISING_INVENTORY_MANAGER: ROLES.SERVICE_MERCHANDISING,
}

export function normalizeRole(role) {
  if (!role) return ''
  if (ROLE_DASHBOARD_PATHS[role]) return role
  const key = String(role).trim().toUpperCase().replace(/[\s\-/]+/g, '_')
  return ROLE_ALIASES[key] || role
}
