/** Shared public Google OAuth config and token result contract (never put client secrets here). */

export const DEFAULT_GOOGLE_WEB_CLIENT_ID =
  '883818572525-9m5skev2fh537356q2cbqtsvd1taqpk6.apps.googleusercontent.com';

export const GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || DEFAULT_GOOGLE_WEB_CLIENT_ID;

export type GoogleTokenResult =
  | { ok: true; idToken: string }
  | { ok: false; error: string; cancelled?: boolean; needsOAuthFallback?: boolean };

export interface OAuthCallbackParams {
  code?: string;
  accessToken?: string;
  refreshToken?: string;
  errorDescription?: string;
}

/** Extract PKCE code or implicit tokens from a Supabase OAuth redirect URL. */
export function extractOAuthCallbackParams(callbackUrl: string): OAuthCallbackParams {
  try {
    const u = new URL(callbackUrl);
    const hashParams = new URLSearchParams(u.hash.startsWith('#') ? u.hash.slice(1) : u.hash);
    const code = u.searchParams.get('code') ?? hashParams.get('code') ?? undefined;
    const accessToken = hashParams.get('access_token') ?? u.searchParams.get('access_token') ?? undefined;
    const refreshToken = hashParams.get('refresh_token') ?? u.searchParams.get('refresh_token') ?? undefined;
    const errorDescription =
      u.searchParams.get('error_description') ??
      hashParams.get('error_description') ??
      u.searchParams.get('error') ??
      hashParams.get('error') ??
      undefined;
    return { code, accessToken, refreshToken, errorDescription };
  } catch {
    return {};
  }
}
