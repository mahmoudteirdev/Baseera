import { updatePrayerWidget } from '@/widgets/updateWidget';
import * as Notifications from 'expo-notifications';
import { type Href, router } from 'expo-router';
/** Long-lived background work started once by the root layout (yields initial UI frame). */
import NetInfo from '@react-native-community/netinfo';
import { useEffect } from 'react';

import { AppState } from 'react-native';

import { loadRemoteConfig } from '@/state/config-store';
import { useContent } from '@/state/content-store';

import { flushPendingQuizzes } from './quizServer';
import { flushReports } from './reports';
import { startSync } from './sync';
import { useNotificationScheduling } from './notifications';

const RESUME_REFRESH_COOLDOWN_MS = 5 * 60_000;

export function useBackgroundServices() {
  useEffect(() => {
    let lastRefreshAt = 0;
    const refresh = (force = false) => {
      const now = Date.now();
      if (!force && now - lastRefreshAt < RESUME_REFRESH_COOLDOWN_MS) return;
      lastRefreshAt = now;
      useContent.getState().refresh().catch(() => {});
      updatePrayerWidget();
    };

    const stopSync = startSync();
    // Yield initial frame render before firing background network & storage work.
    const initialTimer = setTimeout(() => {
      flushReports().catch(() => {});
      flushPendingQuizzes().catch(() => {});
      loadRemoteConfig().catch(() => {});
      refresh(true);
    }, 350);

    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh(false);
    });
    const unsub = NetInfo.addEventListener((s) => {
      if (s.isConnected) {
        flushReports().catch(() => {});
        flushPendingQuizzes().catch(() => {});
        refresh(false);
      }
    });
    const notifSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const url = response.notification.request.content.data?.url;
      if (typeof url === 'string' && url.startsWith('/')) {
        router.push(url as Href);
      }
    });
    return () => {
      clearTimeout(initialTimer);
      appState.remove();
      unsub();
      stopSync();
      notifSub.remove();
    };
  }, []);
  useNotificationScheduling();
}
