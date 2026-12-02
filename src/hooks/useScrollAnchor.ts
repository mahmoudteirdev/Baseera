/**
 * Scroll-anchoring hook for ScrollView-based readers (books, encyclopedias, articles).
 * Captures the paragraph/block at the current reading line before a font-size change and
 * restores the exact scroll position once block layouts and contentSize settle.
 */
import { useCallback, useEffect, useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';

import {
  computeBlockAnchorScrollY,
  findBlockAnchor,
  type BlockAnchor,
  type BlockRect,
} from '@/features/reader/scrollAnchor';

export function useScrollAnchor(scrollRef: React.RefObject<React.ComponentRef<typeof ScrollView> | null>, viewAnchorOffset = 24) {
  const scrollYRef = useRef(0);
  const contentHRef = useRef(0);
  const viewportHRef = useRef(0);
  const containerTopRef = useRef(0);
  const rectsRef = useRef<Record<string, BlockRect>>({});

  const pendingAnchorRef = useRef<BlockAnchor | null>(null);
  const settleUntilRef = useRef(0);
  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const scheduleRestore = useCallback(() => {
    const anchor = pendingAnchorRef.current;
    if (!anchor || Date.now() > settleUntilRef.current) return;

    if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafRef.current);
    }

    const apply = () => {
      rafRef.current = null;
      const active = pendingAnchorRef.current;
      if (!active || contentHRef.current <= 0) return;
      const nextY = computeBlockAnchorScrollY({
        anchor: active,
        rects: rectsRef.current,
        contentHeight: contentHRef.current,
        viewportHeight: viewportHRef.current,
        containerTop: containerTopRef.current,
        viewAnchorOffset,
      });
      scrollYRef.current = nextY;
      scrollRef.current?.scrollTo({ y: nextY, animated: false });
    };

    if (typeof requestAnimationFrame === 'function') {
      rafRef.current = requestAnimationFrame(apply);
    } else {
      apply();
    }
  }, [scrollRef, viewAnchorOffset]);

  const captureAnchor = useCallback(() => {
    if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
    const anchor = findBlockAnchor({
      rects: rectsRef.current,
      scrollY: scrollYRef.current,
      contentHeight: contentHRef.current,
      viewportHeight: viewportHRef.current,
      containerTop: containerTopRef.current,
      viewAnchorOffset,
    });
    pendingAnchorRef.current = anchor;
    if (!anchor) return;
    settleUntilRef.current = Date.now() + 360;
    clearTimerRef.current = setTimeout(() => {
      pendingAnchorRef.current = null;
    }, 380);
  }, [viewAnchorOffset]);

  const resetBlocks = useCallback(() => {
    rectsRef.current = {};
    pendingAnchorRef.current = null;
  }, []);

  const registerBlock = useCallback(
    (key: string, y: number, height: number) => {
      rectsRef.current[key] = { y, height };
      if (pendingAnchorRef.current && Date.now() <= settleUntilRef.current) {
        scheduleRestore();
      }
    },
    [scheduleRestore],
  );

  const onContainerLayout = useCallback((y: number) => {
    containerTopRef.current = y;
  }, []);

  const handleScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    scrollYRef.current = contentOffset.y;
    if (contentSize?.height > 0) contentHRef.current = contentSize.height;
    if (layoutMeasurement?.height > 0) viewportHRef.current = layoutMeasurement.height;
  }, []);

  const handleContentSizeChange = useCallback(
    (_w: number, h: number) => {
      const prevH = contentHRef.current;
      contentHRef.current = h;
      if (pendingAnchorRef.current && h > 0 && Math.abs(h - prevH) > 2 && Date.now() <= settleUntilRef.current) {
        scheduleRestore();
      }
    },
    [scheduleRestore],
  );

  return {
    captureAnchor,
    resetBlocks,
    registerBlock,
    onContainerLayout,
    handleScroll,
    handleContentSizeChange,
  };
}
