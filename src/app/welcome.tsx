/** الترحيب — شاشة استقبال سادة وأنيقة: الشعار + تسجيل الدخول / إنشاء حساب / الدخول عبر Google / المتابعة بدون حساب. */
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { Button } from '@/components/core/Button';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { Logo, WelcomeOrnament } from '@/components/layout/Ornament';
import { Column } from '@/components/layout/Screen';
import { Intro } from '@/features/intro/Intro';
import { pull } from '@/services/sync';
import { useApp } from '@/state/app-store';
import { useUi } from '@/state/ui-store';
import { edge, useLayout } from '@/theme/layout';
import { useTheme } from '@/theme/theme';

export default function Welcome() {
  const { pc, gc, wOp, reduceMotion } = useTheme();
  const { isWebWide } = useLayout();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const introSeen = useApp((s) => s.introSeen);
  const set = useApp((s) => s.set);
  const flash = useUi((s) => s.flash);
  const [intro, setIntro] = useState(!introSeen && !reduceMotion && Platform.OS !== 'web');

  const closeIntro = useCallback(() => {
    setIntro(false);
    set({ introSeen: true });
  }, [set]);

  const enterApp = useCallback(() => {
    set({ onboarded: true });
    router.replace('/(tabs)/(home)');
  }, [router, set]);

  const authActions = (
    <>
      <Button size="lg" tone="ivory" onPress={() => router.push('/auth/sign-in')}>
        تسجيل الدخول
      </Button>
      <Button
        size="lg"
        tone="outlineLight"
        onPress={() => router.push({ pathname: '/auth/sign-in', params: { mode: 'up' } })}>
        إنشاء حساب جديد
      </Button>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.22)' }} />
        <Txt size={12} color="#CFE0DA">
          أو
        </Txt>
        <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.22)' }} />
      </View>

      <GoogleSignInButton
        label="تسجيل الدخول عبر Google"
        onSuccess={(message) => {
          pull().catch(() => {});
          flash(message ?? 'مرحبًا بك! تم الدخول بحساب Google');
          enterApp();
        }}
        onError={(err) => flash(err)}
      />

      <Press
        onPress={enterApp}
        label="المتابعة بدون حساب"
        style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', marginTop: isWebWide ? 4 : 2 }}>
        <Txt size={14} weight={600} color="#CFE0DA">
          المتابعة بدون حساب
        </Txt>
      </Press>
    </>
  );

  return (
    <Column bg={pc} outerBg={pc} fullWidth>
      <StatusBar style="light" />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <WelcomeOrnament opacity={wOp} gc={gc} />

        {isWebWide ? (
          <View
            style={{
              width: '100%',
              maxWidth: 1080,
              paddingHorizontal: 40,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 48,
            }}>
            {/* Right: Web Brand Identity & Features */}
            <View style={{ flex: 1, alignItems: 'flex-start', gap: 14 }}>
              <Logo size={102} pc={pc} gc={gc} />
              <Txt font="display" size={58} weight={700} color="#FFFFFF" lh={1.15} accessibilityRole="header" fixed>
                بصيرة
              </Txt>
              <Txt size={14} color={gc} ltr fixed style={{ letterSpacing: 6 }}>
                BASEERAH
              </Txt>
              <View style={{ width: 56, height: 2, backgroundColor: gc }} />
              <Txt size={20} weight={600} color="#F2F7F5" lh={1.6}>
                رحلتك في طلب العلم الشرعي — من الكتاب والسنة بفهم السلف الصالح
              </Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                {['الأكاديمية الإسلامية', 'القرآن الكريم والتفسير', 'المكتبة والصوتيات', 'مواقيت الصلاة والأذكار'].map((feat) => (
                  <View
                    key={feat}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 7,
                      borderRadius: 99,
                      backgroundColor: 'rgba(255,255,255,0.10)',
                      borderWidth: 1,
                      borderColor: 'rgba(196,166,106,0.38)',
                    }}>
                    <Txt size={13} weight={600} color="#FAF8F2">
                      {feat}
                    </Txt>
                  </View>
                ))}
              </View>
            </View>

            {/* Left: Elevated Auth & Entry Card */}
            <View
              style={{
                width: 420,
                backgroundColor: 'rgba(14, 42, 37, 0.58)',
                borderWidth: 1,
                borderColor: 'rgba(196, 166, 106, 0.35)',
                borderRadius: 26,
                padding: 28,
                gap: 12,
                boxShadow: '0px 18px 42px rgba(0, 0, 0, 0.25)',
              }}>
              <Txt font="display" size={24} weight={700} color="#FFFFFF" align="center" style={{ marginBottom: 4 }}>
                ابدأ رحلتك الآن
              </Txt>
              {authActions}
            </View>
          </View>
        ) : (
          <>
            {/* الشعار والاسم في مساحة صافية */}
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 }}>
              <Logo size={94} pc={pc} gc={gc} />
              <Txt font="display" size={50} weight={700} color="#FFFFFF" lh={1.2} style={{ marginTop: 10 }} accessibilityRole="header" fixed>
                بصيرة
              </Txt>
              <Txt size={13} color={gc} ltr fixed style={{ letterSpacing: 5 }}>
                BASEERAH
              </Txt>
              <View style={{ width: 44, height: 1.5, backgroundColor: gc, marginTop: 16, marginBottom: 14 }} />
              <Txt size={15} color="#CFE0DA" lh={1.6} align="center">
                من الكتاب والسنة بفهم السلف الصالح
              </Txt>
            </View>

            {/* أزرار الدخول والتسجيل + Google بشعاره الرسمي */}
            <View style={{ width: '100%', maxWidth: 420, paddingHorizontal: 24, paddingBottom: 20 + insets.bottom, gap: 10 }}>
              {authActions}
            </View>
          </>
        )}
      </View>
      {intro && !reduceMotion && (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 40 }}>
          <Intro onDone={closeIntro} />
          <Press
            onPress={closeIntro}
            label="تخطّي الفيديو التعريفي"
            style={{ position: 'absolute', top: insets.top + 14, ...edge.end(16), minHeight: 44, paddingHorizontal: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,.55)', backgroundColor: 'rgba(10,24,21,.55)', borderRadius: 99, justifyContent: 'center' }}>
            <Txt size={15} weight={600} color="#FFFFFF">
              تخطّي
            </Txt>
          </Press>
        </View>
      )}
    </Column>
  );
}
