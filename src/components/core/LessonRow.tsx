import { View } from 'react-native';

import { useTheme } from '@/theme/theme';

import { LockIcon } from './Icon';
import { Press } from './Press';
import { Txt } from './Txt';

/**
 * LessonRow — «صف درس بثلاث حالات: مكتمل، حالي، مقفل.»
 * One row of a subject's lesson list; the list card draws the outline. The state is shown by
 * icon or text, not colour alone (HANDOFF §8), and is always spoken.
 */
export interface LessonRowProps {
  /** Position in the subject, from 1. */
  n: number;
  title: string;
  state?: 'done' | 'current' | 'locked';
  onPress?: () => void;
}

export function LessonRow({ n, title, state = 'locked', onPress }: LessonRowProps) {
  const { t, dark } = useTheme();
  const done = state === 'done';
  const cur = state === 'current';
  const lock = state === 'locked';
  return (
    <Press
      onPress={lock ? undefined : onPress}
      disabled={lock}
      label={`الدرس ${n}: ${title} · ${done ? 'مكتمل' : cur ? 'ابدأ' : 'مقفل'}`}
      style={{
        minHeight: 64,
        paddingVertical: 12,
        paddingHorizontal: 16,
        flexDirection: 'row',
        gap: 14,
        alignItems: 'center',
        borderTopWidth: n > 1 ? 1 : 0,
        borderColor: t.line,
        backgroundColor: cur ? t.soft : 'transparent',
      }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: cur ? t.primary : done ? t.soft : t.lockBg, alignItems: 'center', justifyContent: 'center' }}>
        <Txt size={15} weight={700} color={cur ? (dark ? '#0E2A25' : '#FFFFFF') : done ? t.primary : t.muted}>
          {done ? '✓' : n}
        </Txt>
      </View>
      <Txt size={17} weight={600} lh={1.6} color={lock ? t.muted : t.ink} style={{ flex: 1 }}>
        {title}
      </Txt>
      {lock ? (
        <LockIcon size={18} color={t.muted} />
      ) : (
        <Txt size={15} weight={600} color={cur ? t.primary : t.muted}>
          {done ? 'مكتمل' : 'ابدأ'}
        </Txt>
      )}
    </Press>
  );
}
