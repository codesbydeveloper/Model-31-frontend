import { useCallback, useEffect, useState } from 'react'
import { Bot } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Breadcrumbs from '../../components/layout/Breadcrumbs'
import Card from '../../components/common/Card'
import Badge from '../../components/common/Badge'
import Toggle from '../../components/common/Toggle'
import ConfirmModal from '../../components/common/ConfirmModal'
import LoadingSpinner from '../../components/common/LoadingSpinner'
import { useToast } from '../../hooks/useToast'
import { useAuth } from '../../hooks/useAuth'
import securityService, { canManageSecurity } from '../../services/api/securityService'

export default function AiControlPage() {
  const { showToast } = useToast()
  const { user } = useAuth()
  const canControl = canManageSecurity(user?.role)
  const [active, setActive] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [enablePending, setEnablePending] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const control = await securityService.getAiControl()
      setActive(Boolean(control.active))
    } catch (err) {
      setActive(false)
      showToast(err.message || 'Unable to load AI control. Automation stays paused.', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const savePaused = async (paused) => {
    setSaving(true)
    try {
      const control = await securityService.setAiControl(paused)
      setActive(Boolean(control.active))
      showToast(control.paused ? 'AI automation paused.' : 'AI automation activated.')
    } catch (err) {
      showToast(err.message || 'Unable to change AI automation.', 'error')
    } finally {
      setSaving(false)
      setEnablePending(false)
    }
  }

  const changeAutomation = (next) => {
    if (!canControl || saving) return
    if (next) {
      setEnablePending(true)
      return
    }
    void savePaused(true)
  }

  return (
    <div className="mx-auto w-full max-w-4xl">
      <Breadcrumbs />
      <PageHeader
        title="AI Control"
        description="Control whether Model 31 AI automation is allowed to run."
      />

      <Card className="border-[var(--brand-primary)]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--bg-muted)] text-[var(--brand-primary)]">
              <Bot size={20} />
            </div>
            <div>
              <h2 className="text-lg font-semibold">AI automation</h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {active
                  ? 'AI automation is active and may perform enabled automated workflows.'
                  : 'AI automation is paused. No AI-initiated automation will run.'}
              </p>
            </div>
          </div>
          <Badge variant={active ? 'ready' : 'pending'}>{active ? 'AI active' : 'AI paused'}</Badge>
        </div>

        <div className="mt-6 border-t border-[var(--border-default)] pt-5">
          {loading ? (
            <LoadingSpinner size={20} />
          ) : (
            <Toggle
              id="ai-automation-toggle"
              label="AI automation"
              description={active ? 'Active' : 'Paused'}
              checked={active}
              disabled={!canControl || saving}
              onChange={changeAutomation}
            />
          )}
        </div>

        <p className="mt-5 text-xs text-[var(--text-muted)]">
          {canControl
            ? 'Only a dealership admin can turn automation on. It stays paused until that switch is saved.'
            : 'Read-only. A dealership admin has to turn automation on.'}
        </p>
      </Card>

      <ConfirmModal
        open={enablePending}
        onClose={() => setEnablePending(false)}
        onConfirm={() => void savePaused(false)}
        loading={saving}
        title="Activate AI automation?"
        message="This allows enabled Model 31 AI automation workflows to run."
        confirmLabel="Activate AI"
      />
    </div>
  )
}
