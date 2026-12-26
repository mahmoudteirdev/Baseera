/** Playback position: tap or drag to seek. Fills and reads in the layout direction, like the times under it. */
import { useRef, useState } from 'react';
import { View, type GestureResponderEvent } from 'react-native';

import { ProgressBar } from '@/components/core/ProgressBar';
import { Txt } from '@/components/core/Txt';
import { isRTL } from '@/theme/layout';
import { useTheme } from '@/theme/theme';
import { mmss } from '@/utils/date';

export function SeekBar({ position, duration, onSeek }: { position: number; duration: number; onSeek: (seconds: number) => void }) {
  const { t } = useTheme();
  const width = useRef(0);
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? position;

  const at = (e: GestureResponderEvent) => {
    const x = Math.max(0, Math.min(1, e.nativeEvent.locationX / (width.current || 1)));
    return (isRTL() ? 1 - x : x) * duration;
  };

  return (
    <View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="موضع التشغيل"
        accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(shown), text: `${mmss(shown)} من ${mmss(duration)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onSeek(Math.max(0, Math.min(duration, position + (e.nativeEvent.actionName === 'increment' ? 15 : -15))))}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
        onStartShouldSetResponder={() => duration > 0}
        onMoveShouldSetResponder={() => duration > 0}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => setDrag(at(e))}
        onResponderMove={(e) => setDrag(at(e))}
        onResponderRelease={(e) => {
          onSeek(at(e));
          setDrag(null);
        }}
        onResponderTerminate={() => setDrag(null)}
        style={{ height: 44, justifyContent: 'center' }}>
        <View pointerEvents="none">
          <ProgressBar value={duration ? (shown / duration) * 100 : 0} animated={false} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt size={14} color={t.muted} ltr>
          {mmss(shown)}
        </Txt>
        <Txt size={14} color={t.muted} ltr>
          {mmss(duration)}
        </Txt>
      </View>
    </View>
  );
}
