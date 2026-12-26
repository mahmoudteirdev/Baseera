/** «إعادة ضبط التقدم», «حذف حسابي وبياناتي» and the quiz reminder that must outlive a reschedule. */
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(async () => [{ identifier: 'quiz-retry:AQ-01' }, { identifier: 'daily' }]),
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
}));
jest.mock('@/data/quran', () => ({ surah: () => ({ name: '' }) }));
jest.mock('@/services/downloads', () => ({ deleteDownload: jest.fn(), downloadsSupported: true }));

import * as Notifications from 'expo-notifications';

import { deleteDownload } from '@/services/downloads';
import { wipeLocal } from '@/services/export';
import { rescheduleAll } from '@/services/notifications';
import { useApp } from '@/state/app-store';
import { useTawheed } from '@/state/tawheed-store';

const allOff = { prayNotif: false, adhkarRem: false, quranRem: false, dailyRem: false, nSeason: false };

it('reset clears learning progress and keeps the worship logs', () => {
  const logs = { prayed: { d: { الفجر: true } }, quranLog: { d: 3 }, adC: { x: 2 } } as never;
  useApp.setState({ passed: { 'AQ-01': { pct: 90, at: 1 } }, ...(logs as object) });
  useApp.getState().resetProgress();
  expect(useApp.getState().passed).toEqual({});
  expect(useApp.getState()).toMatchObject(logs);
});

it('deleting my data also clears tawheed progress, reading positions, saved terms and downloaded files', async () => {
  useApp.setState({ downloads: [{ id: 'b:x', name: 'x', kind: 'كتاب', mb: 1, at: 1 }] });
  useTawheed.getState().completeGate('gate-1-tawheed-types', 100);
  await AsyncStorage.multiSet([
    ['baseerah_encyclopedia_pos_bidayah', '{}'],
    ['@baseera:term_bookmarks', '["t"]'],
    ['baseerah-content', 'public'],
  ]);
  await wipeLocal();
  expect(deleteDownload).toHaveBeenCalledWith('b:x');
  expect(useTawheed.getState().completedGates).toEqual({});
  const keys = await AsyncStorage.getAllKeys();
  expect(keys).toContain('baseerah-content');
  expect(keys.filter((k) => /pos_|bookmarks/.test(k))).toEqual([]);
});

it('rescheduling keeps the quiz reminder unless its setting is off', async () => {
  const cancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;
  useApp.setState({ sv: allOff });
  await rescheduleAll();
  expect(cancel.mock.calls).toEqual([['daily']]);
  cancel.mockClear();
  useApp.setState({ sv: { ...allOff, nQuiz: false } });
  await rescheduleAll();
  expect(cancel.mock.calls).toEqual([['quiz-retry:AQ-01'], ['daily']]);
});
