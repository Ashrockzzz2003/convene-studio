import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { useNavigate } from '@tanstack/react-router'
import { useSession } from '#/lib/session'
import { RecoverEmailStep } from '#/features/auth/RecoverEmailStep'
import { RecoverPasswordStep } from '#/features/auth/RecoverPasswordStep'

type Step = 'email' | 'reset' | 'done'

export function ForgotPasswordFlow() {
  const [step, setStep] = useState<Step>('email')
  const { pendingRecovery } = useSession()
  const navigate = useNavigate()

  if (step === 'done') {
    return (
      <div className="convene-stack" style={{ textAlign: 'center', paddingTop: 24 }}>
        <p style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Password reset</p>
        <p className="convene-muted" style={{ margin: 0 }}>
          You can now sign in with your new password.
        </p>
        <Button label="Back to Sign In" variant="primary" onClick={() => void navigate({ to: '/sign-in' })} />
      </div>
    )
  }

  if (step === 'reset' && pendingRecovery) {
    return <RecoverPasswordStep challenge={pendingRecovery} onReset={() => setStep('done')} />
  }

  return <RecoverEmailStep onSent={() => setStep('reset')} />
}
