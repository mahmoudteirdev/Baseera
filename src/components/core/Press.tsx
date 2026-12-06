import { forwardRef, type ComponentRef } from 'react';
import { Platform, Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

export interface PressProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  /** Accessible name; defaults to the visible text for text buttons. */
  label?: string;
}

/**
 * Pressable with the design's interaction rules: press = slight dim (no scale),
 * hover and keyboard focus rings on the web, 44px minimum handled by callers.
 */
export const Press = forwardRef<ComponentRef<typeof View>, PressProps>(function Press({ style, label, disabled, accessibilityRole, ...rest }, ref) {
  return (
    <Pressable
      ref={ref}
      accessibilityRole={accessibilityRole ?? 'button'}
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      {...rest}
      style={(state) => {
        const { pressed } = state;
        const hovered = (state as unknown as { hovered?: boolean }).hovered;
        const web: ViewStyle = {};
        if (Platform.OS === 'web') {
          (web as Record<string, unknown>).cursor = disabled ? 'default' : 'pointer';
        }
        return [style, web, pressed && !disabled ? { opacity: 0.7 } : hovered && !disabled ? { opacity: 0.88 } : null];
      }}
    />
  );
});
