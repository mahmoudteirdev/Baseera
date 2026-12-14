/**
 * Rich card for Starred Ayahs («الآيات المحفوظة بنجمة ★»): renders the full Quranic text,
 * Juz & page location, attached personal/curated note, unstar toggle, share & Notebook save.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { Card } from '@/components/core/Card';
import { NotebookSaveButton } from '@/components/core/NotebookSaveButton';
import { Pill } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { surah } from '@/data/quran/catalog';
import { displayAyahText, getPageForAyah, juzName, QURAN_PAGES, toArabicDigits } from '@/data/quran/pages';
import { getNotesForAyah, getQuranNoteTheme } from '@/data/quranNotesData';
import { useApp } from '@/state/app-store';
import { useUi } from '@/state/ui-store';
import { useTheme } from '@/theme/theme';

export interface StarredAyahCardProps {
  surahNum: number;
  ayahNum: number;
  rawText?: string;
  onOpenReader: (surahNum: number, ayahNum: number) => void;
}

export function StarredAyahCard({ surahNum, ayahNum, rawText, onOpenReader }: StarredAyahCardProps) {
  const { t, gc, r, dark } = useTheme();
  const flash = useUi((s) => s.flash);
  const toggleStarAyah = useApp((s) => s.toggleStarAyah);
  const ayahNotes = useApp((s) => s.ayahNotes);
  const rt = useApp((s) => s.rt);
  const sepia = rt === 'sepia' && !dark;
  const [expanded, setExpanded] = useState(false);

  const sMeta = surah(surahNum);
  const page = getPageForAyah(surahNum, ayahNum);
  const juz = QURAN_PAGES[page - 1]?.j ?? 1;
  const ayahText = rawText ? displayAyahText(surahNum, ayahNum, rawText) : '';
  const isLong = ayahText.length > 220;

  const userNote = ayahNotes[`${surahNum}:${ayahNum}`];
  const curated = getNotesForAyah(surahNum, ayahNum)[0];
  const noteKind = userNote?.color ?? curated?.kind ?? null;
  const noteTheme = noteKind ? getQuranNoteTheme(noteKind, dark, sepia) : null;
  const noteSummary = userNote?.text?.trim() || curated?.summary || null;

  const formattedForNotebook = ayahText
    ? `﴿${ayahText}﴾\n\n— سورة ${sMeta.name} · الآية ${ayahNum} (${juzName(juz)} · ص ${page})`
    : `سورة ${sMeta.name} · الآية ${ayahNum} (${juzName(juz)} · ص ${page})`;

  return (
    <Card
      variant="app"
      radius={18}
      pad={14}
      style={{
        gap: 10,
        borderWidth: 1,
        borderColor: t.line,
      }}>
      {/* Header: Surah · Ayah + Page/Juz + Unstar */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0, flexWrap: 'wrap' }}>
          <Txt size={17} color={gc}>
            ★
          </Txt>
          <Txt font="display" size={18} weight={700} color={t.ink}>
            سورة {sMeta.name} · الآية {toArabicDigits(ayahNum)}
          </Txt>
          <Pill label={`${juzName(juz)} · ص ${toArabicDigits(page)}`} bg={t.soft} fg={t.primary} size={11} />
        </View>

        <Press
          onPress={() => {
            toggleStarAyah(surahNum, ayahNum);
            flash(`أُزيلت سورة ${sMeta.name} (آية ${toArabicDigits(ayahNum)}) من النجمة`);
          }}
          accessibilityRole="button"
          label={`إزالة نجمة سورة ${sMeta.name} الآية ${ayahNum}`}
          style={{
            paddingHorizontal: 10,
            minHeight: 30,
            borderRadius: 99,
            backgroundColor: t.goldSoft,
            borderWidth: 1,
            borderColor: gc,
            justifyContent: 'center',
          }}>
          <Txt size={11.5} weight={700} color={t.goldInk}>
            ★ إزالة
          </Txt>
        </Press>
      </View>

      {/* Full Ayah Text */}
      <Press
        onPress={() => onOpenReader(surahNum, ayahNum)}
        label={`فتح سورة ${sMeta.name} الآية ${ayahNum} في المصحف`}
        style={{ gap: 6 }}>
        {ayahText ? (
          <Txt font="quran" size={21} lh={2.05} color={t.ink} numberOfLines={isLong && !expanded ? 4 : undefined}>
            ﴿{ayahText}﴾
          </Txt>
        ) : (
          <Txt size={13.5} color={t.muted}>
            جارٍ تحميل نص الآية الكريمة...
          </Txt>
        )}
      </Press>

      {isLong && (
        <Press
          onPress={() => setExpanded((v) => !v)}
          label={expanded ? 'طي نص الآية' : 'عرض الآية كاملة'}
          style={{ alignSelf: 'flex-start' }}>
          <Txt size={12.5} weight={700} color={t.primary}>
            {expanded ? 'عرض أقل ▲' : 'عرض الآية كاملة ▾'}
          </Txt>
        </Press>
      )}

      {/* Personal / Curated Benefit Snippet if attached */}
      {noteSummary && (
        <View
          style={{
            backgroundColor: noteTheme?.bg ?? t.soft,
            borderRadius: r(12),
            paddingHorizontal: 11,
            paddingVertical: 8,
            borderRightWidth: 3,
            borderRightColor: noteTheme?.accent ?? t.primary,
            gap: 2,
          }}>
          <Txt size={11} weight={700} color={noteTheme?.accent ?? t.primary}>
            {userNote?.text ? '✎ ملاحظتي على الآية:' : `💡 ${curated?.title ?? 'فائدة علمية'}:`}
          </Txt>
          <Txt size={13} lh={1.7} color={t.body} numberOfLines={3}>
            {noteSummary}
          </Txt>
        </View>
      )}

      {/* Action Footer */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderTopWidth: 1,
          borderColor: t.line,
          paddingTop: 10,
          gap: 8,
          flexWrap: 'wrap',
        }}>
        <NotebookSaveButton compact share category="قرآن" noteText={formattedForNotebook} itemLabel="الآية" />

        <Press
          onPress={() => onOpenReader(surahNum, ayahNum)}
          accessibilityRole="button"
          label={`قراءة وتفسير سورة ${sMeta.name} آية ${ayahNum}`}
          style={{
            minHeight: 34,
            paddingHorizontal: 12,
            borderRadius: r(10),
            backgroundColor: t.soft,
            borderWidth: 1,
            borderColor: t.line,
            justifyContent: 'center',
          }}>
          <Txt size={12.5} weight={700} color={t.primary}>
            قراءة وتفسير ⤢
          </Txt>
        </Press>
      </View>
    </Card>
  );
}
