/** Compact Qibla compass card on the Prayer screen — unified rotating dial + bearing bug on LTR geometry. */
import { useRouter } from 'expo-router';
import { memo, useEffect, useRef } from 'react';
import { Vibration, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { qiblaBearing } from '@/services/qibla';
import { useApp } from '@/state/app-store';
import { useUi } from '@/state/ui-store';
import { useTheme } from '@/theme/theme';

import { shortestDelta } from './headingMath';
import { useHeading } from './useHeading';

const ALIGNED_DEG = 2.5;

const CompactDialMarks = memo(function CompactDialMarks({ mutedColor }: { mutedColor: string }) {
  return (
    <>
      <Txt size={12} weight={700} color="#DC2626" style={{ position: 'absolute', top: 5 }}>
        ش
      </Txt>
      <Txt size={11} weight={700} color={mutedColor} style={{ position: 'absolute', right: 8 }}>
        ق
      </Txt>
      <Txt size={11} weight={700} color={mutedColor} style={{ position: 'absolute', bottom: 5 }}>
        ج
      </Txt>
      <Txt size={11} weight={700} color={mutedColor} style={{ position: 'absolute', left: 8 }}>
        غ
      </Txt>
    </>
  );
});

const CompactQiblaBug = memo(function CompactQiblaBug({
  bearing,
  aligned,
  gc,
  tailColor,
}: {
  bearing: number;
  aligned: boolean;
  gc: string;
  tailColor: string;
}) {
  const accent = aligned ? '#10B981' : gc;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: 130,
        height: 130,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ rotate: `${bearing}deg` }],
      }}>
      <View style={{ position: 'absolute', top: 13, alignItems: 'center' }}>
        <View
          style={{
            width: 13,
            height: 13,
            borderRadius: 3,
            backgroundColor: '#1C1917',
            borderWidth: 1.5,
            borderColor: accent,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <View style={{ width: 9, height: 2, backgroundColor: gc }} />
        </View>
        <View
          style={{
            width: 0,
            height: 0,
            borderLeftWidth: 5,
            borderRightWidth: 5,
            borderBottomWidth: 8,
            borderLeftColor: 'transparent',
            borderRightColor: 'transparent',
            borderBottomColor: accent,
          }}
        />
        <View style={{ width: 2.5, height: 34, backgroundColor: accent, borderRadius: 1.5 }} />
      </View>
      <View style={{ position: 'absolute', bottom: 20, width: 2, height: 22, backgroundColor: tailColor }} />
    </View>
  );
});

export function QiblaCompassCard() {
  const { t, gc, r, cs, dark } = useTheme();
  const router = useRouter();
  const loc = useApp((s) => s.location);
  const flash = useUi((s) => s.flash);
  const hd = useHeading(!!loc, loc);
  const bearing = loc ? qiblaBearing(loc.lat, loc.lon) : null;
  const live = hd.status === 'active' && hd.heading != null;
  const lowAccuracy = live && hd.accuracy != null && hd.accuracy < 2;
  const magInterference = hd.magneticFieldUt != null && (hd.magneticFieldUt < 20 || hd.magneticFieldUt > 65);
  const turn = live && bearing != null ? shortestDelta(hd.heading!, bearing) : null;
  const aligned = turn != null && Math.abs(turn) <= ALIGNED_DEG;

  const wasAlignedRef = useRef(false);
  useEffect(() => {
    if (aligned && !wasAlignedRef.current) {
      try {
        Vibration.vibrate(14);
      } catch {}
    }
    wasAlignedRef.current = aligned;
  }, [aligned]);

  const liveSV = useSharedValue(live);
  useEffect(() => {
    liveSV.set(live);
  }, [live, liveSV]);

  const headingShared = hd.headingShared;
  const dialStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${liveSV.get() ? -headingShared.get() : 0}deg` }],
  }));

  let status: string;
  if (!loc) status = 'حدّد موقعك أولًا لحساب اتجاه القبلة.';
  else if (live && magInterference) status = `تداخل مغناطيسي (${hd.magneticFieldUt} µT) — أبعد الهاتف عن المعادن وحرّكه على شكل 8.`;
  else if (live && hd.isTooTilted) status = 'ضع الهاتف بشكل أفقي مستوٍ لقراءة دقيقة للقبلة.';
  else if (live && lowAccuracy) status = 'دقة البوصلة منخفضة — حرّك الجهاز على شكل 8 بعيدًا عن المعادن للمعايرة.';
  else if (live && aligned) status = 'أنت متّجه نحو القبلة.';
  else if (live && turn != null) status = `استدر ${Math.round(Math.abs(turn))}° ${turn > 0 ? 'يمينًا' : 'يسارًا'} — وجّه أعلى الهاتف نحو علامة الكعبة.`;
  else if (hd.status === 'locating') status = 'جارٍ تحديد الشمال الحقيقي من موقعك… تأكّد أن خدمة الموقع (GPS) مفعّلة.';
  else if (hd.status === 'needs-permission') status = 'اضغط «تشغيل البوصلة» للسماح بقراءة اتجاه الجهاز.';
  else if (hd.status === 'denied') status = 'لم يُسمح بقراءة اتجاه الجهاز. الاتجاه معروض بالنسبة إلى الشمال.';
  else if (hd.status === 'unsupported') status = 'لا توجد بوصلة في هذا الجهاز. الاتجاه معروض بالنسبة إلى الشمال الجغرافي.';
  else status = 'جارٍ تشغيل البوصلة…';

  return (
    <View style={{ backgroundColor: cs.backgroundColor, borderColor: cs.borderColor, borderWidth: cs.borderWidth, boxShadow: cs.boxShadow, borderRadius: r(22), padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      <View
        accessibilityRole="image"
        accessibilityLabel={bearing != null ? `اتجاه القبلة ${Math.round(bearing)} درجة من الشمال` : 'اتجاه القبلة غير محدد'}
        style={{
          direction: 'ltr',
          width: 136,
          height: 136,
          borderRadius: 68,
          borderWidth: 2,
          borderColor: aligned ? '#10B981' : gc,
          backgroundColor: dark ? '#0B1E19' : t.soft,
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: aligned ? '0px 0px 16px rgba(16, 185, 129, 0.32)' : undefined,
        }}>
        {/* Fixed 12-o'clock Lubber Mark */}
        <View style={{ position: 'absolute', top: 2, zIndex: 5, width: 3, height: 10, borderRadius: 1.5, backgroundColor: aligned ? '#10B981' : t.primary }} />

        {/* Unified Rotating Dial + Qibla Bearing Bug */}
        <Animated.View
          style={[
            {
              position: 'absolute',
              width: 130,
              height: 130,
              alignItems: 'center',
              justifyContent: 'center',
            },
            dialStyle,
          ]}>
          <CompactDialMarks mutedColor={t.muted} />
          {bearing != null && (
            <CompactQiblaBug
              bearing={bearing}
              aligned={aligned}
              gc={gc}
              tailColor={dark ? '#4A6B60' : '#94A3B8'}
            />
          )}
        </Animated.View>

        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: aligned ? '#10B981' : gc, borderWidth: 1.5, borderColor: '#143831' }} />
      </View>

      <View style={{ flex: 1, gap: 6 }}>
        <Txt size={17} weight={700}>
          اتجاه القبلة
        </Txt>
        {bearing != null && (
          <Txt size={14} color={t.muted}>
            من الشمال الحقيقي: <Txt size={14} color={t.ink} weight={600} ltr>{`${bearing.toFixed(1)}°`}</Txt>
          </Txt>
        )}
        {live && (
          <Txt size={14} color={t.muted}>
            اتجاه جهازك: <Txt size={14} color={aligned ? t.primary : t.ink} weight={600} ltr>{`${Math.round(hd.heading!)}°`}</Txt>
          </Txt>
        )}
        <Txt size={13} color={t.muted} lh={1.7} accessibilityLiveRegion="polite">
          {status}
        </Txt>
        {loc && (
          <Press
            onPress={() => {
              hd.start();
              flash('حرّك الجهاز ببطء على شكل الرقم 8 بعيدًا عن المعادن والمغناطيس.');
            }}
            label={hd.status === 'needs-permission' ? 'تشغيل البوصلة' : 'معايرة'}
            style={{ alignSelf: 'flex-start', height: 40, paddingHorizontal: 16, borderWidth: 1.5, borderColor: t.primary, borderRadius: r(12), justifyContent: 'center' }}>
            <Txt size={15} weight={600} color={t.primary}>
              {hd.status === 'needs-permission' ? 'تشغيل البوصلة' : 'معايرة'}
            </Txt>
          </Press>
        )}
        <View style={{ gap: 6, marginTop: 4 }}>
          <Press onPress={() => router.navigate('/prayer/qibla')} label="البوصلة الواقعية والخريطة" style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: r(12), backgroundColor: t.goldSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Txt size={15} weight={700} color={t.goldInk}>
              البوصلة الواقعية المكبرة والخريطة ‹
            </Txt>
          </Press>
          <Press onPress={() => router.navigate('/prayer/kaaba')} label="الكعبة ثلاثية الأبعاد" style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: r(12), backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Txt size={15} weight={600} color={t.primary}>
              الكعبة ثلاثية الأبعاد ‹
            </Txt>
          </Press>
        </View>
      </View>
    </View>
  );
}
