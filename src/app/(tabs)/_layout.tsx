/**
 * Tab navigator — five tabs: الرئيسية، الأكاديمية، القرآن، المكتبة، المزيد.
 * Phones: 84px bottom bar. Tablets/desktop (≥768px): the 150px vertical side rail on the
 * start (right) side, next to a centred content column.
 */
import { Redirect, useRouter } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { forwardRef, type ComponentRef, type ReactNode } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MiniAudioBar } from '@/components/audio/MiniAudioBar';
import { DayNightGlyph } from '@/components/core/DayNightGlyph';
import { Icon } from '@/components/core/Icon';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { Logo } from '@/components/layout/Ornament';
import { ICON } from '@/data/structural';
import { useApp, useHydrated } from '@/state/app-store';
import { SIDE_RAIL_WIDTH, TAB_BAR_HEIGHT, WEB_NAV_HEIGHT, useLayout, edge } from '@/theme/layout';
import { useTheme } from '@/theme/theme';

const TABS = [
  { name: 'home', href: '/', label: 'الرئيسية', icon: ICON.tabHome },
  { name: 'academy', href: '/academy', label: 'الأكاديمية', icon: ICON.tabAcademy },
  { name: 'quran', href: '/quran', label: 'القرآن', icon: ICON.tabQuran },
  { name: 'library', href: '/library', label: 'المكتبة', icon: ICON.tabLibrary },
  { name: 'account', href: '/account', label: 'المزيد', icon: ICON.tabMore },
] as const;

type TabButtonProps = TabTriggerSlotProps & { label: string; icon: string; horizontal?: boolean };

const TabButton = forwardRef<ComponentRef<typeof View>, TabButtonProps>(function TabButton({ label, icon, horizontal, isFocused, ...props }, ref) {
  const { t, r } = useTheme();
  const color = isFocused ? t.primary : t.muted;
  if (horizontal) {
    return (
      <Pressable
        ref={ref}
        {...props}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: !!isFocused }}
        style={(state) => {
          const hovered = (state as unknown as { hovered?: boolean }).hovered;
          return [
            {
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: 14,
              paddingVertical: 9,
              borderRadius: r(12),
              backgroundColor: isFocused ? t.soft : hovered ? (t.soft + '88') : 'transparent',
              borderWidth: 1,
              borderColor: isFocused ? t.line : 'transparent',
              opacity: state.pressed ? 0.72 : 1,
            },
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
          ];
        }}>
        <Icon d={icon} size={18} color={color} sw={isFocused ? 2.2 : 1.8} />
        <Txt size={15} weight={isFocused ? 700 : 600} color={isFocused ? t.primary : t.ink} fixed>
          {label}
        </Txt>
      </Pressable>
    );
  }
  return (
    <Pressable
      ref={ref}
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={({ pressed }) => [
        { width: 72, alignItems: 'center', gap: 5, minHeight: 48, opacity: pressed ? 0.7 : 1 },
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
      ]}>
      <View style={{ width: 44, height: 28, borderRadius: r(14), backgroundColor: isFocused ? t.soft : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        <Icon d={icon} size={22} color={color} sw={isFocused ? 2.2 : 1.8} />
      </View>
      <Txt size={13} weight={600} color={color} fixed>
        {label}
      </Txt>
    </Pressable>
  );
});

function Bar({ children, wide, isWebWide, colW }: { children?: ReactNode; wide: boolean; isWebWide: boolean; colW: number }) {
  const { t, pc, gc, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const set = useApp((s) => s.set);

  if (isWebWide) {
    // The full nav needs about 960px; tablets get icon-only prayer button and no tagline.
    const compact = colW < 1000;
    return (
      <View
        style={{
          width: '100%',
          height: WEB_NAV_HEIGHT,
          backgroundColor: t.card,
          borderBottomWidth: 1,
          borderColor: t.line,
          alignItems: 'center',
          zIndex: 15,
          boxShadow: dark ? '0px 2px 12px rgba(0,0,0,0.35)' : '0px 2px 12px rgba(24,45,41,0.06)',
        }}>
        <View
          style={{
            width: '100%',
            maxWidth: colW,
            height: '100%',
            paddingHorizontal: compact ? 16 : 32,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: compact ? 12 : 20,
          }}>
          <Press onPress={() => router.navigate('/')} label="بصيرة · الصفحة الرئيسية" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Logo size={38} pc={pc} gc={gc} />
            <View>
              <Txt font="display" size={22} weight={700} color={t.ink} lh={1.15} fixed>
                بصيرة
              </Txt>
              {!compact && (
                <Txt size={11} color={t.muted} fixed>
                  من الكتاب والسنة بفهم السلف
                </Txt>
              )}
            </View>
          </Press>
          <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {children}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Press
              onPress={() => router.navigate('/prayer')}
              label="مواقيت الصلاة والأذكار"
              style={{ height: 38, paddingHorizontal: 12, borderRadius: 10, backgroundColor: t.soft, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon d={ICON.clock} size={15} color={t.primary} sw={2} />
              {!compact && (
                <Txt size={13} weight={600} color={t.primary} fixed>
                  الصلاة والأذكار
                </Txt>
              )}
            </Press>
            <Press
              onPress={() => set({ dark: !dark })}
              label={dark ? 'الوضع النهاري' : 'الوضع الليلي'}
              style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}>
              <DayNightGlyph dark={dark} color={t.primary} background={t.soft} size={19} />
            </Press>
          </View>
        </View>
      </View>
    );
  }
  if (wide) {
    return (
      <View
        accessibilityRole="tablist"
        style={{
          width: SIDE_RAIL_WIDTH,
          height: '100%',
          backgroundColor: t.card,
          ...edge.borderEnd(1),
          borderColor: t.line,
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
          paddingTop: Math.max(24, insets.top + 12),
        }}>
        <View style={{ alignItems: 'center', gap: 4, marginBottom: 14 }}>
          <Logo size={44} pc={pc} gc={gc} />
          <Txt font="display" size={22} weight={700} color={t.ink} fixed>
            بصيرة
          </Txt>
        </View>
        {children}
      </View>
    );
  }
  return (
    <View
      accessibilityRole="tablist"
      style={{
        height: TAB_BAR_HEIGHT + insets.bottom,
        paddingBottom: insets.bottom,
        backgroundColor: t.card,
        borderTopWidth: 1,
        borderColor: t.line,
        flexDirection: 'row',
        justifyContent: 'space-around',
        alignItems: 'flex-start',
        paddingTop: 10,
      }}>
      {children}
    </View>
  );
}

export default function TabLayout() {
  const { wide, isWebWide, colW } = useLayout();
  const { t } = useTheme();
  const hydrated = useHydrated();
  const onboarded = useApp((s) => s.onboarded);

  if (!hydrated && Platform.OS !== 'web') {
    return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  }
  if (Platform.OS !== 'web' && hydrated && !onboarded) {
    return <Redirect href="/welcome" />;
  }

  const list = (
    <TabList asChild>
      <Bar wide={wide} isWebWide={isWebWide} colW={colW}>
        {TABS.map((tab) => (
          <TabTrigger key={tab.name} name={tab.name} href={tab.href} resetOnFocus asChild>
            <TabButton label={tab.label} icon={tab.icon} horizontal={isWebWide} />
          </TabTrigger>
        ))}
      </Bar>
    </TabList>
  );
  return (
    // On the web, the browser's back button returns to the previous tab instead of leaving the app.
    <Tabs options={Platform.OS === 'web' ? { backBehavior: 'fullHistory' } : undefined} style={{ flex: 1, flexDirection: wide && !isWebWide ? 'row' : 'column', backgroundColor: t.bg }}>
      {(wide || isWebWide) && list}
      <View style={{ flex: 1, width: '100%' }}>
        <TabSlot style={{ flex: 1 }} />
        <MiniAudioBar />
      </View>
      {!wide && !isWebWide && list}
    </Tabs>
  );
}
