/**
 * محرك حالة بوابات التوحيد واليقين — Tawheed & Sunnah Gateways Store
 * يوثق تقدم المستخدم عبر بوابات التوحيد السبع واجتياز اختبارات التثبيت وبراهين النجاة
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { safeStorage } from './storage';

export interface TawheedState {
  /** البوابات المفتوحة (البوابة الأولى مفتوحة تلقائياً) */
  unlockedGates: Record<string, boolean>;
  /** البوابات التي تم اجتياز اختبارها بنجاح */
  completedGates: Record<string, boolean>;
  /** درجات اختبارات التثبيت لكل بوابة (النسبة المئوية 0-100) */
  quizScores: Record<string, number>;
  /** هل رأى المستخدم العرض التقديمي للبوابات */
  hasSeenIntro: boolean;
  /** تاريخ الحصول على وسام التوحيد النهائي (إتمام جميع البوابات) */
  completedAllAt: number | null;
  /** طابع آخر تحديث محلي للمزامنة */
  updatedAt: number;

  // الإجراءات
  unlockGate: (gateId: string) => void;
  completeGate: (gateId: string, score: number, nextGateId?: string) => void;
  setHasSeenIntro: (seen: boolean) => void;
  resetTawheedProgress: () => void;
}

export type TawheedProgress = Pick<
  TawheedState,
  'unlockedGates' | 'completedGates' | 'quizScores' | 'hasSeenIntro' | 'completedAllAt'
>;

export const INITIAL_TAWHEED_STATE: TawheedProgress & { updatedAt: number } = {
  unlockedGates: { 'gate-1-tawheed-types': true },
  completedGates: {},
  quizScores: {},
  hasSeenIntro: false,
  completedAllAt: null,
  updatedAt: 0,
};

/** Merge local and remote Tawheed gateway progress monotonically without losing unlocked or passed gates. */
export function mergeTawheedProgress(
  local: TawheedProgress,
  remote?: Partial<TawheedProgress> | null,
): TawheedProgress {
  if (!remote) return { ...local };
  const unlockedGates = { ...INITIAL_TAWHEED_STATE.unlockedGates, ...local.unlockedGates, ...(remote.unlockedGates ?? {}) };
  const completedGates = { ...local.completedGates, ...(remote.completedGates ?? {}) };
  const quizScores = { ...local.quizScores };
  for (const [k, score] of Object.entries(remote.quizScores ?? {})) {
    quizScores[k] = Math.max(quizScores[k] ?? 0, score);
  }
  const hasSeenIntro = !!(local.hasSeenIntro || remote.hasSeenIntro);
  const completedAllAt =
    local.completedAllAt && remote.completedAllAt
      ? Math.min(local.completedAllAt, remote.completedAllAt)
      : (local.completedAllAt ?? remote.completedAllAt ?? null);
  return { unlockedGates, completedGates, quizScores, hasSeenIntro, completedAllAt };
}

export const useTawheed = create<TawheedState>()(
  persist(
    (set, get) => ({
      ...INITIAL_TAWHEED_STATE,

      unlockGate: (gateId) => {
        set({
          unlockedGates: {
            ...get().unlockedGates,
            [gateId]: true,
          },
          updatedAt: Date.now(),
        });
      },

      completeGate: (gateId, score, nextGateId) => {
        const nextUnlocked = { ...get().unlockedGates };
        if (nextGateId) {
          nextUnlocked[nextGateId] = true;
        }

        const nextCompleted = {
          ...get().completedGates,
          [gateId]: true,
        };

        const totalCompleted = Object.keys(nextCompleted).length;
        const completedAll = totalCompleted >= 7;

        set({
          completedGates: nextCompleted,
          unlockedGates: nextUnlocked,
          quizScores: {
            ...get().quizScores,
            [gateId]: Math.max(get().quizScores[gateId] ?? 0, score),
          },
          completedAllAt: completedAll ? (get().completedAllAt ?? Date.now()) : null,
          updatedAt: Date.now(),
        });
      },

      setHasSeenIntro: (seen) => set({ hasSeenIntro: seen, updatedAt: Date.now() }),

      resetTawheedProgress: () => set({ ...INITIAL_TAWHEED_STATE, updatedAt: Date.now() }),
    }),
    {
      name: 'baseerah.tawheed.v1',
      storage: createJSONStorage(() => safeStorage),
    },
  ),
);
