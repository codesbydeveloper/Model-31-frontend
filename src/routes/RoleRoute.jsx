import { Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { ROLES } from '../data/roles'

export default function RoleRoute({ allowedRoles = [], children }) {
  const { user, isAuthenticated, isRooftopView } = useAuth()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  const roleAllowed = allowedRoles.includes(user.role)
  // View Rooftop: treat as Dealership Admin for dealer screens
  const rooftopAllowed =
    isRooftopView && allowedRoles.includes(ROLES.DEALERSHIP_ADMIN)

  if (!roleAllowed && !rooftopAllowed) {
    return <Navigate to="/access-denied" replace />
  }

  return children || null
}
