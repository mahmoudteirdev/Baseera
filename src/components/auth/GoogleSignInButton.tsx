import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { GoogleLogo } from '@/components/core/GoogleLogo';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { backendConfigured, signInWithGoogle } from '@/services/auth';
import { renderGoogleWebButton } from '@/services/googleAuth';
import { useTheme } from '@/theme/theme';

export interface GoogleSignInButtonProps {
  label?: string;
  variant?: 'full' | 'icon';
  busy?: boolean;
  disabled?: boolean;
  onSuccess?: (message?: string) => void;
  onError?: (error: string) => void;
  onBusyChange?: (busy: boolean) => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Branded Google Sign-In button with the 4-color Google logo.
 * On Web, mounts Google Identity Services in-page popup chooser; on Android/iOS runs native in-app sign-in.
 */
export function GoogleSignInButton({
  label = 'تسجيل الدخول عبر Google',
  variant = 'full',
  busy: externalBusy = false,
  disabled = false,
  onSuccess,
  onError,
  onBusyChange,
  style,
}: GoogleSignInButtonProps) {
  const { r } = useTheme();
  const [internalBusy, setInternalBusy] = useState(false);
  const [webReady, setWebReady] = useState(false);
  const webHostRef = useRef<unknown>(null);

  const busy = externalBusy || internalBusy;
  const isDisabled = disabled || busy || !backendConfigured;

  const completeWithToken = useCallback(
    async (preToken?: string) => {
      setInternalBusy(true);
      onBusyChange?.(true);
      try {
        const res = await signInWithGoogle(preToken);
        if (res.ok) {
          onSuccess?.(res.message);
        } else {
          onError?.(res.error);
        }
      } catch {
        onError?.('تعذّر إتمام تسجيل الدخول عبر Google.');
      } finally {
        setInternalBusy(false);
        onBusyChange?.(false);
      }
    },
    [onBusyChange, onError, onSuccess],
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || !backendConfigured) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const ok = await renderGoogleWebButton(
        webHostRef.current,
        (idToken) => {
          void completeWithToken(idToken);
        },
        (errorText) => onError?.(errorText),
      );
      if (!cancelled && ok) setWebReady(true);
    }, 60);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [completeWithToken, onError]);

  return (
    <View style={[{ width: variant === 'icon' ? undefined : '100%', alignItems: 'center' }, style]}>
      {Platform.OS === 'web' && (
        <View
          ref={webHostRef as never}
          style={{
            width: '100%',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: webReady ? 48 : 0,
            opacity: isDisabled ? 0.55 : 1,
            pointerEvents: isDisabled ? 'none' : 'auto',
          }}
        />
      )}
      {(Platform.OS !== 'web' || !webReady) && (
        <Press
          onPress={() => void completeWithToken()}
          disabled={isDisabled}
          accessibilityRole="button"
          label={label}
          style={
            variant === 'icon'
              ? {
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: '#FFFFFF',
                  borderWidth: 1,
                  borderColor: '#DADCE0',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: isDisabled ? 0.55 : 1,
                }
              : {
                  width: '100%',
                  height: 52,
                  borderRadius: r(14),
                  backgroundColor: '#FFFFFF',
                  borderWidth: 1,
                  borderColor: '#DADCE0',
                  // Keep physical left-to-right order so the Google mark always sits on the left next to "Google".
                  flexDirection: 'row',
                  direction: 'ltr',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                  paddingHorizontal: 16,
                  opacity: isDisabled ? 0.55 : 1,
                }
          }>
          <GoogleLogo size={variant === 'icon' ? 24 : 20} />
          {variant === 'full' && (
            <Txt size={16} weight={600} color="#1F1F1F" style={{ writingDirection: 'rtl' }}>
              {busy ? 'جارٍ تسجيل الدخول…' : label}
            </Txt>
          )}
        </Press>
      )}
    </View>
  );
}
