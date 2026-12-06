import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/core/Icon';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { ICON } from '@/data/structural';
import { isOfflineCapableRoute, useOnline } from '@/services/network';
import { useLayout } from '@/theme/layout';
import { useTheme } from '@/theme/theme';

/** Top padding: the prototype reserves 52px for the status bar inside a 390×844 frame. */
export function useTopPad(extra = 8) {
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  const online = useOnline();
  const pathname = usePathname();
  // OfflineBanner renders above the stack and absorbs the status-bar inset on network-dependent routes.
  if (!online && !isOfflineCapableRoute(pathname)) return Math.max(extra + 4, 12);
  return Math.max(insets.top + extra, wide ? 36 : 24);
}

/**
 * Centred content column. On tablets/desktop the prototype keeps a 620/700px column with
 * inline borders next to the side rail; on phones it is full width.
 */
export function Column({ children, bg, outerBg, fullWidth, style }: { children: ReactNode; bg?: string; outerBg?: string; fullWidth?: boolean; style?: StyleProp<ViewStyle> }) {
  const { t } = useTheme();
  const { wide, colW } = useLayout();
  const constrained = wide && !fullWidth;
  return (
    <View style={{ flex: 1, backgroundColor: outerBg ?? t.bg, alignItems: 'center' }}>
      <View
        style={[
          {
            flex: 1,
            width: '100%',
            maxWidth: constrained ? colW : undefined,
            backgroundColor: bg ?? t.bg,
            borderStartWidth: constrained ? 1 : 0,
            borderEndWidth: constrained ? 1 : 0,
            borderColor: t.line,
            overflow: 'hidden',
          },
          style,
        ]}>
        {children}
      </View>
    </View>
  );
}

export interface ScreenProps {
  children: ReactNode;
  /** Fixed area above the scroll view (e.g. green subject header). */
  header?: ReactNode;
  /** Fixed area below the scroll view (sticky CTAs, players, inputs). */
  footer?: ReactNode;
  gap?: number;
  padH?: number;
  padBottom?: number;
  /** Skip the status-bar top padding (when `header` already handles it). */
  noTopPad?: boolean;
  bg?: string;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  /** Overlays rendered above the column (local bottom sheets). */
  overlay?: ReactNode;
  keyboard?: boolean;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onContentSizeChange?: (w: number, h: number) => void;
  scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>>;
}

function assignScrollRef(
  external: React.Ref<React.ComponentRef<typeof ScrollView>> | undefined,
  node: React.ComponentRef<typeof ScrollView> | null,
) {
  if (!external) return;
  if (typeof external === 'function') {
    external(node);
  } else {
    (external as { current: React.ComponentRef<typeof ScrollView> | null }).current = node;
  }
}

export function Screen({ children, header, footer, gap = 16, padH = 20, padBottom = 20, noTopPad, bg, scroll = true, contentStyle, overlay, keyboard, onScroll, onContentSizeChange, scrollRef }: ScreenProps) {
  const top = useTopPad();
  const { scale, lhBody, lhBook } = useTheme();
  const internalScrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const scrollYRef = useRef(0);
  const contentHRef = useRef(0);
  const viewportHRef = useRef(0);
  const pendingScaleRatioRef = useRef<number | null>(null);
  const prevTypographyRef = useRef({ scale, lhBody, lhBook });

  useEffect(() => {
    const prev = prevTypographyRef.current;
    if (prev.scale === scale && prev.lhBody === lhBody && prev.lhBook === lhBook) return;
    prevTypographyRef.current = { scale, lhBody, lhBook };
    if (scroll && !onContentSizeChange && scrollYRef.current > 24 && contentHRef.current > viewportHRef.current) {
      const maxScroll = Math.max(1, contentHRef.current - viewportHRef.current);
      pendingScaleRatioRef.current = Math.min(1, Math.max(0, scrollYRef.current / maxScroll));
    }
  }, [scale, lhBody, lhBook, scroll, onContentSizeChange]);

  const body = scroll ? (
    <ScrollView
      ref={(node) => {
        internalScrollRef.current = node;
        assignScrollRef(scrollRef, node);
      }}
      style={{ flex: 1 }}
      contentContainerStyle={[{ paddingTop: noTopPad ? 16 : top, paddingHorizontal: padH, paddingBottom: padBottom, gap }, contentStyle]}
      keyboardShouldPersistTaps="handled"
      onScroll={(e) => {
        const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
        scrollYRef.current = contentOffset.y;
        if (contentSize?.height > 0) contentHRef.current = contentSize.height;
        if (layoutMeasurement?.height > 0) viewportHRef.current = layoutMeasurement.height;
        onScroll?.(e);
      }}
      onContentSizeChange={(w, h) => {
        const prevH = contentHRef.current;
        contentHRef.current = h;
        onContentSizeChange?.(w, h);
        const ratio = pendingScaleRatioRef.current;
        if (ratio !== null && !onContentSizeChange && h > 0 && Math.abs(h - prevH) > 2) {
          pendingScaleRatioRef.current = null;
          const nextMax = Math.max(0, h - viewportHRef.current);
          const nextY = Math.round(ratio * nextMax);
          scrollYRef.current = nextY;
          requestAnimationFrame(() => {
            internalScrollRef.current?.scrollTo({ y: nextY, animated: false });
          });
        }
      }}
      scrollEventThrottle={onScroll || !onContentSizeChange ? 16 : undefined}
      showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1, paddingTop: noTopPad ? 0 : top, paddingHorizontal: padH, paddingBottom: padBottom, gap }, contentStyle]}>{children}</View>
  );
  const inner = (
    <>
      {header}
      {body}
      {footer}
    </>
  );
  return (
    <Column bg={bg}>
      {keyboard ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {inner}
        </KeyboardAvoidingView>
      ) : (
        inner
      )}
      {overlay}
    </Column>
  );
}

/** Go back to the labelled parent: pops if it is in history, otherwise replaces (direct web loads). */
export function useBackTo(href: Href) {
  const router = useRouter();
  return () => router.dismissTo(href);
}

/** «‹ label» back link (chevron points right in RTL). */
export function BackLink({ label, href, color, onPress }: { label: string; href?: Href; color?: string; onPress?: () => void }) {
  const { t } = useTheme();
  const back = useBackTo(href ?? '/');
  const c = color ?? t.primary;
  return (
    <Press
      onPress={onPress ?? back}
      label={`رجوع إلى ${label}`}
      style={{ alignSelf: 'flex-start', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icon d={ICON.back} size={18} color={c} sw={2.2} directional />
      <Txt size={15} weight={600} color={c}>
        {label}
      </Txt>
    </Press>
  );
}

/** Round 44px back button with a title (settings, qibla map, kaaba). */
export function RoundBackHeader({ title, href, size = 32, right }: { title: string; href: Href; size?: number; right?: ReactNode }) {
  const { t } = useTheme();
  const back = useBackTo(href);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, width: '100%' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
        <Press
          onPress={back}
          label="رجوع"
          style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: t.line, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon d={ICON.back} size={20} color={t.ink} sw={2.2} directional />
        </Press>
        <Txt font="display" size={size} weight={700} accessibilityRole="header" style={{ flex: 1, flexShrink: 1 }} numberOfLines={2}>
          {title}
        </Txt>
      </View>
      {right && <View style={{ flexShrink: 0 }}>{right}</View>}
    </View>
  );
}

/** Screen title in the display font (32px). */
export function Title({ children, size = 32, align }: { children: ReactNode; size?: number; align?: 'center' }) {
  return (
    <Txt
      font="display"
      size={size}
      weight={700}
      lh={1.5}
      align={align}
      accessibilityRole="header"
      style={{ paddingVertical: 4, marginVertical: 2 }}>
      {children}
    </Txt>
  );
}

/** Muted intro paragraph under titles. */
export function Lead({ children, size = 15 }: { children: ReactNode; size?: number }) {
  const { t } = useTheme();
  return (
    <Txt size={size} color={t.muted} lh={1.8}>
      {children}
    </Txt>
  );
}

/** Small muted footnote. */
export function Note({ children, align }: { children: ReactNode; align?: 'center' }) {
  const { t } = useTheme();
  return (
    <Txt size={14} color={t.muted} lh={1.8} align={align}>
      {children}
    </Txt>
  );
}
