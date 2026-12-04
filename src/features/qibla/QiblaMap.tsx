/**
 * Qibla map — azimuthal-equidistant projection centred on Makkah (pre-projected SVG paths).
 * Zero heavy runtime geo libraries; renders crisp vector map completely offline.
 */
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';

import { ChoiceChips } from '@/components/core/parts';
import { Txt } from '@/components/core/Txt';
import { distanceToKaaba, EXAMPLE_CITIES, MECCA, qiblaBearing } from '@/services/qibla';
import { useApp } from '@/state/app-store';
import { useLayout } from '@/theme/layout';
import { useTheme } from '@/theme/theme';

import { QIBLA_MAP_GRATICULE, QIBLA_MAP_LAND } from './worldPaths';

const SIZE = 390;
const HALF = SIZE / 2;
const SCALE = 70;
const CLIP_R = Math.round(SCALE * ((150 * Math.PI) / 180) * 10) / 10; // 183.3px circle radius
const DEG2RAD = Math.PI / 180;
const PHI0 = MECCA.lat * DEG2RAD;
const LAM0 = MECCA.lon * DEG2RAD;
const SIN_PHI0 = Math.sin(PHI0);
const COS_PHI0 = Math.cos(PHI0);

export function projectFromMakkah(lon: number, lat: number): [number, number] {
  const phi = lat * DEG2RAD;
  const dLam = lon * DEG2RAD - LAM0;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const cosC = SIN_PHI0 * sinPhi + COS_PHI0 * cosPhi * Math.cos(dLam);
  const c = Math.acos(Math.max(-1, Math.min(1, cosC)));
  const k = c === 0 ? 1 : c / Math.sin(c);
  const x = k * cosPhi * Math.sin(dLam);
  const y = k * (COS_PHI0 * sinPhi - SIN_PHI0 * cosPhi * Math.cos(dLam));
  return [HALF + SCALE * x, HALF - SCALE * y];
}

export function QiblaMap() {
  const { t, r } = useTheme();
  const { width, colW, wide } = useLayout();
  const loc = useApp((s) => s.location);
  const options = useMemo(
    () => [...(loc ? [{ name: loc.label ? `موقعي · ${loc.label}` : 'موقعي', lat: loc.lat, lon: loc.lon }] : []), ...EXAMPLE_CITIES],
    [loc],
  );
  const [sel, setSel] = useState(0);
  const city = options[Math.min(sel, options.length - 1)];
  const p = projectFromMakkah(city.lon, city.lat);
  const c: [number, number] = [HALF, HALF];
  const bearing = Math.round(qiblaBearing(city.lat, city.lon));
  const km = Math.round(distanceToKaaba(city.lat, city.lon));
  const avail = (wide ? colW : width || 390) - 40 - 26;
  const side = Math.max(240, Math.min(avail, 440));
  const labelBelow = p[1] < 40;
  const k = side / SIZE;
  const LABEL_W = 220;
  const labelLeft = Math.max(0, Math.min(side - LABEL_W, p[0] * k - LABEL_W / 2));
  const labelTop = labelBelow ? (p[1] + 10) * k : (p[1] - 12) * k - 24;

  return (
    <View style={{ gap: 14 }}>
      <View style={{ backgroundColor: t.card, borderRadius: r(22), borderWidth: 1, borderColor: t.line, padding: 12, alignItems: 'center' }}>
        <View style={{ direction: 'ltr' }} accessibilityRole="image" accessibilityLabel={`خريطة القبلة: من ${city.name} اتجاه ${bearing} درجة من الشمال، ${km} كم`}>
          <Svg width={side} height={side} viewBox={`0 0 ${SIZE} ${SIZE}`}>
            <Circle cx={HALF} cy={HALF} r={CLIP_R} fill="#123b33" stroke="#C4A66A" strokeOpacity={0.35} strokeWidth={1} />
            <Path d={QIBLA_MAP_GRATICULE} fill="none" stroke="#C4A66A" strokeOpacity={0.12} strokeWidth={0.6} />
            <Path d={QIBLA_MAP_LAND} fill="#1d5a4c" stroke="#0E2A25" strokeWidth={0.5} />
            <Line x1={p[0]} y1={p[1]} x2={c[0]} y2={c[1]} stroke="#0E2A25" strokeOpacity={0.6} strokeWidth={5} strokeLinecap="round" />
            <Line x1={p[0]} y1={p[1]} x2={c[0]} y2={c[1]} stroke="#C4A66A" strokeWidth={2.5} strokeDasharray="6 5" strokeLinecap="round" />
            <Circle cx={p[0]} cy={p[1]} r={6} fill="#FAF8F2" stroke="#C4A66A" strokeWidth={2} />
            <G x={c[0]} y={c[1]}>
              <Rect x={-7} y={-7} width={14} height={14} fill="#C4A66A" />
              <Rect x={-7} y={-7} width={14} height={14} fill="#C4A66A" transform="rotate(45)" />
              <Circle r={3} fill="#0E2A25" />
            </G>
          </Svg>
          <View pointerEvents="none" style={{ position: 'absolute', left: labelLeft, top: labelTop, width: LABEL_W, alignItems: 'center' }}>
            <Txt size={13} weight={700} color="#FAF8F2" align="center" numberOfLines={1} style={{ textShadowColor: '#0E2A25', textShadowRadius: 4, textShadowOffset: { width: 0, height: 0 } }}>
              {city.name}
            </Txt>
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[
          { label: 'اتجاه القبلة (من الشمال)', value: km < 2 ? '—' : `${bearing}°` },
          { label: 'المسافة إلى الكعبة (كم)', value: km.toLocaleString('en-US') },
        ].map((s) => (
          <View key={s.label} style={{ flex: 1, backgroundColor: t.card, borderRadius: r(18), borderWidth: 1, borderColor: t.line, padding: 12, gap: 4 }}>
            <Txt size={13} color={t.muted}>
              {s.label}
            </Txt>
            <Txt size={26} weight={700} color={t.primary} ltr style={{ alignSelf: 'flex-start' }}>
              {s.value}
            </Txt>
          </View>
        ))}
      </View>
      <ChoiceChips options={options.map((c, i) => ({ value: i, label: c.name }))} value={Math.min(sel, options.length - 1)} onChange={setSel} height={38} borderWidth={1} />
    </View>
  );
}
