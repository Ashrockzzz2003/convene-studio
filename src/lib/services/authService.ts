import { mockDelay, newId, trim } from './delay.js';
import type { AuthChallenge, AuthLoginResult, User } from './types.js';
import { AuthError } from './types.js';

const MOCK_OTP = '123456';
const CHALLENGE_TTL_MS = 600_000;

function createChallenge(email: string, purpose: AuthChallenge['purpose']): AuthChallenge {
  return {
    id: newId(),
    email,
    expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
    purpose,
  };
}

function validateChallenge(challenge: AuthChallenge, code: string): void {
  if (challenge.expiresAt.getTime() <= Date.now()) {
    throw new AuthError('expiredOTP');
  }
  if (code !== MOCK_OTP) {
    throw new AuthError('invalidOTP');
  }
}

export async function login(email: string, _password: string): Promise<AuthLoginResult> {
  await mockDelay(900);
  const normalizedEmail = trim(email).toLowerCase();

  if (normalizedEmail === 'firsttime@example.com') {
    return {
      kind: 'requiresOTP',
      challenge: createChallenge(normalizedEmail, 'firstLogin'),
    };
  }

  return {
    kind: 'authenticated',
    user: { id: newId(), email: normalizedEmail },
  };
}

export async function verifyLoginOTP(challenge: AuthChallenge, code: string): Promise<User> {
  await mockDelay(650);
  validateChallenge(challenge, code);
  return { id: newId(), email: challenge.email };
}

export async function resendOTP(challenge: AuthChallenge): Promise<AuthChallenge> {
  await mockDelay(500);
  return createChallenge(challenge.email, challenge.purpose);
}

export async function recover(email: string): Promise<AuthChallenge> {
  await mockDelay(800);
  return createChallenge(trim(email).toLowerCase(), 'passwordReset');
}

export async function resetPassword(
  challenge: AuthChallenge,
  code: string,
  newPassword: string,
): Promise<void> {
  await mockDelay(800);
  validateChallenge(challenge, code);
  if (newPassword.length < 8) {
    throw new AuthError('invalidCredentials');
  }
}

export const mockAuthService = {
  login,
  verifyLoginOTP,
  resendOTP,
  recover,
  resetPassword,
};
