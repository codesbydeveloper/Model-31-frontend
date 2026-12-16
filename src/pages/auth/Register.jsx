import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import Select from '../../components/common/Select'
import Card from '../../components/common/Card'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import { useAuth } from '../../hooks/useAuth'
import { getDashboardPathForRole } from '../../data/roles'
import { REGISTER_ROLES, usesDealershipDropdown } from '../../data/platformUsers'
import { APP_NAME, APP_SUBTITLE } from '../../data/navigation'
import { register } from '../../services/api/authService'
import { getRegisterDealershipOptions } from '../../services/api/dealershipService'

const EMPTY_REGISTER = {
  name: '',
  email: '',
  password: '',
  role: 'Salesperson',
  dealership: '',
  dealershipId: '',
  phone: '',
  status: 'Active',
}

export default function Register() {
  const navigate = useNavigate()
  const { isAuthenticated, user } = useAuth()
  const [form, setForm] = useState(EMPTY_REGISTER)
  const [errors, setErrors] = useState({})
  const [showPassword, setShowPassword] = useState(false)
  const [registering, setRegistering] = useState(false)
  const [dealershipChoices, setDealershipChoices] = useState([])
  const [dealershipsLoading, setDealershipsLoading] = useState(true)
  const [dealershipLoadError, setDealershipLoadError] = useState('')

  useEffect(() => {
    document.title = `Create account — ${APP_NAME}`
  }, [])

  useEffect(() => {
    let cancelled = false
    const loadDealerships = async () => {
      setDealershipsLoading(true)
      try {
        const options = await getRegisterDealershipOptions()
        if (!cancelled) {
          setDealershipChoices(
            options.filter(
              (option) =>
                option.value &&
                option.value !== 'Unassigned' &&
                option.label !== 'Unassigned',
            ),
          )
          setDealershipLoadError('')
        }
      } catch (err) {
        if (!cancelled) {
          const message = err.message || 'Unable to load dealerships.'
          setDealershipChoices([])
          setDealershipLoadError(message)
          setErrors((current) => ({
            ...current,
            dealership: message,
          }))
        }
      } finally {
        if (!cancelled) setDealershipsLoading(false)
      }
    }
    void loadDealerships()
    return () => {
      cancelled = true
    }
  }, [])

  if (isAuthenticated && user) {
    return <Navigate to={getDashboardPathForRole(user.role)} replace />
  }

  const handleRegister = async (event) => {
    event.preventDefault()
    const next = {}
    if (!form.name.trim()) next.name = 'Name is required.'
    if (!form.email.trim()) next.email = 'Email is required.'
    if (!form.password.trim()) next.password = 'Password is required.'
    if (!form.role) next.role = 'Role is required.'
    else if (form.role === 'Super Admin') next.role = 'This role is not available on Register.'
    if (usesDealershipDropdown(form.role) && !String(form.dealershipId || '').trim()) {
      next.dealership = 'Select a dealership.'
    }
    setErrors(next)
    if (Object.keys(next).length) return

    setRegistering(true)
    try {
      const result = await register(form)
      if (!result.success) {
        setErrors({ form: result.error || 'Unable to register.' })
        return
      }
      navigate('/login', {
        replace: true,
        state: {
          registeredEmail: form.email.trim(),
          message: result.message,
        },
      })
    } finally {
      setRegistering(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl">
      <Card className="overflow-hidden p-0">
        <div className="border-b border-[var(--border-default)] bg-[var(--bg-muted)] px-5 py-6 text-center sm:px-7">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] bg-[var(--brand-primary)] text-sm font-bold text-white">
            31
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
            Create your account
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)] sm:text-sm">
            Join {APP_NAME}. {APP_SUBTITLE}
          </p>
        </div>

        <form onSubmit={handleRegister} className="px-5 py-6 sm:px-7 sm:py-7">
          {errors.form ? (
            <div
              role="alert"
              className="mb-4 rounded-[var(--radius-md)] border border-[var(--status-error)]/30 bg-[var(--status-error-bg)] px-3 py-2.5 text-sm text-[var(--status-error)]"
            >
              {errors.form}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              error={errors.name}
              autoComplete="name"
              placeholder=" John Smith"
              containerClassName="sm:col-span-2"
            />
            <Input
              label="Email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              error={errors.email}
              autoComplete="email"
              placeholder="e.g. john@dealership.com"
              containerClassName="sm:col-span-2"
            />
            <div className="sm:col-span-2">
              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                error={errors.password}
                autoComplete="new-password"
                placeholder="Enter a password you will use to sign in"
              />
              <button
                type="button"
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--brand-accent)] hover:underline"
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                {showPassword ? 'Hide password' : 'Show password'}
              </button>
            </div>
            <Select
              label="Role"
              value={form.role}
              onChange={(e) => {
                const role = e.target.value
                setForm((current) => {
                  if (!usesDealershipDropdown(role)) return { ...current, role }
                  const matched = dealershipChoices.find(
                    (option) =>
                      option.value === current.dealershipId ||
                      option.label === current.dealership,
                  )
                  return {
                    ...current,
                    role,
                    dealershipId: matched?.value || '',
                    dealership: matched?.label || '',
                  }
                })
                setErrors((current) => {
                  if (usesDealershipDropdown(role)) {
                    if (dealershipChoices.length || dealershipsLoading || !dealershipLoadError) {
                      const { dealership, ...rest } = current
                      return rest
                    }
                    return { ...current, dealership: dealershipLoadError }
                  }
                  const { dealership, ...rest } = current
                  return rest
                })
              }}
              options={REGISTER_ROLES}
              error={errors.role}
            />
            {usesDealershipDropdown(form.role) ? (
              <Select
                label="Dealership"
                value={form.dealershipId}
                onChange={(e) => {
                  const dealershipId = e.target.value
                  const matched = dealershipChoices.find((option) => option.value === dealershipId)
                  setForm({
                    ...form,
                    dealershipId,
                    dealership: matched?.label || '',
                  })
                }}
                options={dealershipChoices}
                placeholder={dealershipsLoading ? 'Loading dealerships…' : 'Select dealership'}
                error={errors.dealership}
                disabled={dealershipsLoading}
              />
            ) : (
              <Input
                label="Dealership"
                value={form.dealership}
                onChange={(e) => setForm({ ...form, dealership: e.target.value, dealershipId: '' })}
                placeholder="Miami Luxury Motors"
                error={errors.dealership}
              />
            )}
            <Input
              label="Phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              autoComplete="tel"
              placeholder=" +1 (305) 555-0142"
              containerClassName="sm:col-span-2"
            />
          </div>

          <Button type="submit" className="mt-6 w-full" size="lg" disabled={registering}>
            {registering ? (
              <>
                <LoadingSpinner size={16} />
                Creating account…
              </>
            ) : (
              'Create account'
            )}
          </Button>
        </form>

        <div className="border-t border-[var(--border-default)] bg-[var(--bg-muted)] px-5 py-4 text-center sm:px-7">
          <p className="text-sm text-[var(--text-secondary)]">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-[var(--brand-accent)] underline-offset-2 transition-colors hover:text-[var(--brand-primary)] hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </Card>
    </div>
  )
}
