/**
 * Where the user came from. Tabs keep separate stacks, so the navigator alone cannot take a back
 * link to a page in another tab; this keeps the visited pages in order for the in-app back links.
 */
import { useGlobalSearchParams, usePathname, useRouter, useSegments, type Href } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { BackHandler, Platform } from 'react-native';
import { create } from 'zustand';

export interface Stop {
  key: string;
  href: string;
  /** The tab that shows the page; null for pages above the tabs. */
  tab: string | null;
}

const TAB_ROOTS = ['/', '/academy', '/quran', '/library', '/account'];
/** Steps inside a flow (quiz, sign-in, intro): never a place to go back to. */
const TRANSIENT = /^\/(lesson|khushu|auth|admin|welcome|tawheed\/intro)(\/|$)/;

/** Pages that swap their own content (next surah, next lesson, next gate) count as one stop. */
export function stopKey(path: string): string {
  const p = path.split('?')[0].replace(/\/\([^)]*\)/g, '') || '/';
  return /^\/(reader|tawheed|academy\/lesson)\/[^/]+$/.test(p) ? p.slice(0, p.lastIndexOf('/')) + '/*' : p;
}

export function visit(trail: Stop[], stop: Stop): Stop[] {
  if (TRANSIENT.test(stop.key)) return trail;
  if (TAB_ROOTS.includes(stop.key)) return [stop];
  const seen = trail.findIndex((s) => s.key === stop.key);
  if (seen >= 0) return [...trail.slice(0, seen), stop];
  // A lesson is a step below its subject, so the subject never goes back to it.
  const last = trail[trail.length - 1];
  if (last?.key === '/academy/lesson/*' && stop.key.startsWith('/academy/subject/')) return [...trail.slice(0, -1), stop];
  return [...trail, stop];
}

/** Leaving `key` by a back link: it is no longer a place to return to. */
export function leave(trail: Stop[], key: string): Stop[] {
  const i = trail.findIndex((s) => s.key === key);
  return i < 0 ? trail : trail.slice(0, i);
}

/** The page before `key`; when `key` is not recorded (just opened, or closing), the latest page. */
export function originOf(trail: Stop[], key: string): Stop | undefined {
  const i = trail.findIndex((s) => s.key === key);
  return i < 0 ? trail[trail.length - 1] : trail[i - 1];
}

const useTrail = create<{ trail: Stop[] }>()(() => ({ trail: [] }));

/** On the web a refresh restarts the app; the trail is kept for the page it was on. */
const SAVED = 'baseerah.trail';
function restore(key: string): Stop[] {
  if (Platform.OS !== 'web') return [];
  try {
    const saved = JSON.parse(sessionStorage.getItem(SAVED) ?? '[]') as Stop[];
    return saved[saved.length - 1]?.key === key ? saved : [];
  } catch {
    return [];
  }
}
function save(trail: Stop[]) {
  if (Platform.OS !== 'web') return;
  try {
    sessionStorage.setItem(SAVED, JSON.stringify(trail));
  } catch {
    // Storage is blocked: a refresh then falls back to the parent page.
  }
}

/** Records every page change. Mounted once, in the root layout. */
export function useRecordTrail() {
  const pathname = usePathname();
  const segments = useSegments() as string[];
  const params = useGlobalSearchParams();
  const inPath = segments.filter((s) => s.startsWith('[')).map((s) => s.replace(/[[\].]/g, ''));
  const query = new URLSearchParams(Object.entries(params).filter(([k, v]) => !inPath.includes(k) && typeof v === 'string') as [string, string][]).toString();
  const href = query ? `${pathname}?${query}` : pathname;
  const tab = segments[0] === '(tabs)' ? (segments[1] ?? '(home)') : null;
  useEffect(() => {
    const key = stopKey(pathname);
    const { trail } = useTrail.getState();
    const next = visit(trail.length ? trail : restore(key), { key, href, tab });
    useTrail.setState({ trail: next });
    save(next);
  }, [pathname, href, tab]);
}

/** Back to the page the user came from, or to `parent` when there is none (a direct link). */
export function useBack(parent: Href, toParent = false): { back: () => void; isParent: boolean } {
  const router = useRouter();
  const pathname = usePathname();
  const [own] = useState(() => stopKey(pathname));
  const origin = useTrail((s) => (toParent ? undefined : originOf(s.trail, own)));
  const current = useTrail((s) => s.trail.find((x) => x.key === own));
  const isParent = !origin || origin.key === stopKey(typeof parent === 'string' ? parent : (parent.pathname ?? '/'));
  const back = () => {
    const href = isParent ? parent : (origin.href as Href);
    useTrail.setState((s) => ({ trail: leave(s.trail, own) }));
    // `dismissTo` cannot leave the current tab.
    if (origin?.tab && current?.tab && origin.tab !== current.tab) router.navigate(href);
    else router.dismissTo(href);
  };
  // Android's own back button does the same as the one on screen.
  const showing = stopKey(pathname) === own;
  const onHardwareBack = useEffectEvent(() => {
    back();
    return true;
  });
  useEffect(() => {
    if (!showing) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => onHardwareBack());
    return () => sub.remove();
  }, [showing]);
  return { back, isParent };
}
