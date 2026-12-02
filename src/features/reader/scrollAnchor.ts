/**
 * Pure scroll-anchoring math for font/layout resizing in both virtualized lists (Quran reader)
 * and continuous block-based scroll views (Books & Encyclopedias).
 */

export interface ListAnchor {
  fullIndex: number;
  key: string | number;
  subFrac: number;
}

export interface BlockRect {
  y: number;
  height: number;
}

export interface BlockAnchor {
  key: string;
  withinFrac: number;
  fallbackRatio: number;
}

/**
 * Identify the item and vertical sub-fraction currently aligned with the top reading line.
 * Works identically for Mushaf pages and split ayah cards using measured item heights.
 */
export function resolveListAnchor<T>(params: {
  items: T[];
  windowStart: number;
  getKey: (item: T, fullIndex: number) => string | number;
  heights: Record<string | number, number>;
  scrollY: number;
  topPad: number;
  itemGap: number;
  fallbackHeight: number;
  viewAnchorOffset?: number;
}): ListAnchor | null {
  const { items, windowStart, getKey, heights, scrollY, topPad, itemGap, fallbackHeight, viewAnchorOffset = 28 } = params;
  if (!items.length) return null;

  const anchorY = Math.max(topPad, scrollY + viewAnchorOffset);
  let y = topPad;

  for (let i = 0; i < items.length; i++) {
    const fullIndex = windowStart + i;
    const key = getKey(items[i], fullIndex);
    const rawH = heights[key];
    const h = rawH && rawH > 0 ? rawH : fallbackHeight;
    const itemTop = y;
    const itemBottom = itemTop + h;

    if (anchorY <= itemBottom + itemGap * 0.5 || i === items.length - 1) {
      const subFrac = h > 0 ? Math.min(0.96, Math.max(0, (anchorY - itemTop) / h)) : 0;
      return { fullIndex, key, subFrac };
    }
    y = itemBottom + itemGap;
  }

  return null;
}

/**
 * Compute the exact pixel scroll offset for a previously anchored list item once it
 * and every rendered item before it have reported fresh measured heights.
 */
export function computeListAnchorOffset<T>(params: {
  items: T[];
  windowStart: number;
  getKey: (item: T, fullIndex: number) => string | number;
  heights: Record<string | number, number>;
  targetFullIndex: number;
  subFrac: number;
  topPad: number;
  itemGap: number;
  viewAnchorOffset?: number;
}): number | null {
  const { items, windowStart, getKey, heights, targetFullIndex, subFrac, topPad, itemGap, viewAnchorOffset = 28 } = params;
  const localIdx = targetFullIndex - windowStart;
  if (localIdx < 0 || localIdx >= items.length) return null;

  let y = topPad;
  for (let i = 0; i < localIdx; i++) {
    const key = getKey(items[i], windowStart + i);
    const h = heights[key];
    if (!h || h <= 0) return null;
    y += h + itemGap;
  }

  const targetKey = getKey(items[localIdx], targetFullIndex);
  const targetH = heights[targetKey];
  if (!targetH || targetH <= 0) return null;

  const raw = y + subFrac * targetH - (subFrac > 0.03 ? viewAnchorOffset : 6);
  return Math.max(0, Math.round(raw));
}

/**
 * Find the rendered paragraph/block currently crossing the upper reading zone of a ScrollView.
 */
export function findBlockAnchor(params: {
  rects: Record<string, BlockRect>;
  scrollY: number;
  contentHeight: number;
  viewportHeight: number;
  containerTop?: number;
  viewAnchorOffset?: number;
}): BlockAnchor | null {
  const { rects, scrollY, contentHeight, viewportHeight, containerTop = 0, viewAnchorOffset = 24 } = params;
  if (scrollY <= 12) return null;

  const maxScroll = Math.max(1, contentHeight - viewportHeight);
  const fallbackRatio = Math.min(1, Math.max(0, scrollY / maxScroll));
  const entries = Object.entries(rects).sort((a, b) => a[1].y - b[1].y);

  if (!entries.length) {
    return { key: '', withinFrac: 0, fallbackRatio };
  }

  const targetY = Math.max(0, scrollY - containerTop + viewAnchorOffset);
  for (let i = 0; i < entries.length; i++) {
    const [key, rect] = entries[i];
    if (rect.y + rect.height >= targetY || i === entries.length - 1) {
      const withinFrac = rect.height > 0 ? Math.min(0.96, Math.max(0, (targetY - rect.y) / rect.height)) : 0;
      return { key, withinFrac, fallbackRatio };
    }
  }

  return { key: '', withinFrac: 0, fallbackRatio };
}

/**
 * Resolve the target ScrollView `y` offset after font/layout reflow using either the
 * re-measured anchored block or the proportional fallback ratio.
 */
export function computeBlockAnchorScrollY(params: {
  anchor: BlockAnchor;
  rects: Record<string, BlockRect>;
  contentHeight: number;
  viewportHeight: number;
  containerTop?: number;
  viewAnchorOffset?: number;
}): number {
  const { anchor, rects, contentHeight, viewportHeight, containerTop = 0, viewAnchorOffset = 24 } = params;
  const maxScroll = Math.max(0, contentHeight - viewportHeight);

  const rect = anchor.key ? rects[anchor.key] : undefined;
  if (rect && rect.height > 0 && contentHeight > 0) {
    const raw = containerTop + rect.y + anchor.withinFrac * rect.height - viewAnchorOffset;
    return Math.min(maxScroll, Math.max(0, Math.round(raw)));
  }

  return Math.min(maxScroll, Math.max(0, Math.round(anchor.fallbackRatio * maxScroll)));
}
