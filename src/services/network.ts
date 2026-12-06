import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

function webNavigatorOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

/** Live connectivity. On web uses browser navigator.onLine (avoiding false NetInfo CORS offline banners). */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (Platform.OS === 'web' ? webNavigatorOnline() : true));
  useEffect(() => {
    if (Platform.OS === 'web') {
      const sync = () => setOnline(webNavigatorOnline());
      sync();
      if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
      window.addEventListener('online', sync);
      window.addEventListener('offline', sync);
      return () => {
        window.removeEventListener('online', sync);
        window.removeEventListener('offline', sync);
      };
    }
    const unsub = NetInfo.addEventListener((s) => setOnline(s.isConnected !== false && s.isInternetReachable !== false));
    return unsub;
  }, []);
  return online;
}

export async function isOnline(): Promise<boolean> {
  if (Platform.OS === 'web') return webNavigatorOnline();
  const s = await NetInfo.fetch();
  return s.isConnected !== false && s.isInternetReachable !== false;
}

export async function isOnWifi(): Promise<boolean> {
  const s = await NetInfo.fetch();
  return s.type === 'wifi' || s.type === 'ethernet';
}

const OFFLINE_CAPABLE_PREFIXES = [
  '/quran',
  '/reader',
  '/coach',
  '/tasbeeh',
  '/hijri',
  '/sunan',
  '/duas',
  '/names',
  '/prayer',
  '/tawheed',
  '/guide',
];

/** True for screens whose core experience works 100% offline with bundled data. */
export function isOfflineCapableRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return OFFLINE_CAPABLE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'));
}
