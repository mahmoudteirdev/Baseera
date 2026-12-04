/**
 * Precision Qibla Compass (بوصلة القبلة الملاحية الدقيقة)
 * Calm, minimalist international-standard bearing compass:
 * - True North 360° azimuth dial (2° ticks) rotated inside an LTR geometric housing
 * - Fixed 12-o'clock lubber indicator at top of device
 * - Qibla bearing emblem mounted directly on the azimuth ring at `bearing°` (zero independent drift)
 * - Native <Txt> Arabic cardinal markers (ش، ق، ج، غ) for crisp shaping on Android/iOS
 * - Stationary-locked Reanimated heading + subtle horizon level + µT magnetic monitoring
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { Vibration, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import Svg, { Circle, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';

import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { distanceToKaaba, qiblaBearing } from '@/services/qibla';
import { useApp } from '@/state/app-store';
import { useUi } from '@/state/ui-store';
import { useTheme } from '@/theme/theme';

import { shortestDelta } from './headingMath';
import { useHeading } from './useHeading';

const BASE_SIZE = 308;
const R = BASE_SIZE / 2;
const ALIGNED_DEG = 2.5;

const CARDINALS = [
  { deg: 0, label: 'ش', full: 'الشمال' },
  { deg: 45, label: 'ش.ق', full: 'شمال شرق' },
  { deg: 90, label: 'ق', full: 'الشرق' },
  { deg: 135, label: 'ج.ق', full: 'جنوب شرق' },
  { deg: 180, label: 'ج', full: 'الجنوب' },
  { deg: 225, label: 'ج.غ', full: 'جنوب غرب' },
  { deg: 270, label: 'غ', full: 'الغرب' },
  { deg: 315, label: 'ش.غ', full: 'شمال غرب' },
] as const;

function directionLabel(deg: number): string {
  let best: string = CARDINALS[0].full;
  let minDist = 360;
  for (const c of CARDINALS) {
    const d = Math.abs(shortestDelta(deg, c.deg));
    if (d < minDist) {
      minDist = d;
      best = c.full;
    }
  }
  return best;
}

/** Calm 2° azimuth dial + quiet 30° numerals (memoized static layer). */
const CalmDialSvg = memo(function CalmDialSvg({ dark }: { dark: boolean }) {
  const ticks = useMemo(() => {
    const out = [];
    for (let deg = 0; deg < 360; deg += 2) {
      const major = deg % 30 === 0;
      const med = deg % 10 === 0 && !major;
      const outer = R - 12;
      const len = major ? 10 : med ? 6 : 3;
      const rad = (deg * Math.PI) / 180;
      const sin = Math.sin(rad);
      const cos = Math.cos(rad);
      out.push({
        deg,
        major,
        x1: R + outer * sin,
        y1: R - outer * cos,
        x2: R + (outer - len) * sin,
        y2: R - (outer - len) * cos,
        strokeWidth: major ? 1.5 : med ? 1 : 0.7,
        color:
          deg === 0
            ? '#DC2626'
            : major
              ? dark
                ? '#C6D6CE'
                : '#224139'
              : med
                ? dark
                  ? '#5B7A6F'
                  : '#94A79F'
                : dark
                  ? '#274038'
                  : '#E2EAE6',
      });
    }
    return out;
  }, [dark]);

  return (
    <Svg width={BASE_SIZE} height={BASE_SIZE} viewBox={`0 0 ${BASE_SIZE} ${BASE_SIZE}`}>
      <Circle cx={R} cy={R} r={R - 5} stroke={dark ? '#203B32' : '#E3EAE6'} strokeWidth={1} fill="none" />
      <Circle cx={R} cy={R} r={R - 64} stroke={dark ? '#1B332B' : '#ECF1EE'} strokeWidth={0.8} fill="none" />

      {ticks.map((tk) => (
        <Line
          key={tk.deg}
          x1={tk.x1}
          y1={tk.y1}
          x2={tk.x2}
          y2={tk.y2}
          stroke={tk.color}
          strokeWidth={tk.strokeWidth}
          strokeLinecap="round"
        />
      ))}

      {/* Subtle True North crimson index triangle */}
      <Polygon points={`${R - 3.5},${R - (R - 2)} ${R + 3.5},${R - (R - 2)} ${R},${R - (R - 8)}`} fill="#DC2626" />

      {/* Quiet 30° numerals */}
      {ticks
        .filter((tk) => tk.major)
        .map((tk) => {
          const rad = (tk.deg * Math.PI) / 180;
          const numR = R - 32;
          const x = R + numR * Math.sin(rad);
          const y = R - numR * Math.cos(rad);
          return (
            <SvgText
              key={`n-${tk.deg}`}
              x={x}
              y={y + 3}
              fontSize={9.5}
              fontWeight="500"
              fill={tk.deg === 0 ? '#DC2626' : dark ? '#7E9C91' : '#6A837A'}
              textAnchor="middle">
              {tk.deg}
            </SvgText>
          );
        })}
    </Svg>
  );
});

/** Slim, understated Qibla marker pinned directly on the azimuth ring at `bearing°`. */
const QiblaRimMarker = memo(function QiblaRimMarker({
  bearing,
  aligned,
  gc,
}: {
  bearing: number;
  aligned: boolean;
  gc: string;
}) {
  const accent = aligned ? '#10B981' : gc;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: BASE_SIZE,
        height: BASE_SIZE,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ rotate: `${bearing}deg` }],
      }}>
      <Svg width={BASE_SIZE} height={BASE_SIZE} viewBox={`0 0 ${BASE_SIZE} ${BASE_SIZE}`}>
        {/* Fine delicate bearing sightline */}
        <Line
          x1={R}
          y1={R - 64}
          x2={R}
          y2={35}
          stroke={accent}
          strokeWidth={aligned ? 1.8 : 1.2}
          strokeDasharray={aligned ? undefined : '4 3'}
          strokeLinecap="round"
          opacity={aligned ? 0.95 : 0.7}
        />
        {/* Rim pointer tip */}
        <Polygon points={`${R},8 ${R - 4.5},18 ${R + 4.5},18`} fill={accent} />
        {/* Refined miniature Kaaba emblem */}
        <Rect x={R - 8.5} y={22} width={17} height={17} rx={3.5} fill="#1E201E" stroke={accent} strokeWidth={1.3} />
        <Rect x={R - 8.5} y={26.2} width={17} height={2.6} fill={gc} />
      </Svg>
    </View>
  );
});

export function RealisticQiblaCompass({ size = BASE_SIZE }: { size?: number }) {
  const { t, gc, r, dark } = useTheme();
  const loc = useApp((s) => s.location);
  const flash = useUi((s) => s.flash);
  const hd = useHeading(true, loc);

  const bearing = useMemo(() => (loc ? qiblaBearing(loc.lat, loc.lon) : null), [loc]);
  const distance = useMemo(() => (loc ? distanceToKaaba(loc.lat, loc.lon) : null), [loc]);

  const live = hd.status === 'active' && hd.heading != null;
  const currentHeading = live ? hd.heading! : 0;
  const turn = live && bearing != null ? shortestDelta(currentHeading, bearing) : null;
  const aligned = turn != null && Math.abs(turn) <= ALIGNED_DEG;
  // Detect abnormal magnetic flux (< 22 µT or > 62 µT — common on metal/magnetic desks)
  const magInterference = hd.magneticFieldUt != null && (hd.magneticFieldUt < 22 || hd.magneticFieldUt > 62);
  const lowAccuracy = live && hd.accuracy != null && hd.accuracy < 2;

  const wasAlignedRef = useRef(false);
  useEffect(() => {
    if (aligned && !wasAlignedRef.current) {
      try {
        Vibration.vibrate(14);
      } catch {}
    }
    wasAlignedRef.current = aligned;
  }, [aligned]);

  const scale = size / BASE_SIZE;
  const liveSV = useSharedValue(live);
  useEffect(() => {
    liveSV.set(live);
  }, [live, liveSV]);

  const headingShared = hd.headingShared;
  const tiltXShared = hd.tiltXShared;
  const tiltYShared = hd.tiltYShared;

  const dialStyle = useAnimatedStyle(() => ({
    transform: [{ scale }, { rotate: `${liveSV.get() ? -headingShared.get() : 0}deg` }],
  }));

  const bubbleStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tiltXShared.get() * 11 }, { translateY: tiltYShared.get() * 11 }],
  }));

  const cardinalPoints = useMemo(() => {
    const labelR = R - 49;
    return [CARDINALS[0], CARDINALS[2], CARDINALS[4], CARDINALS[6]].map((c) => {
      const rad = (c.deg * Math.PI) / 180;
      return {
        ...c,
        left: R + labelR * Math.sin(rad) - 13,
        top: R - labelR * Math.cos(rad) - 11,
      };
    });
  }, []);

  let bannerTitle: string;
  let bannerSub: string;
  if (!loc) {
    bannerTitle = 'حدّد موقعك أولًا';
    bannerSub = 'اختر مدينتك من صفحة الصلاة لحساب زاوية القبلة بدقة.';
  } else if (hd.status === 'needs-permission') {
    bannerTitle = 'اسمح بتشغيل البوصلة';
    bannerSub = 'اضغط زر المعايرة بالأسفل لتفعيل مستشعر الاتجاه.';
  } else if (hd.status === 'denied') {
    bannerTitle = 'إذن المستشعر غير مفعّل';
    bannerSub = 'الزاوية معروضة قياسًا إلى الشمال الحقيقي.';
  } else if (hd.status === 'unsupported') {
    bannerTitle = 'لا يوجد مستشعر بوصلة';
    bannerSub = bearing != null ? `وجّه الهاتف نحو ${Math.round(bearing)}° من الشمال الحقيقي.` : '';
  } else if (live && magInterference) {
    bannerTitle = `تداخل مغناطيسي من الطاولة أو معدن قريب (${hd.magneticFieldUt} µT)`;
    bannerSub = 'ارفع الهاتف قليلًا عن الأسطح المعدنية والمغناطيسات للحصول على ثبات تام.';
  } else if (live && hd.isTooTilted) {
    bannerTitle = 'اجعل الهاتف أفقيًا';
    bannerSub = 'ضع الجهاز باستواء حتى تستقر النقطة في المنتصف.';
  } else if (live && aligned) {
    bannerTitle = '✓ متّجه نحو القبلة تمامًا';
    bannerSub = 'تقبل الله صلاتك — الاتجاه مطابق لإحداثيات الكعبة المشرّفة.';
  } else if (live && turn != null) {
    bannerTitle = `استدر ${Math.round(Math.abs(turn))}° ${turn > 0 ? 'يمينًا' : 'يسارًا'}`;
    bannerSub = 'وجّه أعلى الهاتف حتى يتطابق مع علامة الكعبة.';
  } else {
    bannerTitle = 'جارٍ تثبيت الاتجاه...';
    bannerSub = 'ضع الهاتف أفقيًا بهدوء بعيدًا عن المعادن.';
  }

  return (
    <View style={{ alignItems: 'center', gap: 18 }}>
      {/* Outer Stationary Compass Bezel (forced LTR so radial geometry never mirrors on RTL) */}
      <View
        accessibilityRole="image"
        accessibilityLabel={bearing != null ? `بوصلة القبلة: الاتجاه ${Math.round(bearing)} درجة من الشمال الحقيقي` : 'بوصلة القبلة'}
        style={{
          direction: 'ltr',
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: dark ? '#0D1E19' : '#FFFFFF',
          borderWidth: aligned ? 2 : 1,
          borderColor: aligned ? '#10B981' : dark ? '#213E34' : '#E0E8E3',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: aligned
            ? '0px 8px 28px rgba(16, 185, 129, 0.22)'
            : `0px 10px 28px rgba(0, 0, 0, ${dark ? 0.35 : 0.05})`,
        }}>
        {/* Fixed 12-o'clock Lubber Pin (Top of Device) */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -5,
            zIndex: 20,
            alignItems: 'center',
          }}>
          <View
            style={{
              width: 3,
              height: 18,
              borderRadius: 1.5,
              backgroundColor: aligned ? '#10B981' : t.primary,
            }}
          />
        </View>

        {/* Unified Rotating Dial: Azimuth Ticks + Cardinals + Pinned Qibla Rim Marker */}
        <Animated.View
          style={[
            {
              width: BASE_SIZE,
              height: BASE_SIZE,
              position: 'absolute',
              alignItems: 'center',
              justifyContent: 'center',
            },
            dialStyle,
          ]}>
          <CalmDialSvg dark={dark} />

          {cardinalPoints.map((c) => (
            <View
              key={c.deg}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: c.left,
                top: c.top,
                width: 26,
                height: 22,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Txt size={c.deg === 0 ? 14 : 12.5} weight={700} color={c.deg === 0 ? '#DC2626' : dark ? '#B8CBC2' : '#2C4A41'}>
                {c.label}
              </Txt>
            </View>
          ))}

          {bearing != null && <QiblaRimMarker bearing={bearing} aligned={aligned} gc={gc} />}
        </Animated.View>

        {/* Serene Open Center Hub */}
        <View
          style={{
            width: Math.round(size * 0.38),
            height: Math.round(size * 0.38),
            borderRadius: Math.round((size * 0.38) / 2),
            backgroundColor: dark ? 'rgba(13, 30, 25, 0.96)' : 'rgba(255, 255, 255, 0.96)',
            borderWidth: 1,
            borderColor: aligned ? '#10B981' : dark ? '#1E3830' : '#EBF0ED',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 1,
          }}>
          <Txt size={30} weight={700} color={aligned ? (dark ? '#34D399' : '#059669') : t.ink} ltr>
            {live ? `${Math.round(currentHeading)}°` : bearing != null ? `${Math.round(bearing)}°` : '—'}
          </Txt>
          <Txt size={12} weight={600} color={aligned ? (dark ? '#34D399' : '#059669') : t.muted}>
            {live ? directionLabel(currentHeading) : bearing != null ? 'القبلة' : 'بانتظار الموقع'}
          </Txt>

          {/* Compact Spirit-Level Dot */}
          <View
            style={{
              marginTop: 5,
              width: 26,
              height: 26,
              borderRadius: 13,
              borderWidth: 1,
              borderColor: hd.isTooTilted ? '#F59E0B' : dark ? '#27453B' : '#E2EAE5',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Animated.View
              style={[
                {
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: hd.isTooTilted ? '#F59E0B' : aligned ? '#10B981' : gc,
                },
                bubbleStyle,
              ]}
            />
          </View>
        </View>
      </View>

      {/* Calm Alignment Banner */}
      <View
        style={{
          width: '100%',
          paddingVertical: 13,
          paddingHorizontal: 16,
          borderRadius: r(18),
          borderWidth: 1,
          borderColor: aligned ? '#10B981' : magInterference || hd.isTooTilted ? '#F59E0B' : t.line,
          backgroundColor: aligned ? (dark ? '#0B2B20' : '#EDFBF3') : t.card,
          alignItems: 'center',
          gap: 3,
        }}>
        <Txt size={15.5} weight={700} color={aligned ? (dark ? '#34D399' : '#059669') : t.ink} align="center">
          {bannerTitle}
        </Txt>
        <Txt size={12.5} color={aligned ? (dark ? '#A7F3D0' : '#065F46') : t.muted} align="center" lh={1.55}>
          {bannerSub}
        </Txt>
      </View>

      {/* Clean Minimal Telemetry Strip */}
      <View
        style={{
          width: '100%',
          backgroundColor: t.card,
          borderRadius: r(16),
          borderWidth: 1,
          borderColor: t.line,
          paddingVertical: 12,
          paddingHorizontal: 10,
          flexDirection: 'row',
          alignItems: 'center',
        }}>
        <View style={{ flex: 1, alignItems: 'center', gap: 1 }}>
          <Txt size={11} color={t.muted}>
            زاوية القبلة
          </Txt>
          <Txt size={17} weight={700} color={t.goldInk} ltr>
            {bearing != null ? `${bearing.toFixed(1)}°` : '—'}
          </Txt>
        </View>

        <View style={{ width: 1, height: 28, backgroundColor: t.line }} />

        <View style={{ flex: 1, alignItems: 'center', gap: 1 }}>
          <Txt size={11} color={t.muted}>
            المسافة للكعبة
          </Txt>
          <Txt size={17} weight={700} color={t.ink} ltr>
            {distance != null ? `${Math.round(distance).toLocaleString('en-US')} km` : '—'}
          </Txt>
        </View>

        <View style={{ width: 1, height: 28, backgroundColor: t.line }} />

        <View style={{ flex: 1, alignItems: 'center', gap: 1 }}>
          <Txt size={11} color={t.muted}>
            المجال المغناطيسي
          </Txt>
          <Txt size={16} weight={700} color={magInterference ? '#D97706' : t.ink} ltr>
            {hd.magneticFieldUt != null ? `${hd.magneticFieldUt.toFixed(1)} µT` : '—'}
          </Txt>
        </View>
      </View>

      {/* Single Calibration Pill */}
      {loc && (
        <Press
          onPress={() => {
            hd.start();
            flash('حرّك الهاتف بهدوء على شكل الرقم 8 للمعايرة ثم ضعه أفقياً.');
          }}
          label={hd.status === 'needs-permission' ? 'تشغيل البوصلة' : 'معايرة البوصلة'}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: t.card,
            borderWidth: 1,
            borderColor: lowAccuracy || magInterference ? '#F59E0B' : t.line,
            borderRadius: 999,
            paddingVertical: 9,
            paddingHorizontal: 18,
          }}>
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor:
                magInterference || lowAccuracy
                  ? '#F59E0B'
                  : hd.accuracy === 3
                    ? '#10B981'
                    : hd.accuracy === 2
                      ? '#3B82F6'
                      : '#94A3B8',
            }}
          />
          <Txt size={13} weight={600} color={t.ink}>
            {hd.status === 'needs-permission'
              ? 'تشغيل البوصلة'
              : `معايرة · ${hd.accuracy === 3 ? 'دقة ممتازة' : hd.accuracy === 2 ? 'دقة جيدة' : 'تحتاج معايرة'}`}
          </Txt>
        </Press>
      )}
    </View>
  );
}
