/**
 * Renders Uthmani Quran text or contextual search snippets with word-boundary highlight spans.
 * Keeps AmiriQuran_400Regular uniform across spans so Arabic cursive ligatures never break.
 */
import type { StyleProp, TextStyle } from 'react-native';

import { Txt } from '@/components/core/Txt';
import type { AyahSnippet, AyahTextPart } from '@/features/quran/search';
import { useTheme } from '@/theme/theme';

export interface HighlightedQuranTextProps {
  snippet?: AyahSnippet;
  parts?: AyahTextPart[];
  font?: 'ui' | 'quran' | 'display';
  size?: number;
  lh?: number;
  color?: string;
  highlightColor?: string;
  highlightBg?: string;
  fixed?: boolean;
  selectable?: boolean;
  numberOfLines?: number;
  style?: StyleProp<TextStyle>;
  /** Render inline spans without a root <Txt> wrapper (for nesting inside Mushaf paragraph <Txt>). */
  inline?: boolean;
}

export function HighlightedQuranText({
  snippet,
  parts,
  font = 'quran',
  size = 20,
  lh = 1.9,
  color,
  highlightColor,
  highlightBg,
  fixed,
  selectable,
  numberOfLines,
  style,
  inline = false,
}: HighlightedQuranTextProps) {
  const { t, dark } = useTheme();
  const baseColor = color ?? t.ink;
  const hlColor = highlightColor ?? (dark ? '#F6DE9D' : t.goldInk);
  const hlBg = highlightBg ?? (dark ? 'rgba(196,166,106,0.28)' : t.goldSoft);

  const list = snippet?.parts ?? parts ?? [];
  const children = (
    <>
      {snippet?.leadingEllipsis ? '… ' : ''}
      {list.map((part, i) =>
        part.highlight ? (
          <Txt
            key={i}
            font={font}
            size={size}
            fixed={fixed}
            color={hlColor}
            style={{ backgroundColor: hlBg, borderRadius: 4 }}>
            {part.text}
          </Txt>
        ) : (
          part.text
        ),
      )}
      {snippet?.trailingEllipsis ? ' …' : ''}
    </>
  );

  if (inline) {
    return children;
  }

  return (
    <Txt
      font={font}
      size={size}
      lh={lh}
      color={baseColor}
      fixed={fixed}
      selectable={selectable}
      numberOfLines={numberOfLines}
      style={[{ writingDirection: 'rtl' }, style]}>
      {children}
    </Txt>
  );
}
