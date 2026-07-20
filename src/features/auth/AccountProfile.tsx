import { useNavigate } from '@tanstack/react-router'
import { Button } from '@astryxdesign/core/Button'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { useCurrentUser, sessionActions } from '#/lib/session'

export function AccountProfile() {
  const user = useCurrentUser()
  const navigate = useNavigate()

  return (
    <div className="convene-page-pad convene-stack">
      <div className="convene-card convene-card--elevated">
        <p style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 600 }}>
          {user?.displayName ?? user?.email ?? 'Guest'}
        </p>
        <p className="convene-muted" style={{ margin: 0 }}>
          {user?.email}
        </p>
      </div>
      <InsetGroup>
        <InsetRow title="Staff directory" subtitle="Manage staff records" to="/hub/staff" />
      </InsetGroup>
      <Button
        label="Sign out"
        variant="destructive"
        onClick={() => {
          sessionActions.clearUser()
          void navigate({ to: '/welcome' })
        }}
      />
    </div>
  )
}
