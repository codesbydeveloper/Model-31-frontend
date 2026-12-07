import { useCallback, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { AuthContext } from './auth-context'
import { login as loginWithApi } from '../services/api/authService'
import {
  DEALERSHIP_INBOX_PATH,
  DEALERSHIP_SETTINGS_PATH,
  getDashboardPathForRole,
  isDealershipSetupComplete,
  ROLES,
} from '../data/roles'
import { DEMO_ROLE_USERS } from '../data/demoServiceRoles'
import dealershipSettingsService from '../services/api/dealershipSettingsService'

const AUTH_STORAGE_KEY = 'model31_auth'
const ROOFTOP_BACKUP_KEY = 'model31_rooftop_backup'
const LEGACY_USER_KEY = 'autoflow_user'
const LEGACY_TOKEN_KEY = 'autoflow_token'

const DEMO_ROLES = [
  ROLES.SERVICE_ADVISOR,
  ROLES.SERVICE_MANAGER,
  ROLES.SERVICE_MERCHANDISING,
]

function isDemoSession(parsed) {
  return parsed?.source === 'demo' && DEMO_ROLES.includes(parsed?.user?.role)
}

function clearLegacyDummySession() {
  try {
    localStorage.removeItem(LEGACY_USER_KEY)
    localStorage.removeItem(LEGACY_TOKEN_KEY)
  } catch {
    // Ignore storage failures in private mode
  }
}

function readStoredAuth() {
  clearLegacyDummySession()

  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return { user: null, token: null }

    const parsed = JSON.parse(raw)
    if (!parsed?.user?.role) {
      localStorage.removeItem(AUTH_STORAGE_KEY)
      return { user: null, token: null }
    }

    if (parsed.source !== 'api' && !isDemoSession(parsed)) {
      localStorage.removeItem(AUTH_STORAGE_KEY)
      return { user: null, token: null }
    }

    return {
      user: parsed.user,
      token: parsed.token || null,
    }
  } catch {
    localStorage.removeItem(AUTH_STORAGE_KEY)
    return { user: null, token: null }
  }
}

function persistAuth(user, token, source = 'api') {
  localStorage.setItem(
    AUTH_STORAGE_KEY,
    JSON.stringify({
      source,
      user,
      token: token || null,
    }),
  )
}

function readRooftopBackup() {
  try {
    const raw = localStorage.getItem(ROOFTOP_BACKUP_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed?.user?.role || !parsed?.token) return null
    return parsed
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const initial = readStoredAuth()
  const [user, setUser] = useState(initial.user)
  const [token, setToken] = useState(initial.token)

  const login = useCallback(async (email, password) => {
    const result = await loginWithApi(email, password)

    if (!result.success) {
      return result
    }

    try {
      localStorage.removeItem(ROOFTOP_BACKUP_KEY)
    } catch {
      // ignore
    }

    persistAuth(result.user, result.token, 'api')
    setUser(result.user)
    setToken(result.token || null)

    let redirectTo = getDashboardPathForRole(result.user.role)

    // Step 6: Dealership Admin — setup done → Inbox; not set up → Settings
    if (result.user.role === ROLES.DEALERSHIP_ADMIN) {
      try {
        const sms = await dealershipSettingsService.getDealershipSmsAccount()
        redirectTo = isDealershipSetupComplete(sms)
          ? DEALERSHIP_INBOX_PATH
          : DEALERSHIP_SETTINGS_PATH
      } catch {
        redirectTo = DEALERSHIP_SETTINGS_PATH
      }
    }

    return {
      success: true,
      user: result.user,
      token: result.token || null,
      redirectTo,
    }
  }, [])

  const loginDemoRole = useCallback((role) => {
    const user = DEMO_ROLE_USERS[role]
    if (!user) {
      return { success: false, error: 'That demo role is not available.' }
    }

    persistAuth(user, 'demo-token', 'demo')
    setUser(user)
    setToken('demo-token')

    return {
      success: true,
      user,
      token: 'demo-token',
      redirectTo: getDashboardPathForRole(user.role),
    }
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem(AUTH_STORAGE_KEY)
    localStorage.removeItem(ROOFTOP_BACKUP_KEY)
    clearLegacyDummySession()
    setUser(null)
    setToken(null)
  }, [])

  /** Super Admin → short-lived dealer token to open Screens 1–3. */
  const enterRooftopView = useCallback(
    ({ token: viewToken, dealershipId, dealershipName }) => {
      if (!viewToken) return
      try {
        localStorage.setItem(
          ROOFTOP_BACKUP_KEY,
          JSON.stringify({
            user,
            token,
          }),
        )
      } catch {
        // ignore
      }

      const viewUser = {
        id: user?.id || 'super-admin-view',
        name: user?.name || 'Super Admin',
        email: user?.email || '',
        role: ROLES.DEALERSHIP_ADMIN,
        dealership: dealershipName || 'Dealership',
        dealershipId: dealershipId || null,
        rooftopView: true,
        rooftopViewFrom: ROLES.SUPER_ADMIN,
      }

      persistAuth(viewUser, viewToken, 'api')
      // Flush before navigate so RoleRoute sees Dealership Admin (not Super Admin)
      flushSync(() => {
        setUser(viewUser)
        setToken(viewToken)
      })
    },
    [user, token],
  )

  /** Restore Super Admin session after View Rooftop. */
  const exitRooftopView = useCallback(() => {
    const backup = readRooftopBackup()
    try {
      localStorage.removeItem(ROOFTOP_BACKUP_KEY)
    } catch {
      // ignore
    }

    if (!backup) {
      return { success: false, redirectTo: '/login' }
    }

    persistAuth(backup.user, backup.token, 'api')
    flushSync(() => {
      setUser(backup.user)
      setToken(backup.token)
    })
    return { success: true, redirectTo: '/super-admin/billing' }
  }, [])

  const value = useMemo(
    () => ({
      user,
      currentUser: user,
      token,
      isAuthenticated: Boolean(user),
      isRooftopView: Boolean(user?.rooftopView),
      login,
      loginDemoRole,
      logout,
      enterRooftopView,
      exitRooftopView,
    }),
    [user, token, login, loginDemoRole, logout, enterRooftopView, exitRooftopView],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
