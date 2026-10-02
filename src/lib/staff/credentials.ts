/** Temporary shared password for `demo_password: true` staff creates (API constant). */
export const STAFF_DEMO_PASSWORD = "acmamrita";

export type StaffLoginCreds = {
  name: string;
  email: string;
  password: string;
};

export function demoCredsFor(person: { name: string; email: string }): StaffLoginCreds {
  return {
    name: person.name.trim() || person.email,
    email: person.email.trim(),
    password: STAFF_DEMO_PASSWORD,
  };
}

export function formatLoginCredentials(creds: StaffLoginCreds): string {
  return `Email: ${creds.email}\nPassword: ${creds.password}`;
}

export function credentialsEmailBody(creds: StaffLoginCreds): string {
  return [
    `Hi ${creds.name},`,
    "",
    "Your Convene account is ready.",
    "",
    `Email: ${creds.email}`,
    `Password: ${creds.password}`,
    "",
    "Sign in and change your password when you can.",
  ].join("\n");
}

/** Opens the default mail client (Outlook if that’s the system default). */
export function credentialsMailtoHref(creds: StaffLoginCreds): string {
  const subject = encodeURIComponent("Your Convene login");
  const body = encodeURIComponent(credentialsEmailBody(creds));
  return `mailto:${encodeURIComponent(creds.email)}?subject=${subject}&body=${body}`;
}

export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
