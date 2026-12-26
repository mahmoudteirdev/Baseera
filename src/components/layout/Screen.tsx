import { usePathname, type Href } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/core/Icon';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { ICON } from '@/data/structural';
import { isOfflineCapableRoute, useOnline } from '@/services/network';
import { useBack } from '@/services/navTrail';
import { useLayout } from '@/theme/layout';
import { useTheme } from '@/theme/theme';

/** Top padding: the prototype reserves 52px for the status bar inside a 390×844 frame. */
export function useTopPad(extra = 8) {
  const insets = useSafeAreaInsets();
  const { wide, isWebWide } = useLayout();
  const online = useOnline();
  const pathname = usePathname();
  // On wide web, the top website navbar already provides breathing room.
  if (isWebWide) return Math.max(extra + 14, 24);
  // OfflineBanner renders above the stack and absorbs the status-bar inset on network-dependent routes.
  if (!online && !isOfflineCapableRoute(pathname)) return Math.max(extra + 4, 12);
  return Math.max(insets.top + extra, wide ? 36 : 24);
}

/**
 * Centred content column on native tablets/desktop. On web it stretches seamlessly edge-to-edge
 * with zero vertical borders so scrollbars live at the browser edge while content remains readable.
 */
export function Column({ children, bg, outerBg, fullWidth, style }: { children: ReactNode; bg?: string; outerBg?: string; fullWidth?: boolean; style?: StyleProp<ViewStyle> }) {
  const { t } = useTheme();
  const { wide, isWeb, isWebWide, colW } = useLayout();
  const constrained = wide && !fullWidth && !isWebWide;
  const desktopFlatConstrain = isWebWide && !fullWidth;
  return (
    <View style={{ flex: 1, backgroundColor: outerBg ?? (isWeb ? bg ?? t.bg : t.bg), alignItems: fullWidth ? 'stretch' : 'center' }}>
      <View
        style={[
          {
            flex: 1,
            width: '100%',
            maxWidth: constrained || desktopFlatConstrain ? colW : undefined,
            backgroundColor: bg ?? t.bg,
            borderStartWidth: constrained ? 1 : 0,
            borderEndWidth: constrained ? 1 : 0,
            borderColor: t.line,
            overflow: isWeb ? 'visible' : 'hidden',
          },
          style,
        ]}>
        {children}
      </View>
    </View>
  );
}

/**
 * Responsive multi-column grid on wide web viewports (`>= 768px` / `1180px`), rendering as a
 * single vertical stack on mobile native and narrow viewports.
 */
export function WebGrid({
  children,
  cols = 2,
  tabletCols,
  gap = 14,
  align = 'stretch',
  style,
}: {
  children: ReactNode;
  cols?: number;
  tabletCols?: number;
  gap?: number;
  /** Vertical alignment of cells inside a grid row (columns only). */
  align?: 'stretch' | 'start';
  style?: StyleProp<ViewStyle>;
}) {
  const { isWebWide, isWebDesktop } = useLayout();
  const activeCols = isWebDesktop ? cols : isWebWide ? (tabletCols ?? Math.min(cols, 2)) : 1;
  if (!isWebWide || activeCols <= 1) {
    return <View style={[{ gap }, style]}>{children}</View>;
  }
  const webGridStyle = {
    display: 'grid',
    gridTemplateColumns: `repeat(${activeCols}, minmax(0, 1fr))`,
    gap,
    alignItems: align,
  } as unknown as ViewStyle;
  return <View style={[webGridStyle, style]}>{children}</View>;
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
  const pathname = usePathname();
  const { scale, lhBody, lhBook } = useTheme();
  const { isWebWide, colW } = useLayout();
  const internalScrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const scrollYRef = useRef(0);
  const contentHRef = useRef(0);
  const viewportHRef = useRef(0);
  const pendingScaleRatioRef = useRef<number | null>(null);
  const prevTypographyRef = useRef({ scale, lhBody, lhBook });
  const prevPathRef = useRef(pathname);
  const effectivePadH = isWebWide ? Math.max(padH, 32) : padH;
  const webContentBox: ViewStyle | null = isWebWide ? { width: '100%', maxWidth: colW, alignSelf: 'center' } : null;

  useEffect(() => {
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;
    scrollYRef.current = 0;
    pendingScaleRatioRef.current = null;
    if (scroll) {
      internalScrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [pathname, scroll]);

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
      style={{ flex: 1, width: '100%' }}
      contentContainerStyle={[{ paddingTop: noTopPad ? 16 : top, paddingHorizontal: effectivePadH, paddingBottom: isWebWide ? Math.max(padBottom, 40) : padBottom, gap }, webContentBox, contentStyle]}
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
    <View style={[{ flex: 1, paddingTop: noTopPad ? 0 : top, paddingHorizontal: effectivePadH, paddingBottom: padBottom, gap }, webContentBox, contentStyle]}>{children}</View>
  );
  const inner = (
    <>
      {header && isWebWide ? <View style={webContentBox}>{header}</View> : header}
      {body}
      {footer && isWebWide ? <View style={webContentBox}>{footer}</View> : footer}
    </>
  );
  return (
    <Column bg={bg} fullWidth={isWebWide}>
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

/**
 * «‹ label» back link (chevron points right in RTL). It returns to the page the user came from and
 * names `label` only when that is where it leads; `toParent` always returns to `href`.
 */
export function BackLink({ label, href, color, onPress, toParent }: { label: string; href?: Href; color?: string; onPress?: () => void; toParent?: boolean }) {
  const { t } = useTheme();
  const { back, isParent } = useBack(href ?? '/', toParent);
  const named = !!onPress || isParent;
  const c = color ?? t.primary;
  return (
    <Press
      onPress={onPress ?? back}
      label={named ? `رجوع إلى ${label}` : 'رجوع'}
      style={{ alignSelf: 'flex-start', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icon d={ICON.back} size={18} color={c} sw={2.2} directional />
      <Txt size={15} weight={600} color={c}>
        {named ? label : 'رجوع'}
      </Txt>
    </Press>
  );
}

/** Round 44px back button with a title (settings, qibla map, kaaba). */
export function RoundBackHeader({ title, href, onBack, size = 32, right }: { title: string; href: Href; onBack?: () => void; size?: number; right?: ReactNode }) {
  const { t } = useTheme();
  const { back } = useBack(href);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, width: '100%' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
        <Press
          onPress={onBack ?? back}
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
