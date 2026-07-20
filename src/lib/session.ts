import { Store } from '@tanstack/store'
import { useStore } from '@tanstack/react-store'
import type { AuthChallenge, User } from '#/lib/services/types'

const SESSION_KEY = 'convene.session'

export type SessionState = {
  user: User | null
  pendingOTP: AuthChallenge | null
  pendingRecovery: AuthChallenge | null
}

function loadInitial(): SessionState {
  if (typeof window === 'undefined') {
    return { user: null, pendingOTP: null, pendingRecovery: null }
  }
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return { user: null, pendingOTP: null, pendingRecovery: null }
    const parsed = JSON.parse(raw) as { user: User | null }
    return { user: parsed.user ?? null, pendingOTP: null, pendingRecovery: null }
  } catch {
    return { user: null, pendingOTP: null, pendingRecovery: null }
  }
}

function persist(user: User | null) {
  if (typeof window === 'undefined') return
  if (user) localStorage.setItem(SESSION_KEY, JSON.stringify({ user }))
  else localStorage.removeItem(SESSION_KEY)
}

export const sessionStore = new Store<SessionState>(loadInitial())

export const sessionActions = {
  setUser(user: User) {
    persist(user)
    sessionStore.setState((s) => ({ ...s, user, pendingOTP: null }))
  },
  clearUser() {
    persist(null)
    sessionStore.setState((s) => ({
      ...s,
      user: null,
      pendingOTP: null,
      pendingRecovery: null,
    }))
  },
  setPendingOTP(challenge: AuthChallenge | null) {
    sessionStore.setState((s) => ({ ...s, pendingOTP: challenge }))
  },
  setPendingRecovery(challenge: AuthChallenge | null) {
    sessionStore.setState((s) => ({ ...s, pendingRecovery: challenge }))
  },
}

export function useSession() {
  return useStore(sessionStore)
}

export function useCurrentUser() {
  return useStore(sessionStore, (s) => s.user)
}

export function requireUser(): User {
  const user = sessionStore.state.user
  if (!user) throw new Error('Not authenticated')
  return user
}
