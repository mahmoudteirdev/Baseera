/**
 * Device heading in degrees from TRUE north for the Qibla compass — VSync 60/120Hz UI-thread engine.
 *
 * Architecture:
 * 1. Primary 60Hz hardware fusion (`DeviceMotion` rotation vector) anchored continuously to True North
 *    from `Location.watchHeadingAsync` (geomagnetic declination via WMM / dipole fallback).
 * 2. Fallback 30Hz tilt-compensated sensor fusion (`Accelerometer` + `Magnetometer`) when `DeviceMotion`
 *    is unavailable on a device, avoiding Android `LocationModule`'s 2° stepping deadband.
 * 3. Outlier & drift suppression: 5-sample `circularMedian` filter + `rotationRate` Stationary Lock
 *    so the compass stays rock-still when resting on a table yet responds instantaneously in hand.
 * 4. Smooth frame-rate-independent exponential glide in `useFrameCallback` (`headingShared`).
 * 5. Spirit-level horizon tilt (`tiltXShared`, `tiltYShared`, `isTooTilted`) & magnetic flux (`µT`).
 */
import * as Location from 'expo-location';
import { Accelerometer, DeviceMotion, Magnetometer } from 'expo-sensors';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { useTheme } from '@/theme/theme';

import {
  circularMedian,
  declinationFrom,
  estimateDeclination,
  magneticFromRotationAlpha,
  norm360,
  shortestDelta,
  smoothAngle,
  tiltCompensatedHeading,
  unwrap,
} from './headingMath';

export type HeadingStatus =
  | 'idle'
  | 'starting'
  | 'locating'
  | 'active'
  | 'unsupported'
  | 'denied'
  | 'needs-permission';

export interface HeadingState {
  status: HeadingStatus;
  /** Throttled true heading (0–360) for numeric degree readouts & status text. */
  heading: number | null;
  /** Continuous unwrapped angle (React-throttled). */
  headingContinuous: number | null;
  /** Live 60/120Hz VSync Reanimated SharedValue (continuous unwrapped degrees). */
  headingShared: SharedValue<number>;
  /** Normalized horizontal tilt [-1, 1] left/right for center spirit-level bubble. */
  tiltXShared: SharedValue<number>;
  /** Normalized horizontal tilt [-1, 1] forward/back for center spirit-level bubble. */
  tiltYShared: SharedValue<number>;
  /** True if phone tilt exceeds ~28° from flat horizontal plane. */
  isTooTilted: boolean;
  /** 0–3 (native accuracy level) — low values mean the compass needs calibration. */
  accuracy: number | null;
  /** Ambient magnetic flux magnitude in microteslas (µT); normal Earth range ~25–62 µT. */
  magneticFieldUt: number | null;
  /** Re-initialize compass sensors / request calibration. */
  start: () => void;
}

type IOSOrientationEvent = DeviceOrientationEvent & {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
};

const TEXT_UPDATE_MS = 100; // ~10 Hz max React re-renders for numeric labels
const MAX_TILT_RAD = (30 * Math.PI) / 180;
const TOO_TILTED_RAD = (28 * Math.PI) / 180;
const STILL_SPEED_DEG_S = 1.5; // below this gyro rate, device is resting on table / held still
const STILL_SETTLE_MS = 350;
const STILL_DEADBAND_DEG = 1.2;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function needsGesture(): boolean {
  if (Platform.OS !== 'web' || typeof DeviceOrientationEvent === 'undefined') return false;
  return typeof (DeviceOrientationEvent as unknown as { requestPermission?: unknown }).requestPermission === 'function';
}

function webScreenAngle(): number {
  if (typeof window === 'undefined') return 0;
  const so = (window.screen as Screen & { orientation?: { angle?: number } }).orientation;
  if (so && typeof so.angle === 'number') return so.angle;
  const legacy = (window as unknown as { orientation?: number }).orientation;
  return typeof legacy === 'number' ? legacy : 0;
}

export function useHeading(enabled = true, coords?: { lat: number; lon: number } | null): HeadingState {
  const { reduceMotion } = useTheme();

  const [status, setStatus] = useState<HeadingStatus>(() => (needsGesture() ? 'needs-permission' : 'idle'));
  const [heading, setHeading] = useState<number | null>(null);
  const [headingContinuous, setHeadingContinuous] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [magneticFieldUt, setMagneticFieldUt] = useState<number | null>(null);
  const [isTooTilted, setIsTooTilted] = useState(false);

  const headingShared = useSharedValue(0);
  const targetShared = useSharedValue(0);
  const activeMotionSV = useSharedValue(false);
  const reduceMotionSV = useSharedValue(reduceMotion);
  const tiltXShared = useSharedValue(0);
  const tiltYShared = useSharedValue(0);

  useEffect(() => {
    reduceMotionSV.set(reduceMotion);
  }, [reduceMotion, reduceMotionSV]);

  // Frame-rate-independent VSync glide (60/90/120Hz) directly on Reanimated UI thread
  useFrameCallback((frameInfo) => {
    'worklet';
    if (!activeMotionSV.get()) return;
    const target = targetShared.get();
    if (reduceMotionSV.get()) {
      headingShared.set(target);
      return;
    }
    const cur = headingShared.get();
    const diff = target - cur;
    if (Math.abs(diff) < 0.01) {
      headingShared.set(target);
      return;
    }
    const dt = Math.min(frameInfo.timeSincePreviousFrame ?? 16.67, 50) / 1000;
    const alpha = 1 - Math.exp(-dt * 14);
    headingShared.set(cur + diff * alpha);
  });

  const cleanup = useRef<(() => void) | null>(null);
  const smooth = useRef<number | null>(null);
  const continuousRef = useRef<number | null>(null);
  const declination = useRef<number | null>(null);
  const lastTextAtRef = useRef(0);
  const lastTextHeadingRef = useRef<number | null>(null);
  const tooTiltedRef = useRef(false);

  // Median outlier filter & stationary lock state
  const sampleWindowRef = useRef<number[]>([]);
  const angularSpeedRef = useRef<number | null>(null);
  const lastMoveAtRef = useRef(0);
  const stationaryStreakRef = useRef(0);

  // Sensor fusion state
  const dmActiveRef = useRef(false);
  const dmRawRef = useRef<number | null>(null);
  const anchorDmRef = useRef<number | null>(null);
  const anchorTrueRef = useRef<number | null>(null);
  const accelRef = useRef<{ x: number; y: number; z: number } | null>(null);
  const lastMagUtRef = useRef<number | null>(null);

  const updateTiltState = useCallback(
    (nx: number, ny: number, tiltedTooFar: boolean) => {
      tiltXShared.set(clamp(nx, -1, 1));
      tiltYShared.set(clamp(ny, -1, 1));
      if (tiltedTooFar !== tooTiltedRef.current) {
        tooTiltedRef.current = tiltedTooFar;
        setIsTooTilted(tiltedTooFar);
      }
    },
    [tiltXShared, tiltYShared],
  );

  /** Push one screen-compensated true-heading sample through median + stationary lock to UI thread. */
  const push = useCallback(
    (raw: number, fastSensor = false) => {
      const norm = norm360(raw);
      const win = sampleWindowRef.current;
      win.push(norm);
      if (win.length > 5) win.shift();
      const filtered = circularMedian(win) ?? norm;

      const isFirst = smooth.current == null;
      let nextAngle = filtered;

      if (!isFirst && smooth.current != null) {
        const diff = Math.abs(shortestDelta(smooth.current, filtered));
        const hasGyro = angularSpeedRef.current != null;
        const nowMs = Date.now();
        const isStationary = hasGyro && angularSpeedRef.current! < STILL_SPEED_DEG_S && nowMs - lastMoveAtRef.current > STILL_SETTLE_MS;

        if (isStationary) {
          if (diff < STILL_DEADBAND_DEG) {
            stationaryStreakRef.current = 0;
            return;
          }
          stationaryStreakRef.current += 1;
          // Require 3 sustained readings above deadband before unlocking while flat on a table
          if (stationaryStreakRef.current < 3) return;
          stationaryStreakRef.current = 0;
        } else if (diff < (fastSensor ? 0.08 : 0.2)) {
          return;
        }

        const k = fastSensor ? (diff < 1.5 ? 0.38 : 0.85) : diff < 3 ? 0.28 : 0.78;
        nextAngle = smoothAngle(smooth.current, filtered, k);
      }

      smooth.current = nextAngle;
      const nextCont = unwrap(continuousRef.current, nextAngle);
      continuousRef.current = nextCont;

      targetShared.set(nextCont);
      if (isFirst || reduceMotionSV.get()) {
        headingShared.set(nextCont);
      }
      activeMotionSV.set(true);

      const nowMs = Date.now();
      const prevText = lastTextHeadingRef.current;
      const textMoved = prevText == null || Math.abs(shortestDelta(prevText, nextAngle)) >= 0.5;
      if (isFirst || (nowMs - lastTextAtRef.current >= TEXT_UPDATE_MS && textMoved)) {
        lastTextAtRef.current = nowMs;
        lastTextHeadingRef.current = nextAngle;
        setHeading(nextAngle);
        setHeadingContinuous(nextCont);
        setStatus('active');
      }
    },
    [activeMotionSV, headingShared, reduceMotionSV, targetShared],
  );

  const startWeb = useCallback(async () => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      setStatus('unsupported');
      return;
    }
    const DOE = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<'granted' | 'denied'> };
    if (typeof DOE.requestPermission === 'function') {
      try {
        const res = await DOE.requestPermission();
        if (res !== 'granted') {
          setStatus('denied');
          return;
        }
      } catch {
        setStatus('needs-permission');
        return;
      }
    }
    setStatus('starting');
    let got = false;
    const onAbs = (e: DeviceOrientationEvent) => {
      if (e.alpha == null) return;
      got = true;
      push(360 - e.alpha + webScreenAngle(), true);
      if (typeof e.beta === 'number' && typeof e.gamma === 'number') {
        const bRad = (e.beta * Math.PI) / 180;
        const gRad = (e.gamma * Math.PI) / 180;
        const tiltMag = Math.hypot(bRad, gRad);
        updateTiltState(gRad / MAX_TILT_RAD, bRad / MAX_TILT_RAD, tiltMag > TOO_TILTED_RAD);
      }
    };
    const onIOS = (e: IOSOrientationEvent) => {
      if (typeof e.webkitCompassHeading !== 'number') return;
      got = true;
      setAccuracy(e.webkitCompassAccuracy != null && (e.webkitCompassAccuracy < 0 || e.webkitCompassAccuracy > 25) ? 0 : 3);
      push(e.webkitCompassHeading + webScreenAngle(), true);
    };
    window.addEventListener('deviceorientationabsolute', onAbs as EventListener);
    window.addEventListener('deviceorientation', onIOS as EventListener);
    const timer = setTimeout(() => {
      if (!got) setStatus('unsupported');
    }, 2500);
    cleanup.current = () => {
      clearTimeout(timer);
      window.removeEventListener('deviceorientationabsolute', onAbs as EventListener);
      window.removeEventListener('deviceorientation', onIOS as EventListener);
    };
  }, [push, updateTiltState]);

  const startNative = useCallback(async () => {
    setStatus('starting');
    let active = true;
    const subs: { remove: () => void }[] = [];

    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!active) return;
      if (perm.status !== 'granted') {
        setStatus('denied');
        return;
      }

      if (coords && declination.current == null) {
        declination.current = estimateDeclination(coords.lat, coords.lon);
      }

      // 1) Primary 60Hz hardware sensor fusion (`DeviceMotion` -> `TYPE_ROTATION_VECTOR` + `rotationRate`)
      try {
        const dmAvailable = await DeviceMotion.isAvailableAsync();
        if (active && dmAvailable) {
          DeviceMotion.setUpdateInterval(16);
          const dmSub = DeviceMotion.addListener((dm) => {
            if (dm.rotationRate) {
              const spd = Math.hypot(
                dm.rotationRate.alpha || 0,
                dm.rotationRate.beta || 0,
                dm.rotationRate.gamma || 0,
              );
              angularSpeedRef.current = spd;
              if (spd >= STILL_SPEED_DEG_S) {
                lastMoveAtRef.current = Date.now();
                stationaryStreakRef.current = 0;
              }
            }

            if (!dm.rotation || typeof dm.rotation.alpha !== 'number') return;
            dmActiveRef.current = true;
            const rawDm = norm360(magneticFromRotationAlpha(dm.rotation.alpha) + (dm.orientation || 0));
            dmRawRef.current = rawDm;

            if (typeof dm.rotation.beta === 'number' && typeof dm.rotation.gamma === 'number') {
              const tiltMag = Math.hypot(dm.rotation.beta, dm.rotation.gamma);
              updateTiltState(
                dm.rotation.gamma / MAX_TILT_RAD,
                dm.rotation.beta / MAX_TILT_RAD,
                tiltMag > TOO_TILTED_RAD,
              );
            }

            if (anchorDmRef.current != null && anchorTrueRef.current != null) {
              const fused = norm360(anchorTrueRef.current + shortestDelta(anchorDmRef.current, rawDm));
              push(fused, true);
            }
          });
          subs.push(dmSub);
        }
      } catch {}

      // 2) Accelerometer for tilt fallback + tilt-compensated magnetometer calculation
      try {
        const accAvailable = await Accelerometer.isAvailableAsync();
        if (active && accAvailable) {
          Accelerometer.setUpdateInterval(33);
          const accSign = Platform.OS === 'ios' ? -1 : 1;
          const accSub = Accelerometer.addListener(({ x, y, z }) => {
            const ax = x * accSign;
            const ay = y * accSign;
            const az = z * accSign;
            accelRef.current = { x: ax, y: ay, z: az };
            if (!dmActiveRef.current) {
              const aNorm = Math.hypot(ax, ay, az);
              if (aNorm > 0.1) {
                const tiltRad = Math.acos(clamp(az / aNorm, -1, 1));
                updateTiltState(
                  -(ax / aNorm) / Math.sin(MAX_TILT_RAD),
                  (ay / aNorm) / Math.sin(MAX_TILT_RAD),
                  tiltRad > TOO_TILTED_RAD,
                );
              }
            }
          });
          subs.push(accSub);
        }
      } catch {}

      // 3) Magnetometer (µT flux intensity + 30Hz tilt-compensated compass fallback)
      try {
        const magAvailable = await Magnetometer.isAvailableAsync();
        if (active && magAvailable) {
          Magnetometer.setUpdateInterval(33);
          const magSub = Magnetometer.addListener(({ x, y, z }) => {
            const ut = Math.round(Math.hypot(x, y, z) * 10) / 10;
            if (lastMagUtRef.current == null || Math.abs(ut - lastMagUtRef.current) >= 0.5) {
              lastMagUtRef.current = ut;
              setMagneticFieldUt(ut);
            }
            if (!dmActiveRef.current && accelRef.current) {
              const magAz = tiltCompensatedHeading(
                accelRef.current.x,
                accelRef.current.y,
                accelRef.current.z,
                x,
                y,
                z,
              );
              if (magAz != null) {
                const dec = declination.current ?? (coords ? estimateDeclination(coords.lat, coords.lon) : 0);
                push(norm360(magAz + dec), true);
              }
            }
          });
          subs.push(magSub);
        }
      } catch {}

      // 4) Native True-North compass anchor (`watchHeadingAsync`)
      const headingSub = await Location.watchHeadingAsync(
        (h) => {
          setAccuracy(h.accuracy);
          const d = declinationFrom(h.trueHeading, h.magHeading);
          if (d != null) {
            declination.current = d;
          }

          let trueH: number | null = null;
          if (h.trueHeading >= 0) {
            trueH = norm360(h.trueHeading);
          } else if (h.magHeading >= 0) {
            const dec = declination.current ?? (coords ? estimateDeclination(coords.lat, coords.lon) : 0);
            trueH = norm360(h.magHeading + dec);
          } else {
            setStatus('locating');
            return;
          }

          if (dmActiveRef.current && dmRawRef.current != null) {
            if (anchorDmRef.current == null || anchorTrueRef.current == null) {
              anchorDmRef.current = dmRawRef.current;
              anchorTrueRef.current = trueH;
              push(trueH, false);
            } else {
              const fusedNow = norm360(anchorTrueRef.current + shortestDelta(anchorDmRef.current, dmRawRef.current));
              const err = Math.abs(shortestDelta(fusedNow, trueH));
              // Avoid slowly nudging anchor while phone rests motionless on a table unless real big shift
              const isStill =
                angularSpeedRef.current != null &&
                angularSpeedRef.current < STILL_SPEED_DEG_S &&
                Date.now() - lastMoveAtRef.current > STILL_SETTLE_MS;
              if (err > 22) {
                anchorDmRef.current = dmRawRef.current;
                anchorTrueRef.current = trueH;
                push(trueH, false);
              } else if (!isStill || err > 2.5) {
                const blended = smoothAngle(fusedNow, trueH, 0.15);
                anchorDmRef.current = dmRawRef.current;
                anchorTrueRef.current = blended;
              }
            }
          } else if (!lastMagUtRef.current || !accelRef.current) {
            push(trueH, false);
          }
        },
        () => {
          setStatus('unsupported');
        },
      );
      if (active) subs.push(headingSub);
      else headingSub.remove();

      cleanup.current = () => {
        active = false;
        activeMotionSV.set(false);
        subs.forEach((s) => s.remove());
      };
    } catch {
      if (active) setStatus('unsupported');
    }
  }, [activeMotionSV, coords, push, updateTiltState]);

  const start = useCallback(() => {
    cleanup.current?.();
    activeMotionSV.set(false);
    smooth.current = null;
    continuousRef.current = null;
    sampleWindowRef.current = [];
    angularSpeedRef.current = null;
    stationaryStreakRef.current = 0;
    lastMoveAtRef.current = Date.now();
    dmActiveRef.current = false;
    dmRawRef.current = null;
    anchorDmRef.current = null;
    anchorTrueRef.current = null;
    accelRef.current = null;
    lastTextAtRef.current = 0;
    lastTextHeadingRef.current = null;
    if (Platform.OS === 'web') startWeb();
    else startNative();
  }, [activeMotionSV, startNative, startWeb]);

  useEffect(() => {
    if (!enabled || needsGesture()) return;
    const id = setTimeout(start, 0);
    return () => {
      clearTimeout(id);
      cleanup.current?.();
    };
  }, [enabled, start]);

  return {
    status,
    heading,
    headingContinuous,
    headingShared,
    tiltXShared,
    tiltYShared,
    isTooTilted,
    accuracy,
    magneticFieldUt,
    start,
  };
}
