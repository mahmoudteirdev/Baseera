/** Shared public Google OAuth config and token result contract (never put client secrets here). */

export const DEFAULT_GOOGLE_WEB_CLIENT_ID =
  '883818572525-9m5skev2fh537356q2cbqtsvd1taqpk6.apps.googleusercontent.com';

export const GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || DEFAULT_GOOGLE_WEB_CLIENT_ID;

export type GoogleTokenResult =
  | { ok: true; idToken: string }
  | { ok: false; error: string; cancelled?: boolean };
