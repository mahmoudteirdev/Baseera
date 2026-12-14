/**
 * Optional progress sync (HANDOFF §7 «مزامنة اختيارية»). Local state is the source of truth;
 * when the user is signed in and «مزامنة التقدم مع حسابي» is on, a debounced push stores the
 * syncable snapshot in Supabase and a pull on sign-in merges the remote copy (last write wins on
 * `updated_at`, plus union merges for monotonic data such as passed lessons).
 */
import type { Session } from '@supabase/supabase-js';
import { AppState as RNAppState } from 'react-native';

import { mergeQuranLogs } from '@/features/quran/log';
import { INITIAL_STATE, useApp, type AppState, type KhatmahRecord } from '@/state/app-store';
import { INITIAL_TAWHEED_STATE, mergeTawheedProgress, useTawheed, type TawheedProgress } from '@/state/tawheed-store';

import { flushPendingQuizzes } from './quizServer';
import { supabase } from './supabase';

/** Fields that follow the user across devices. Device-only data (location, downloads) stays local. */
const SYNC_KEYS = [
  'pname',
  'onboarded',
  'sv',
  'fs',
  'ls',
  'rt',
  'hc',
  'passed',
  'attempts',
  'mast',
  'pathDone',
  'srs',
  'planMin',
  'planDone',
  'prayed',
  'prayedAt',
  'sunanDone',
  'tasbeeh',
  'khatmah',
  'favDuas',
  'favNames',
  'quranLog',
  'adC',
  'fold',
  'lastRead',
  'quranBookmark',
  'starAyahs',
  'ayahNotes',
  'hifz',
  'coach',
  'notes',
  'savedQ',
  'queue',
  'bookFs',
  'lastBook',
  'certificates',
  'devices',
] as const satisfies readonly (keyof AppState)[];

type Snapshot = Pick<AppState, (typeof SYNC_KEYS)[number]>;
export type RemoteSnapshot = Snapshot & { tawheed?: TawheedProgress };

export function snapshot(s: AppState): Snapshot {
  const out = {} as Record<string, unknown>;
  SYNC_KEYS.forEach((k) => (out[k] = s[k]));
  return out as Snapshot;
}

export function tawheedSnapshot(): TawheedProgress {
  const tw = useTawheed.getState();
  return {
    unlockedGates: tw.unlockedGates,
    completedGates: tw.completedGates,
    quizScores: tw.quizScores,
    hasSeenIntro: tw.hasSeenIntro,
    completedAllAt: tw.completedAllAt,
  };
}

function unionStrings(a: string[] | undefined, b: string[] | undefined): string[] {
  return Array.from(new Set([...(a ?? []), ...(b ?? [])]));
}

function unionNumbers(a: number[] | undefined, b: number[] | undefined): number[] {
  return Array.from(new Set([...(a ?? []), ...(b ?? [])]));
}

/** Merge a remote snapshot into local state without losing user progress across devices. */
export function mergeSnapshots(local: Snapshot & { updatedAt: number }, remote: Partial<Snapshot>, remoteAt: number): Partial<AppState> {
  const newer = remoteAt > local.updatedAt;
  const base: Partial<AppState> = newer ? { ...remote } : {};
  // Passed lessons only ever grow: keep the union and the best score.
  const passed = { ...(remote.passed ?? {}) };
  for (const [k, v] of Object.entries(local.passed ?? {})) {
    const r = passed[k];
    passed[k] = r ? { pct: Math.max(r.pct, v.pct), at: Math.min(r.at, v.at) } : v;
  }
  base.passed = passed;

  // Daily logs & worship maps: keep every day recorded on either device (newer wins for shared keys).
  const newerSrc = newer ? remote : local;
  const olderSrc = newer ? local : remote;
  base.prayed = { ...(olderSrc.prayed ?? {}), ...(newerSrc.prayed ?? {}) };
  base.prayedAt = { ...(olderSrc.prayedAt ?? {}), ...(newerSrc.prayedAt ?? {}) };
  base.sunanDone = { ...(olderSrc.sunanDone ?? {}), ...(newerSrc.sunanDone ?? {}) };
  base.adC = { ...(olderSrc.adC ?? {}), ...(newerSrc.adC ?? {}) };
  base.quranLog = mergeQuranLogs(remote.quranLog ?? {}, local.quranLog ?? {});

  // Quran bookmarks & starred ayahs: preserve latest explicit bookmark and union starred ayahs.
  if (local.quranBookmark && remote.quranBookmark) {
    base.quranBookmark = remote.quranBookmark.at >= local.quranBookmark.at ? remote.quranBookmark : local.quranBookmark;
  } else if (remote.quranBookmark) {
    base.quranBookmark = remote.quranBookmark;
  } else if (local.quranBookmark) {
    base.quranBookmark = newer && local.quranBookmark.at <= remoteAt ? null : local.quranBookmark;
  }

  const starAyahs = { ...(remote.starAyahs ?? {}) };
  for (const [k, v] of Object.entries(local.starAyahs ?? {})) {
    const r = starAyahs[k];
    starAyahs[k] = r && r.at > v.at ? r : v;
  }
  base.starAyahs = starAyahs;

  const ayahNotes = { ...(remote.ayahNotes ?? {}) };
  for (const [k, v] of Object.entries(local.ayahNotes ?? {})) {
    const r = ayahNotes[k];
    ayahNotes[k] = r && r.at > v.at ? r : v;
  }
  base.ayahNotes = ayahNotes;

  // Tasbeeh: preserve highest lifetime count, max daily counts, and union of custom dhikr.
  const lt = local.tasbeeh ?? INITIAL_STATE.tasbeeh;
  const rt = remote.tasbeeh ?? INITIAL_STATE.tasbeeh;
  const mergedDaily: Record<string, number> = { ...(lt.daily ?? {}) };
  for (const [dKey, cnt] of Object.entries(rt.daily ?? {})) {
    mergedDaily[dKey] = Math.max(mergedDaily[dKey] ?? 0, cnt);
  }
  base.tasbeeh = {
    daily: mergedDaily,
    total: Math.max(lt.total ?? 0, rt.total ?? 0),
    customDhikr: unionStrings(lt.customDhikr, rt.customDhikr),
  };

  // Khatmah: deduplicate completed history and keep active plan from newer side (or whichever non-null).
  const lk = local.khatmah ?? INITIAL_STATE.khatmah;
  const rk = remote.khatmah ?? INITIAL_STATE.khatmah;
  const seenKhatmah = new Set<string>();
  const khatmahHistory: KhatmahRecord[] = [];
  for (const rec of [...(newer ? (rk.history ?? []) : (lk.history ?? [])), ...(newer ? (lk.history ?? []) : (rk.history ?? []))]) {
    if (!seenKhatmah.has(rec.id)) {
      seenKhatmah.add(rec.id);
      khatmahHistory.push(rec);
    }
  }
  base.khatmah = {
    active: (newer ? rk.active : lk.active) ?? lk.active ?? rk.active ?? null,
    history: khatmahHistory,
  };

  // Collections & favorites: union across devices.
  base.favDuas = unionStrings(local.favDuas, remote.favDuas);
  base.favNames = unionNumbers(local.favNames, remote.favNames);
  base.savedQ = unionStrings(local.savedQ, remote.savedQ);
  base.queue = unionStrings(local.queue, remote.queue);
  base.onboarded = !!(local.onboarded || remote.onboarded);

  // Notes: union by id, preferring whichever copy has the newer edit/update timestamp.
  const mergedNotes = new Map<string, (typeof local.notes)[number]>();
  for (const n of remote.notes ?? []) {
    mergedNotes.set(n.id, n);
  }
  for (const n of local.notes ?? []) {
    const prev = mergedNotes.get(n.id);
    if (!prev || (n.updatedAt ?? n.at) >= (prev.updatedAt ?? prev.at)) {
      mergedNotes.set(n.id, n);
    }
  }
  base.notes = Array.from(mergedNotes.values()).sort((a, b) => {
    const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
    if (pinDiff !== 0) return pinDiff;
    return (b.updatedAt ?? b.at) - (a.updatedAt ?? a.at);
  });
  // Devices: union by device id, keeping the newer lastActive
  const devices = { ...(remote.devices ?? {}) };
  for (const [id, dev] of Object.entries(local.devices ?? {})) {
    if (!devices[id] || dev.lastActive > devices[id].lastActive) {
      devices[id] = dev;
    }
  }
  base.devices = devices;
  return base;
}

let session: Session | null = null;

async function push() {
  if (!supabase || !session) return;
  const st = useApp.getState();
  if (!st.setting('sync')) return;
  // Never upload another account's data (it is replaced on the first pull for this account).
  if (st.owner !== session.user.id) return;
  const payload: RemoteSnapshot = { ...snapshot(st), tawheed: tawheedSnapshot() };
  await supabase.from('user_state').upsert({
    user_id: session.user.id,
    data: payload,
    updated_at: new Date(Math.max(st.updatedAt || 0, useTawheed.getState().updatedAt || 0) || Date.now()).toISOString(),
  });
  // The account's display name (shown in the console and on certificates) follows the name set in the app.
  const name = st.pname.trim().slice(0, 60);
  if (name && name !== DEFAULT_NAME && name !== pushedName) {
    const { error } = await supabase.from('profiles').update({ display_name: name }).eq('id', session.user.id);
    if (!error) pushedName = name;
  }
}

const DEFAULT_NAME = INITIAL_STATE.pname;
let pushedName: string | null = null;

/** Use the account's name on this device when the device still shows the default name. */
async function pullName(uid: string) {
  if (!supabase) return;
  const { data } = await supabase.from('profiles').select('display_name').eq('id', uid).maybeSingle();
  const remote = (data?.display_name as string | undefined)?.trim();
  const local = useApp.getState().pname.trim();
  if (remote && remote !== DEFAULT_NAME && (!local || local === DEFAULT_NAME)) {
    pushedName = remote;
    useApp.getState().set({ pname: remote });
  }
}

export async function pull() {
  if (!supabase || !session) return;
  const { data, error } = await supabase.from('user_state').select('data, updated_at').eq('user_id', session.user.id).maybeSingle();
  if (error) return;
  // Each account keeps its own progress and logs. Data left on this device by a different account is
  // not merged into this one: start from this account's own copy. Data from before any sign-in is
  // adopted by the first account that signs in.
  const uid = session.user.id;
  const owner = useApp.getState().owner;
  if (owner !== uid) {
    if (owner) {
      useApp.setState({ ...snapshot(INITIAL_STATE), updatedAt: 0 });
      useTawheed.setState({ ...INITIAL_TAWHEED_STATE });
    }
    useApp.setState({ owner: uid });
  }
  if (data) {
    const st = useApp.getState();
    const remoteData = data.data as RemoteSnapshot;
    useApp.setState(mergeSnapshots({ ...snapshot(st), updatedAt: st.updatedAt }, remoteData, Date.parse(data.updated_at)));
    if (remoteData.tawheed) {
      const mergedTw = mergeTawheedProgress(tawheedSnapshot(), remoteData.tawheed);
      useTawheed.setState(mergedTw);
    }
  }
  // After the merge, which may bring back the default name from an older snapshot.
  await pullName(uid).catch(() => {});
}

/** Starts listening; returns an unsubscribe function. No-op without a configured backend. */
export function startSync(): () => void {
  if (!supabase) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let dirty = false;
  const schedulePush = () => {
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(() => {
      dirty = false;
      push().catch(() => {});
    }, 1500);
  };
  supabase.auth.getSession().then(({ data }) => {
    session = data.session;
    if (session) pull().catch(() => {});
  });
  const { data: authSub } = supabase.auth.onAuthStateChange((event, s) => {
    session = s;
    if (event === 'SIGNED_IN') {
      pull().catch(() => {});
      flushPendingQuizzes().catch(() => {});
    }
  });
  let lastApp = useApp.getState().updatedAt;
  const unsubStore = useApp.subscribe((s) => {
    if (s.updatedAt === lastApp) return;
    lastApp = s.updatedAt;
    schedulePush();
  });
  let lastTw = useTawheed.getState().updatedAt;
  const unsubTawheed = useTawheed.subscribe((s) => {
    if (s.updatedAt === lastTw) return;
    lastTw = s.updatedAt;
    schedulePush();
  });
  const appStateSub = RNAppState?.addEventListener?.('change', (nextState) => {
    if (nextState !== 'active' && dirty) {
      clearTimeout(timer);
      dirty = false;
      push().catch(() => {});
    }
  });
  return () => {
    clearTimeout(timer);
    authSub.subscription.unsubscribe();
    unsubStore();
    unsubTawheed();
    appStateSub?.remove();
  };
}

export function currentSession(): Session | null {
  return session;
}
