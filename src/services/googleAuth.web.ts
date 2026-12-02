/** Web in-app Google Identity Services integration (popup / One-Tap without page redirects). */
import { GOOGLE_WEB_CLIENT_ID, type GoogleTokenResult } from './googleAuth.shared';

interface GisPromptNotification {
  isNotDisplayed: () => boolean;
  isSkippedMoment: () => boolean;
  isDismissedMoment: () => boolean;
}

interface GisCredentialResponse {
  credential?: string;
}

interface GoogleIdentityApi {
  accounts?: {
    id?: {
      initialize: (cfg: {
        client_id: string;
        callback: (response: GisCredentialResponse) => void;
        auto_select?: boolean;
        cancel_on_tap_outside?: boolean;
        use_fedcm_for_prompt?: boolean;
      }) => void;
      prompt: (listener?: (notification: GisPromptNotification) => void) => void;
      disableAutoSelect?: () => void;
      renderButton: (
        parent: HTMLElement,
        options: {
          theme?: 'outline' | 'filled_blue' | 'filled_black';
          size?: 'large' | 'medium' | 'small';
          text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
          shape?: 'rectangular' | 'pill' | 'circle' | 'square';
          width?: number;
          locale?: string;
        },
      ) => void;
    };
  };
}

let scriptPromise: Promise<GoogleIdentityApi | null> | null = null;

function getGisApi(): GoogleIdentityApi | null {
  if (typeof window === 'undefined') return null;
  return ((window as unknown as { google?: GoogleIdentityApi }).google ?? null);
}

function loadGisScript(): Promise<GoogleIdentityApi | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  const existing = getGisApi();
  if (existing?.accounts?.id) return Promise.resolve(existing);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const scriptId = 'baseerah-gis-client';
    const domExisting = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (domExisting) {
      domExisting.addEventListener('load', () => resolve(getGisApi()), { once: true });
      domExisting.addEventListener('error', () => {
        scriptPromise = null;
        resolve(null);
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.id = scriptId;
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(getGisApi());
    script.onerror = () => {
      scriptPromise = null;
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export async function renderGoogleWebButton(
  el: unknown,
  onToken: (idToken: string) => void,
  onError: (message: string) => void,
): Promise<boolean> {
  if (!GOOGLE_WEB_CLIENT_ID || !el || typeof HTMLElement === 'undefined' || !(el instanceof HTMLElement)) {
    return false;
  }

  const gis = await loadGisScript();
  const idApi = gis?.accounts?.id;
  if (!idApi) return false;

  try {
    el.innerHTML = '';
    idApi.initialize({
      client_id: GOOGLE_WEB_CLIENT_ID,
      auto_select: false,
      cancel_on_tap_outside: true,
      use_fedcm_for_prompt: true,
      callback: (response) => {
        if (response?.credential) {
          onToken(response.credential);
        } else {
          onError('لم يتم استلام رمز التحقق من Google.');
        }
      },
    });
    const width = Math.max(220, Math.min(380, Math.round(el.clientWidth || 320)));
    idApi.renderButton(el, {
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      text: 'continue_with',
      locale: 'ar',
      width,
    });
    return true;
  } catch {
    return false;
  }
}

export async function requestGoogleIdToken(): Promise<GoogleTokenResult> {
  if (!GOOGLE_WEB_CLIENT_ID) {
    return { ok: false, error: 'معرّف عميل Google غير مضبوط بعد.' };
  }

  const gis = await loadGisScript();
  const idApi = gis?.accounts?.id;
  if (!idApi) {
    return { ok: false, error: 'تعذّر تحميل خدمة تسجيل الدخول من Google في المتصفح. تحقّق من الاتصال أو مانع الإعلانات.' };
  }

  return new Promise<GoogleTokenResult>((resolve) => {
    let settled = false;
    const finish = (res: GoogleTokenResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    const timer = setTimeout(() => {
      finish({ ok: false, error: 'استغرق اختيار حساب Google وقتًا طويلًا. استخدم زر Google الظاهر أدناه.' });
    }, 60000);

    idApi.initialize({
      client_id: GOOGLE_WEB_CLIENT_ID,
      auto_select: false,
      cancel_on_tap_outside: true,
      use_fedcm_for_prompt: true,
      callback: (response) => {
        clearTimeout(timer);
        if (response?.credential) {
          finish({ ok: true, idToken: response.credential });
        } else {
          finish({ ok: false, error: 'لم يتم استلام رمز التحقق من Google.' });
        }
      },
    });

    idApi.prompt((notification) => {
      if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
        clearTimeout(timer);
        finish({ ok: false, error: 'اختر حسابك عبر زر Google الظاهر داخل الصفحة لإتمام الدخول دون مغادرة التطبيق.' });
      } else if (notification.isDismissedMoment()) {
        clearTimeout(timer);
        finish({ ok: false, cancelled: true, error: 'تم إلغاء تسجيل الدخول عبر Google.' });
      }
    });
  });
}

export async function signOutGoogle(): Promise<void> {
  try {
    getGisApi()?.accounts?.id?.disableAutoSelect?.();
  } catch {}
}
