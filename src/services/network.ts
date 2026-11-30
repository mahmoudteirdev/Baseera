import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

/** Live connectivity. `isInternetReachable` may be null while unknown — treat as online. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const unsub = NetInfo.addEventListener((s) => setOnline(s.isConnected !== false && s.isInternetReachable !== false));
    return unsub;
  }, []);
  return online;
}

export async function isOnline(): Promise<boolean> {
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
