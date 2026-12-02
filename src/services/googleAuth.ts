/** Native in-app Google Sign-In (Android & iOS) via @react-native-google-signin/google-signin. */
import { GOOGLE_WEB_CLIENT_ID, type GoogleTokenResult } from './googleAuth.shared';

let configured = false;

type NativeGoogleModule = typeof import('@react-native-google-signin/google-signin');

function currentPackageId(): string | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const app = require('expo-application') as typeof import('expo-application');
    return app?.applicationId || null;
  } catch {
    return null;
  }
}

function loadNativeModule(): NativeGoogleModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-google-signin/google-signin') as NativeGoogleModule;
  } catch {
    return null;
  }
}

export async function requestGoogleIdToken(): Promise<GoogleTokenResult> {
  if (!GOOGLE_WEB_CLIENT_ID) {
    return { ok: false, error: 'معرّف عميل Google غير مضبوط بعد.' };
  }

  const mod = loadNativeModule();
  if (!mod?.GoogleSignin) {
    return {
      ok: false,
      error: 'تسجيل الدخول عبر Google يتطلب نسخة التطبيق المجمّعة (Development / Production Build).',
    };
  }

  const { GoogleSignin, isCancelledResponse, isErrorWithCode, isSuccessResponse, statusCodes } = mod;

  try {
    if (!configured) {
      GoogleSignin.configure({
        webClientId: GOOGLE_WEB_CLIENT_ID,
      });
      configured = true;
    }

    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Clear any cached Google account selection so the user can pick any Gmail account freely.
    try {
      if (GoogleSignin.hasPreviousSignIn?.()) {
        await GoogleSignin.signOut();
      }
    } catch {}
    const response = await GoogleSignin.signIn();

    if (isCancelledResponse(response)) {
      return { ok: false, cancelled: true, error: 'تم إلغاء تسجيل الدخول عبر Google.' };
    }

    if (isSuccessResponse(response) && response.data.idToken) {
      return { ok: true, idToken: response.data.idToken };
    }

    return { ok: false, error: 'لم يتم استلام رمز التحقق من Google. تأكّد من ضبط Web Client ID.' };
  } catch (err) {
    if (isErrorWithCode(err)) {
      if (err.code === statusCodes.SIGN_IN_CANCELLED) {
        return { ok: false, cancelled: true, error: 'تم إلغاء تسجيل الدخول عبر Google.' };
      }
      if (err.code === statusCodes.IN_PROGRESS) {
        return { ok: false, error: 'عملية تسجيل الدخول قيد التنفيذ بالفعل.' };
      }
      if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        return { ok: false, error: 'خدمات Google Play غير متوفرة أو تحتاج إلى تحديث على هذا الجهاز.' };
      }
      if (String(err.code) === '10' || /developer_error/i.test(err.message)) {
        const pkgId = currentPackageId();
        return {
          ok: false,
          needsOAuthFallback: true,
          error: pkgId
            ? `يلزم ربط بصمة SHA-1 في Google Cloud وSupabase لهذا المعرّف: ${pkgId}`
            : 'يلزم ربط بصمة SHA-1 ومعرّف Android في Google Cloud وSupabase لهذا الإصدار من التطبيق.',
        };
      }
    }

    const msg = err instanceof Error ? err.message : '';
    if (/TurboModuleRegistry|RNGoogleSignin|native module/i.test(msg)) {
      return {
        ok: false,
        error: 'تسجيل الدخول عبر Google يتطلب نسخة التطبيق المجمّعة (Development / Production Build).',
      };
    }

    return { ok: false, error: 'تعذّر تسجيل الدخول عبر Google. حاول مرة أخرى.' };
  }
}

export async function signOutGoogle(): Promise<void> {
  const mod = loadNativeModule();
  if (!mod?.GoogleSignin) return;
  try {
    if (!configured && GOOGLE_WEB_CLIENT_ID) {
      mod.GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
      configured = true;
    }
    await mod.GoogleSignin.signOut();
  } catch {}
}

export async function renderGoogleWebButton(
  _el: unknown,
  _onToken: (idToken: string) => void,
  _onError: (message: string) => void,
): Promise<boolean> {
  return false;
}
