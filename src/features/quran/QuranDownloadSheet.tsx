/** BottomSheet to download a full Surah or full Juz at High Quality by any chosen reciter. */
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';

import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { Press } from '@/components/core/Press';
import { ProgressBar } from '@/components/core/ProgressBar';
import { Txt } from '@/components/core/Txt';
import { Segmented } from '@/components/core/parts';
import { BottomSheet } from '@/components/overlays/BottomSheet';
import { getJuzAyahs, juzName, RECITERS, reciterName, surah, toArabicDigits } from '@/data/quran';
import { ICON } from '@/data/structural';
import {
  cancelActiveBatchDownload,
  useActiveBatchDownload,
} from '@/services/backgroundDownloadBridge';
import {
  cancelDownloadSignal,
  deleteDownload,
  DOWNLOAD_ERRORS,
  downloadErrorMessage,
  downloadedRecitersForSurah,
  downloadJuz,
  downloadsSupported,
  downloadSurah,
  estimateAudioDownloadMb,
  formatAyahRanges,
  juzDownloadId,
  surahDownloadId,
  type DownloadSignal,
} from '@/services/downloads';
import { useApp } from '@/state/app-store';
import { useUi } from '@/state/ui-store';
import { useTheme } from '@/theme/theme';

export type QuranDownloadTarget =
  | { kind: 'surah'; surah: number }
  | { kind: 'juz'; juz: number };

export interface QuranDownloadSheetProps {
  visible: boolean;
  target: QuranDownloadTarget | null;
  onClose: () => void;
  /** Optional alternate target (e.g. switch between current Surah and current Juz from Reader). */
  altTarget?: QuranDownloadTarget | null;
  onChangeTarget?: (next: QuranDownloadTarget) => void;
  /** Called if the user selects an already-downloaded reciter to listen with them. */
  onUseReciter?: (reciterId: string) => void;
}

export function QuranDownloadSheet({
  visible,
  target,
  onClose,
  altTarget,
  onChangeTarget,
  onUseReciter,
}: QuranDownloadSheetProps) {
  const { t, gc, r } = useTheme();
  const flash = useUi((s) => s.flash);
  const downloads = useApp((s) => s.downloads);
  const defaultReciter = useApp((s) => s.setting('reciter'));
  const setSetting = useApp((s) => s.setSetting);

  const [customReciter, setCustomReciter] = useState<string | null>(null);
  const pickedReciter = customReciter ?? defaultReciter;
  const [dlProgress, setDlProgress] = useState<{ done: number; total: number } | null>(null);
  const signalRef = useRef<DownloadSignal | null>(null);
  const activeJob = useActiveBatchDownload((s) => s.activeJob);

  const meta = useMemo(() => {
    if (!target) return null;
    if (target.kind === 'surah') {
      const s = surah(target.surah);
      return {
        title: `سورة ${s.name}`,
        ayahCount: s.ayas,
        dlIdFor: (recId: string) => surahDownloadId(recId, target.surah),
      };
    }
    const ayahs = getJuzAyahs(target.juz);
    return {
      title: juzName(target.juz),
      ayahCount: ayahs.length,
      dlIdFor: (recId: string) => juzDownloadId(recId, target.juz),
    };
  }, [target]);

  const estimatedMb = meta ? estimateAudioDownloadMb(pickedReciter, meta.ayahCount) : 0;

  const surahCovByReciter = useMemo(() => {
    const map = new Map<string, ReturnType<typeof downloadedRecitersForSurah>[number]>();
    if (target?.kind === 'surah') {
      for (const cov of downloadedRecitersForSurah(downloads, target.surah)) {
        map.set(cov.reciterId, cov);
      }
    }
    return map;
  }, [downloads, target]);

  const isExactDownloaded = (recId: string) =>
    meta ? downloads.some((d) => d.id === meta.dlIdFor(recId)) : false;

  const isFullyAvailable = (recId: string) => {
    if (isExactDownloaded(recId)) return true;
    const cov = surahCovByReciter.get(recId);
    return Boolean(cov?.complete);
  };

  const pickedFullyAvailable = isFullyAvailable(pickedReciter);
  const pickedPartialCov = !pickedFullyAvailable ? surahCovByReciter.get(pickedReciter) : undefined;
  const liveProgress = dlProgress ?? (activeJob ? { done: activeJob.done, total: activeJob.total } : null);
  const busy = liveProgress !== null;

  // Prevent screen sleep and Android background network throttling during large Juz downloads
  useEffect(() => {
    if (!busy || Platform.OS === 'web') return;
    activateKeepAwakeAsync('quran-download').catch(() => {});
    return () => {
      deactivateKeepAwake('quran-download').catch(() => {});
    };
  }, [busy]);

  const handleClose = () => {
    if (busy) {
      flash('يستمر التنزيل في الخلفية عبر شريط الإشعارات 📥');
    }
    setCustomReciter(null);
    onClose();
  };

  const startDownload = async () => {
    if (!target || !meta || busy) return;
    if (!downloadsSupported) {
      flash(DOWNLOAD_ERRORS.web);
      return;
    }
    const sig: DownloadSignal = { cancelled: false };
    signalRef.current = sig;
    setDlProgress({ done: 0, total: meta.ayahCount });
    const res =
      target.kind === 'surah'
        ? await downloadSurah(pickedReciter, target.surah, (done, total) => setDlProgress({ done, total }), sig)
        : await downloadJuz(pickedReciter, target.juz, (done, total) => setDlProgress({ done, total }), sig);
    signalRef.current = null;
    setDlProgress(null);
    if (res.ok) {
      flash(`تم تنزيل ${meta.title} بصوت ${reciterName(pickedReciter)} (جودة عالية ✓)`);
    } else if (res.error === 'network' && res.completed && res.completed > 0 && res.total) {
      const refNote = res.failedRef
        ? ` عند سورة ${surah(res.failedRef.s).name} (الآية ${toArabicDigits(res.failedRef.a)})`
        : '';
      flash(
        `انقطع الاتصال${refNote} — تم حفظ ${toArabicDigits(res.completed)} من ${toArabicDigits(res.total)} آية؛ اضغط تنزيل مجدداً للاستكمال.`,
      );
    } else {
      flash(downloadErrorMessage(res.error));
    }
  };

  const cancelDownload = () => {
    if (signalRef.current) {
      cancelDownloadSignal(signalRef.current);
    } else {
      cancelActiveBatchDownload();
    }
  };

  const handleDelete = (recId: string) => {
    if (!meta) return;
    deleteDownload(meta.dlIdFor(recId));
    flash(`أُزيل تنزيل ${meta.title} بصوت ${reciterName(recId)}`);
  };

  return (
    <BottomSheet visible={visible && !!target} onClose={handleClose} maxHeight={0.82} label="تنزيل للاستماع بلا اتصال" scrim="rgba(10,24,21,0.45)">
      {target && meta && (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt font="display" size={24} weight={700} accessibilityRole="header">
                تنزيل {meta.title}
              </Txt>
              <Txt size={13} color={t.muted}>
                {toArabicDigits(meta.ayahCount)} آية · جودة عالية · نحو {estimatedMb} MB
              </Txt>
            </View>
            <View style={{ backgroundColor: t.goldSoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 }}>
              <Txt size={12} weight={700} color={t.goldInk}>
                جودة عالية
              </Txt>
            </View>
          </View>

          {altTarget && onChangeTarget && !busy && (
            <Segmented
              options={[
                { value: 'surah', label: target.kind === 'surah' ? `السورة (${meta.title})` : `السورة (${surah(altTarget.kind === 'surah' ? altTarget.surah : 1).name})` },
                { value: 'juz', label: target.kind === 'juz' ? meta.title : juzName(altTarget.kind === 'juz' ? altTarget.juz : 1) },
              ]}
              value={target.kind}
              onChange={(k) => onChangeTarget(k === target.kind ? target : altTarget)}
              height={38}
              label="نطاق التنزيل"
            />
          )}

          <Txt size={14} weight={700} color={t.ink}>
            اختر صوت الشيخ للتنزيل:
          </Txt>

          <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>
            {RECITERS.map((rec) => {
              const selected = rec.id === pickedReciter;
              const exactDone = isExactDownloaded(rec.id);
              const surahCov = surahCovByReciter.get(rec.id);
              const fullyDone = exactDone || Boolean(surahCov?.complete);
              const partialDone = !fullyDone && Boolean(surahCov);
              return (
                <Press
                  key={rec.id}
                  disabled={busy}
                  onPress={() => setCustomReciter(rec.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  label={rec.name}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    paddingVertical: 11,
                    paddingHorizontal: 12,
                    borderRadius: r(14),
                    backgroundColor: selected ? t.soft : t.card,
                    borderWidth: selected ? 1.5 : 1,
                    borderColor: selected ? t.primary : t.line,
                  }}>
                  <View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      borderWidth: 2,
                      borderColor: selected ? t.primary : t.muted,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    {selected && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.primary }} />}
                  </View>
                  <View style={{ flex: 1, gap: 1 }}>
                    <Txt size={15} weight={selected ? 700 : 500} color={selected ? t.primary : t.ink}>
                      {rec.name}
                    </Txt>
                    {fullyDone && (
                      <Txt size={12} weight={600} color={t.goldInk}>
                        {!exactDone && surahCov?.juzList.length
                          ? `منزّل بالكامل ضمن ${juzName(surahCov.juzList[0])} ✓`
                          : 'منزّل للاستماع بدون نت ✓'}
                      </Txt>
                    )}
                    {partialDone && surahCov && (
                      <Txt size={12} weight={600} color={t.primary}>
                        {`منزّل الآيات ${formatAyahRanges(surahCov.ranges)} (ضمن ${surahCov.juzList.map(juzName).join('، ')})`}
                      </Txt>
                    )}
                  </View>
                  {exactDone && !busy && (
                    <Press
                      onPress={() => handleDelete(rec.id)}
                      label={`حذف تنزيل ${rec.name}`}
                      style={{
                        paddingHorizontal: 10,
                        height: 32,
                        borderRadius: r(10),
                        backgroundColor: t.errBg,
                        justifyContent: 'center',
                      }}>
                      <Txt size={12} weight={700} color={t.errInk}>
                        حذف
                      </Txt>
                    </Press>
                  )}
                </Press>
              );
            })}
          </ScrollView>

          {busy && liveProgress ? (
            <View style={{ gap: 10, backgroundColor: t.soft, borderRadius: r(16), padding: 14 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Txt size={14} weight={700} color={t.primary}>
                  {activeJob?.title ? `جارٍ تنزيل ${activeJob.title}...` : `جارٍ تنزيل ${meta.title}...`}
                </Txt>
                <Txt size={13} weight={600} color={t.muted}>
                  {toArabicDigits(liveProgress.done)} / {toArabicDigits(liveProgress.total)} آية
                </Txt>
              </View>
              <ProgressBar value={liveProgress.total ? (liveProgress.done / liveProgress.total) * 100 : 0} height={7} />
              <Txt size={11.5} color={t.muted} lh={1.6}>
                يستمر التنزيل في الخلفية عبر شريط الإشعارات حتى عند الخروج من التطبيق أو إغلاق النافذة.
              </Txt>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button variant="secondary" onPress={handleClose} style={{ flex: 1, borderColor: t.line }}>
                  <Txt size={13} weight={700} color={t.primary}>
                    متابعة في الخلفية 📥
                  </Txt>
                </Button>
                <Button variant="secondary" onPress={cancelDownload} style={{ flex: 1, borderColor: gc }}>
                  <Txt size={13} weight={700} color="#DC2626">
                    إلغاء التنزيل ✕
                  </Txt>
                </Button>
              </View>
            </View>
          ) : pickedFullyAvailable ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                onPress={() => {
                  setSetting('reciter', pickedReciter);
                  onUseReciter?.(pickedReciter);
                  flash(`تم اختيار وتشغيل ${reciterName(pickedReciter)}`);
                  onClose();
                }}
                style={{ flex: 1 }}>
                <Txt size={15} weight={700} color={t.btnText}>
                  تشغيل بصوت {reciterName(pickedReciter)}
                </Txt>
              </Button>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {pickedPartialCov && (
                <Button
                  variant="secondary"
                  onPress={() => {
                    setSetting('reciter', pickedReciter);
                    onUseReciter?.(pickedReciter);
                    flash(`تشغيل الجزء المنزّل بصوت ${reciterName(pickedReciter)}`);
                    onClose();
                  }}>
                  <Txt size={14} weight={700} color={t.primary}>
                    تشغيل المتاح أوفلاين ({formatAyahRanges(pickedPartialCov.ranges)})
                  </Txt>
                </Button>
              )}
              <Button onPress={startDownload}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Icon d={ICON.download} size={18} color={t.btnText} sw={2.2} />
                  <Txt size={15} weight={700} color={t.btnText}>
                    {pickedPartialCov ? `تنزيل باقي السورة بصوت ${reciterName(pickedReciter)}` : `تنزيل بصوت ${reciterName(pickedReciter)}`}
                  </Txt>
                </View>
              </Button>
            </View>
          )}
        </View>
      )}
    </BottomSheet>
  );
}
