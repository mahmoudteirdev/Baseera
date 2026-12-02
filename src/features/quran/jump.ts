/** Pure helpers for computing target FlatList indices and progressive scroll offsets inside the Quran reader. */

/** Resolve the FlatList item index for an ayah in either Mushaf page mode or ayah-card mode. */
export function targetListIndexForAyah(params: {
  ayah: number;
  isPageMode: boolean;
  pageSegments: { startAyah: number; endAyah: number }[];
  totalAyahs: number;
}): number {
  const { ayah, isPageMode, pageSegments, totalAyahs } = params;
  if (!Number.isFinite(ayah) || ayah < 1) return -1;
  if (isPageMode) {
    return pageSegments.findIndex((p) => ayah >= p.startAyah && ayah <= p.endAyah);
  }
  if (totalAyahs <= 0) return -1;
  return Math.min(Math.max(0, Math.floor(ayah) - 1), totalAyahs - 1);
}

/** Estimate the FlatList pixel offset needed to materialize an unmeasured target index during scrollToIndex fallback. */
export function nextScrollOffsetEstimate(params: {
  index: number;
  averageItemLength: number;
  highestMeasuredFrameIndex: number;
  isPageMode: boolean;
  previousOffset: number;
}): number {
  const { index, averageItemLength, highestMeasuredFrameIndex, isPageMode, previousOffset } = params;
  const estAvg = averageItemLength > 0 ? averageItemLength : isPageMode ? 620 : 120;
  const direct = Math.max(0, estAvg * index);
  if (highestMeasuredFrameIndex < index && direct <= previousOffset + 12) {
    return previousOffset + estAvg * Math.max(4, index - highestMeasuredFrameIndex);
  }
  return direct;
}

/**
 * Determine whether the Mushaf page reader should scroll to follow recitation.
 * Returns the new page index only when recitation actually crosses onto a different page,
 * preventing mid-page jumps back to the top of the same page on later ayahs.
 */
export function nextFollowedPageIndex(params: {
  nowAyah: number | null;
  playing: boolean;
  pageSegments: { startAyah: number; endAyah: number }[];
  lastFollowedPage: number | null;
}): number | null {
  const { nowAyah, playing, pageSegments, lastFollowedPage } = params;
  if (!nowAyah || !playing) return null;
  const pageIdx = pageSegments.findIndex((p) => nowAyah >= p.startAyah && nowAyah <= p.endAyah);
  if (pageIdx < 0 || pageIdx === lastFollowedPage) return null;
  return pageIdx;
}

/**
 * Compute the starting slice index when opening/jumping to a target item index.
 * Deep targets (`targetIdx > 2`) anchor directly at `targetIdx` so index 0 renders immediately
 * with zero flash of the surah beginning and zero scrollToIndex retry freeze.
 */
export function computeWindowStart(targetIdx: number): number {
  if (!Number.isFinite(targetIdx) || targetIdx <= 2) return 0;
  return Math.floor(targetIdx);
}

/** Expand an anchored slice backwards by `step` items (clamped to 0). */
export function expandWindowBackwards(currentStart: number, step: number): number {
  if (currentStart <= 0) return 0;
  return Math.max(0, currentStart - Math.max(1, step));
}

/**
 * Estimate the vertical fraction (`0..0.92`) of `targetAyah` inside its Mushaf page segment
 * weighted by Arabic character lengths so deep-linking jumps directly to that ayah within tall pages.
 */
export function ayahFractionInSegment(
  ayahs: string[],
  segment: { startAyah: number; endAyah: number; hasBasmala?: boolean },
  targetAyah: number,
): number {
  if (targetAyah <= segment.startAyah || segment.endAyah <= segment.startAyah) return 0;
  const headerWeight = segment.hasBasmala ? 140 : 40;
  let before = 0;
  let total = 0;
  const end = Math.min(segment.endAyah, ayahs.length);
  for (let a = segment.startAyah; a <= end; a++) {
    const len = (ayahs[a - 1]?.length ?? 40) + 8;
    if (a < targetAyah) before += len;
    total += len;
  }
  if (total <= 0) return 0;
  return Math.min(0.92, Math.max(0, (headerWeight + before) / (headerWeight + total)));
}
