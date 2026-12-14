/** Share a rendered card as an image (native) or text/clipboard across mobile and web. */
import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import { Platform, Share, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    if (nav?.clipboard?.writeText) {
      try {
        await nav.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
  return false;
}

export async function shareText(
  message: string,
  title?: string,
): Promise<'shared' | 'copied' | 'unavailable'> {
  if (Platform.OS === 'web') {
    const nav =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & { share?: (d: ShareData) => Promise<void> })
        : null;
    if (nav?.share) {
      try {
        await nav.share({ text: message, ...(title ? { title } : null) });
        return 'shared';
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return 'unavailable';
      }
    }
    if (await copyTextToClipboard(message)) {
      return 'copied';
    }
    return 'unavailable';
  }
  try {
    await Share.share({ message, ...(title ? { title } : null) });
    return 'shared';
  } catch {
    return 'unavailable';
  }
}

export async function shareCard(ref: RefObject<ComponentRef<typeof View> | null>, text: string): Promise<'shared' | 'copied' | 'unavailable'> {
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: ShareData) => Promise<void> }) : null;
    if (nav?.share) {
      try {
        await nav.share({ text });
        return 'shared';
      } catch {
        return 'unavailable';
      }
    }
    if (nav?.clipboard) {
      await nav.clipboard.writeText(text);
      return 'copied';
    }
    return 'unavailable';
  }
  if (!ref.current || !(await Sharing.isAvailableAsync())) return 'unavailable';
  const uri = await captureRef(ref as never, { format: 'png', quality: 1, result: 'tmpfile' });
  await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'مشاركة القول' });
  return 'shared';
}
