/** Small state-change animations. Nothing here plays on mount, and all of it stops with reduced motion. */
import { useEffect, useRef, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { useHydrated } from '@/state/app-store';
import { useTheme } from '@/theme/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
export const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** SVG path that draws itself when `on` turns true. `length` is the path's length in viewBox units. */
export function DrawnPath({ d, on, length, color, width, duration }: { d: string; on: boolean; length: number; color: string; width: number; duration: number }) {
  const { reduceMotion } = useTheme();
  const hydrated = useHydrated();
  const wasHydrated = useRef(hydrated);
  const p = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    const to = on ? 1 : 0;
    // Saved state arriving from storage is not a change the user made.
    p.set(reduceMotion || !wasHydrated.current ? to : withTiming(to, { duration: on ? duration : 160, easing: Easing.out(Easing.cubic) }));
    wasHydrated.current = hydrated;
  }, [on, hydrated, reduceMotion, duration, p]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - p.get()), strokeOpacity: p.get() === 0 ? 0 : 1 }));
  return <AnimatedPath d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={[length, length]} animatedProps={animatedProps} />;
}

/** Check mark: faint while off, drawn in `color` when it turns on. */
export function CheckMark({ on, size, color, offColor }: { on: boolean; size: number; color: string; offColor: string }) {
  const d = 'M5 12.5l4.5 4.5L19 7.5';
  return (
    // The View keeps the mark above an absolutely positioned fill on the web.
    <View>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        {!on && <Path d={d} stroke={offColor} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />}
        <DrawnPath d={d} on={on} length={20} color={color} width={2.4} duration={260} />
      </Svg>
    </View>
  );
}

/** Cross-fades an empty glyph into its filled version (bookmarks, stars). */
export function FillIn({ on, empty, full }: { on: boolean; empty: ReactNode; full: ReactNode }) {
  const { reduceMotion } = useTheme();
  const transition = { transitionProperty: reduceMotion ? ('none' as const) : (['opacity', 'transform'] as ('opacity' | 'transform')[]), transitionDuration: reduceMotion ? 0 : 220 };
  return (
    <View>
      <Animated.View style={{ opacity: on ? 0 : 1, ...transition }}>{empty}</Animated.View>
      <Animated.View
        style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0, transform: [{ scale: on ? 1 : 0.5 }], ...transition }}>
        {full}
      </Animated.View>
    </View>
  );
}
