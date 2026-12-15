/**
 * دفتر الفوائد — إضافة وتعديل ومشاركة (نص + بطاقة صورة) وتثبيت وبحث عربي مطبّع وإدراج آيات.
 */
import { useDeferredValue, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Platform, ScrollView, TextInput, View } from 'react-native';

import { Button } from '@/components/core/Button';
import { Card } from '@/components/core/Card';
import { Chip } from '@/components/core/Chip';
import { Icon } from '@/components/core/Icon';
import { EmptyState, Pill } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { BackLink, Screen, Title } from '@/components/layout/Screen';
import { BottomSheet } from '@/components/overlays/BottomSheet';
import { toArabicDigits } from '@/data/quran/pages';
import { ICON } from '@/data/structural';
import {
  searchNotebookNotes,
  searchVersesForPicker,
  splitNoteHighlights,
} from '@/features/notebook/noteSearch';
import { HighlightedQuranText } from '@/features/quran/HighlightedQuranText';
import { copyTextToClipboard, shareCard, shareText } from '@/services/share';
import { NOTE_CATEGORIES, useApp, type Note, type NoteCategory } from '@/state/app-store';
import { useUi } from '@/state/ui-store';
import { useTheme } from '@/theme/theme';

type FilterChip = 'الكل' | 'مثبتة' | NoteCategory;
type CardThemeId = 'emerald' | 'ivory' | 'night';

const CARD_THEMES: Record<
  CardThemeId,
  { label: string; bg: string; border: string; titleColor: string; textColor: string; mutedColor: string; pillBg: string }
> = {
  emerald: {
    label: 'زمردي بصيرة',
    bg: '#145C4B',
    border: '#D4AF37',
    titleColor: '#F3D27A',
    textColor: '#FFFFFF',
    mutedColor: 'rgba(255,255,255,0.78)',
    pillBg: 'rgba(255,255,255,0.14)',
  },
  ivory: {
    label: 'عاجي ذهبي',
    bg: '#FAF8F2',
    border: '#C49A45',
    titleColor: '#8B6914',
    textColor: '#1B2A24',
    mutedColor: '#5B6A62',
    pillBg: '#EFE7D4',
  },
  night: {
    label: 'ليلي هادئ',
    bg: '#0E261F',
    border: '#4D9E83',
    titleColor: '#7BE0BD',
    textColor: '#F2F7F4',
    mutedColor: 'rgba(242,247,244,0.72)',
    pillBg: 'rgba(123,224,189,0.14)',
  },
};

/** Splits trailing reference line (`— المصدر: ...` or `\n— ...`) for clean source presentation. */
export function splitNoteSource(raw: string): { body: string; source: string | null } {
  const clean = raw.trim();
  const explicitIdx = clean.lastIndexOf('\n— ');
  if (explicitIdx > 0) {
    const body = clean.slice(0, explicitIdx).trim();
    const source = clean.slice(explicitIdx + 3).replace(/^المصدر:\s*/, '').trim();
    if (body && source) return { body, source };
  }
  return { body: clean, source: null };
}

function formatArabicDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ms));
  } catch {
    return '';
  }
}

function formatNoteForShare(n: Note): string {
  const cat = n.category && n.category !== 'عام' ? `[${n.category}]\n` : '';
  return `${cat}${n.text.trim()}\n\n— من دفتر الفوائد · تطبيق بصيرة`;
}

export default function Notebook() {
  const { t, r, font, gc, pc } = useTheme();
  const flash = useUi((s) => s.flash);
  const notes = useApp((s) => s.notes);
  const addNote = useApp((s) => s.addNote);
  const updateNote = useApp((s) => s.updateNote);
  const togglePinNote = useApp((s) => s.togglePinNote);
  const deleteNote = useApp((s) => s.deleteNote);

  const [composerOpen, setComposerOpen] = useState(true);
  const [draft, setDraft] = useState('');
  const [draftCategory, setDraftCategory] = useState<NoteCategory>('عام');

  const [searchQ, setSearchQ] = useState('');
  const deferredSearchQ = useDeferredValue(searchQ);
  const [filter, setFilter] = useState<FilterChip>('الكل');
  const [reviewIdx, setReviewIdx] = useState(0);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Edit sheet state
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [editText, setEditText] = useState('');
  const [editCategory, setEditCategory] = useState<NoteCategory>('عام');

  // Share preview sheet state
  const [shareTarget, setShareTarget] = useState<Note | null>(null);
  const [cardThemeId, setCardThemeId] = useState<CardThemeId>('emerald');
  const cardRef = useRef<ComponentRef<typeof View>>(null);

  // Delete confirmation sheet state
  const [deleteTarget, setDeleteTarget] = useState<Note | null>(null);

  // Ayah picker state (lazy loads Quran text only when opened)
  const [ayahPickerTarget, setAyahPickerTarget] = useState<'draft' | 'edit' | null>(null);
  const [ayahPickerQuery, setAyahPickerQuery] = useState('');
  const deferredPickerQuery = useDeferredValue(ayahPickerQuery);
  const [quranText, setQuranText] = useState<string[] | null>(null);
  const [loadingQuran, setLoadingQuran] = useState(false);

  const sortedNotes = useMemo(
    () =>
      [...notes].sort((a, b) => {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
        if (pinDiff !== 0) return pinDiff;
        return (b.updatedAt ?? b.at) - (a.updatedAt ?? a.at);
      }),
    [notes],
  );

  const pinnedCount = useMemo(() => sortedNotes.filter((n) => n.pinned).length, [sortedNotes]);

  const usedCategories = useMemo(() => {
    const set = new Set<NoteCategory>();
    for (const n of sortedNotes) {
      if (n.category) set.add(n.category);
    }
    return NOTE_CATEGORIES.filter((c) => set.has(c));
  }, [sortedNotes]);

  const categoryFiltered = useMemo(() => {
    return sortedNotes.filter((n) => {
      if (filter === 'مثبتة' && !n.pinned) return false;
      if (filter !== 'الكل' && filter !== 'مثبتة' && (n.category ?? 'عام') !== filter) return false;
      return true;
    });
  }, [sortedNotes, filter]);

  const filteredNotes = useMemo(
    () => searchNotebookNotes(categoryFiltered, deferredSearchQ),
    [categoryFiltered, deferredSearchQ],
  );

  const pickerHits = useMemo(
    () => searchVersesForPicker(quranText, deferredPickerQuery, 8),
    [quranText, deferredPickerQuery],
  );

  const reviewNote = sortedNotes.length ? sortedNotes[reviewIdx % sortedNotes.length] : null;
  const activeQuery = deferredSearchQ.trim();
  const webInputExtra = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

  const openAyahPicker = (target: 'draft' | 'edit') => {
    setAyahPickerTarget(target);
    if (quranText) return;
    setLoadingQuran(true);
    import('@/data/quran')
      .then(async (mod) => {
        const cached = mod.getCachedQuranText();
        const arr = cached ?? (await mod.loadText());
        setQuranText(arr);
      })
      .catch(() => {
        flash('تعذّر تحميل نص المصحف حالياً');
      })
      .finally(() => setLoadingQuran(false));
  };

  const insertPickedAyah = (insertText: string) => {
    if (ayahPickerTarget === 'draft') {
      setDraft((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${insertText}` : insertText));
      if (draftCategory === 'عام') setDraftCategory('قرآن');
    } else if (ayahPickerTarget === 'edit') {
      setEditText((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${insertText}` : insertText));
      if (editCategory === 'عام') setEditCategory('قرآن');
    }
    setAyahPickerTarget(null);
    setAyahPickerQuery('');
    flash('أُدرجت الآية الكريمة ✓');
  };

  const handleAdd = () => {
    const clean = draft.trim();
    if (!clean) return;
    addNote(clean, { category: draftCategory });
    setDraft('');
    flash('أُضيفت الفائدة إلى الدفتر ✓');
  };

  const openEdit = (n: Note) => {
    setEditingNote(n);
    setEditText(n.text);
    setEditCategory(n.category ?? 'عام');
  };

  const saveEdit = () => {
    if (!editingNote) return;
    const clean = editText.trim();
    if (!clean) {
      flash('لا يمكن حفظ فائدة فارغة');
      return;
    }
    updateNote(editingNote.id, { text: clean, category: editCategory });
    setEditingNote(null);
    flash('تم حفظ تعديل الفائدة ✓');
  };

  const handleShareAll = async () => {
    const list = filteredNotes.length ? filteredNotes : sortedNotes;
    if (!list.length) return;
    const header = `📒 دفتر الفوائد (${toArabicDigits(list.length)} فائدة)\n${'═'.repeat(18)}\n\n`;
    const body = list
      .map((n, idx) => `${toArabicDigits(idx + 1)}. ${n.category && n.category !== 'عام' ? `[${n.category}] ` : ''}${n.text.trim()}`)
      .join('\n\n──────────\n\n');
    const footer = `\n\n— عبر تطبيق بصيرة`;
    const res = await shareText(header + body + footer, 'دفتر الفوائد · بصيرة');
    if (res === 'copied') flash(`نُسخ ${toArabicDigits(list.length)} فائدة إلى الحافظة ✓`);
    else if (res === 'unavailable') flash('تعذّرت المشاركة على هذا الجهاز');
  };

  const handleQuickShareText = async (n: Note) => {
    const res = await shareText(formatNoteForShare(n), 'فائدة من بصيرة');
    if (res === 'copied') flash('نُسخت الفائدة مع مصدرها إلى الحافظة ✓');
    else if (res === 'unavailable') flash('تعذّرت المشاركة على هذا الجهاز');
  };

  const handleShareImageCard = async () => {
    if (!shareTarget) return;
    const res = await shareCard(cardRef, formatNoteForShare(shareTarget));
    if (res === 'copied') flash('نُسخت الفائدة إلى الحافظة ✓');
    else if (res === 'unavailable') flash('المشاركة كصورة غير متاحة على هذا الجهاز');
  };

  const handleCopyShareText = async () => {
    if (!shareTarget) return;
    const msg = formatNoteForShare(shareTarget);
    if (await copyTextToClipboard(msg)) {
      flash('نُسخ نص الفائدة ✓');
      return;
    }
    await handleQuickShareText(shareTarget);
  };

  const activeTheme = CARD_THEMES[cardThemeId];

  return (
    <Screen
      keyboard
      gap={12}
      padBottom={32}
      overlay={
        <>
          {/* Edit Note BottomSheet */}
          <BottomSheet visible={Boolean(editingNote)} onClose={() => setEditingNote(null)} maxHeight={0.86} label="تعديل الفائدة">
            <View style={{ gap: 14 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Txt font="display" size={22} weight={700} color={t.ink}>
                  تعديل الفائدة
                </Txt>
                <Press
                  onPress={() => setEditingNote(null)}
                  label="إغلاق نافذة التعديل"
                  style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon d={ICON.close} size={16} color={t.muted} sw={2.2} />
                </Press>
              </View>

              <View style={{ gap: 6 }}>
                <Txt size={13} weight={700} color={t.muted}>
                  التصنيف
                </Txt>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {NOTE_CATEGORIES.map((cat) => (
                    <Chip
                      key={cat}
                      label={cat}
                      outline
                      active={editCategory === cat}
                      onPress={() => setEditCategory(cat)}
                      height={34}
                      fontSize={13}
                    />
                  ))}
                </ScrollView>
              </View>

              <TextInput
                value={editText}
                onChangeText={setEditText}
                multiline
                maxLength={2000}
                placeholder="حرّر نص الفائدة وأضف تعليقك أو توثيق المصدر..."
                placeholderTextColor={t.muted}
                accessibilityLabel="نص الفائدة المعدل"
                style={{
                  minHeight: 150,
                  maxHeight: 260,
                  borderWidth: 1.5,
                  borderColor: t.primary,
                  borderRadius: r(16),
                  backgroundColor: t.bg,
                  color: t.ink,
                  fontFamily: font('ui'),
                  fontSize: 16,
                  lineHeight: 26,
                  padding: 14,
                  textAlign: 'right',
                  textAlignVertical: 'top',
                  ...webInputExtra,
                }}
              />

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Press
                    onPress={() => openAyahPicker('edit')}
                    label="إدراج آية من القرآن داخل التعديل"
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 10,
                      minHeight: 34,
                      borderRadius: 10,
                      backgroundColor: t.soft,
                      borderWidth: 1,
                      borderColor: t.line,
                    }}>
                    <Icon d={ICON.tabQuran} size={13} color={t.primary} sw={2} />
                    <Txt size={12} weight={700} color={t.primary}>
                      إدراج آية
                    </Txt>
                  </Press>
                  <Txt size={12} color={t.muted} ltr>
                    {`${editText.length} / 2000`}
                  </Txt>
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button variant="secondary" onPress={() => setEditingNote(null)} style={{ paddingHorizontal: 18 }}>
                    إلغاء
                  </Button>
                  <Button onPress={saveEdit} disabled={!editText.trim()} style={{ paddingHorizontal: 22 }}>
                    حفظ التعديل ✓
                  </Button>
                </View>
              </View>
            </View>
          </BottomSheet>

          {/* Ayah Quick Picker BottomSheet */}
          <BottomSheet
            visible={Boolean(ayahPickerTarget)}
            onClose={() => {
              setAyahPickerTarget(null);
              setAyahPickerQuery('');
            }}
            maxHeight={0.85}
            label="إدراج آية من القرآن الكريم">
            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Txt font="display" size={20} weight={700} color={t.ink}>
                  إدراج آية من القرآن الكريم
                </Txt>
                <Press
                  onPress={() => {
                    setAyahPickerTarget(null);
                    setAyahPickerQuery('');
                  }}
                  label="إغلاق منتقي الآيات"
                  style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon d={ICON.close} size={16} color={t.muted} sw={2.2} />
                </Press>
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: t.bg,
                  borderWidth: 1.5,
                  borderColor: t.primary,
                  borderRadius: r(14),
                  paddingHorizontal: 12,
                  height: 46,
                }}>
                <Icon d={ICON.search} size={16} color={t.primary} sw={2} />
                <TextInput
                  value={ayahPickerQuery}
                  onChangeText={setAyahPickerQuery}
                  placeholder="اكتب مثلاً: البقرة 255 أو 2:255 أو كلمة من الآية..."
                  placeholderTextColor={t.muted}
                  accessibilityLabel="بحث عن آية للإدراج"
                  style={{
                    flex: 1,
                    color: t.ink,
                    fontFamily: font('ui'),
                    fontSize: 14.5,
                    textAlign: 'right',
                    ...webInputExtra,
                  }}
                />
                {ayahPickerQuery.length > 0 && (
                  <Press onPress={() => setAyahPickerQuery('')} label="مسح" style={{ padding: 4 }}>
                    <Icon d={ICON.close} size={14} color={t.muted} sw={2.2} />
                  </Press>
                )}
              </View>

              {loadingQuran ? (
                <View style={{ paddingVertical: 24, alignItems: 'center', gap: 8 }}>
                  <ActivityIndicator color={t.primary} />
                  <Txt size={13} color={t.muted}>
                    جارٍ تحضير المصحف الشريف...
                  </Txt>
                </View>
              ) : !deferredPickerQuery.trim() ? (
                <Txt size={13} color={t.muted} lh={1.7}>
                  اكتب اسم السورة ورقم الآية (مثل «البقرة 255» أو «الكهف 10») أو أي كلمة من الآية بدون تشكيل لإدراجها مباشرة في فائدتك.
                </Txt>
              ) : pickerHits.length === 0 ? (
                <EmptyState>لم تُعثر على آية مطابقة. جرّب كلمة أخرى أو صيغة مثل «2:255».</EmptyState>
              ) : (
                <View style={{ gap: 8 }}>
                  {pickerHits.map((hit) => (
                    <Card
                      key={`${hit.surah}:${hit.ayah}`}
                      variant="app"
                      radius={14}
                      pad={12}
                      onPress={() => insertPickedAyah(hit.insertText)}
                      label={`إدراج سورة ${hit.surahName} الآية ${hit.ayah}`}
                      style={{ gap: 6, borderWidth: 1, borderColor: t.line }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Txt size={12.5} weight={700} color={t.primary}>
                          سورة {hit.surahName} · الآية {toArabicDigits(hit.ayah)}
                        </Txt>
                        <Pill label="+ إدراج" bg={t.goldSoft} fg={t.goldInk} size={11} />
                      </View>
                      <Txt font="quran" size={18} lh={1.9} color={t.ink} numberOfLines={3}>
                        ﴿{hit.text}﴾
                      </Txt>
                    </Card>
                  ))}
                </View>
              )}
            </View>
          </BottomSheet>

          {/* Share Card Preview BottomSheet */}
          <BottomSheet visible={Boolean(shareTarget)} onClose={() => setShareTarget(null)} maxHeight={0.9} label="مشاركة الفائدة">
            {shareTarget && (
              <View style={{ gap: 14 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Txt font="display" size={22} weight={700} color={t.ink}>
                    مشاركة الفائدة
                  </Txt>
                  <Press
                    onPress={() => setShareTarget(null)}
                    label="إغلاق نافذة المشاركة"
                    style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon d={ICON.close} size={16} color={t.muted} sw={2.2} />
                  </Press>
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {(Object.keys(CARD_THEMES) as CardThemeId[]).map((tid) => (
                    <Chip
                      key={tid}
                      label={CARD_THEMES[tid].label}
                      outline
                      active={cardThemeId === tid}
                      onPress={() => setCardThemeId(tid)}
                      height={34}
                      fontSize={13}
                    />
                  ))}
                </ScrollView>

                {(() => {
                  const parsed = splitNoteSource(shareTarget.text);
                  return (
                    <View
                      ref={cardRef}
                      collapsable={false}
                      style={{
                        backgroundColor: activeTheme.bg,
                        borderRadius: r(22),
                        padding: 22,
                        borderWidth: 1.5,
                        borderColor: activeTheme.border,
                        gap: 12,
                      }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View style={{ backgroundColor: activeTheme.pillBg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 }}>
                          <Txt size={12} weight={700} color={activeTheme.titleColor}>
                            {shareTarget.category && shareTarget.category !== 'عام'
                              ? `فائدة · ${shareTarget.category}`
                              : 'من دفتر الفوائد'}
                          </Txt>
                        </View>
                        <Txt font="display" size={20} weight={700} color={activeTheme.titleColor}>
                          بصيرة
                        </Txt>
                      </View>

                      <Txt font="display" size={20} lh={1.95} color={activeTheme.textColor}>
                        {parsed.body}
                      </Txt>

                      {parsed.source && (
                        <View style={{ borderTopWidth: 1, borderColor: activeTheme.pillBg, paddingTop: 10 }}>
                          <Txt size={13} weight={600} color={activeTheme.mutedColor}>
                            — {parsed.source}
                          </Txt>
                        </View>
                      )}
                    </View>
                  );
                })()}

                <View style={{ gap: 8 }}>
                  <Button onPress={handleShareImageCard}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Icon d={ICON.share} size={17} color={t.btnText} sw={2.2} />
                      <Txt size={15} weight={700} color={t.btnText}>
                        مشاركة كبطاقة صورة
                      </Txt>
                    </View>
                  </Button>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button variant="secondary" onPress={() => handleQuickShareText(shareTarget)} style={{ flex: 1 }}>
                      مشاركة كنص
                    </Button>
                    <Button variant="secondary" onPress={handleCopyShareText} style={{ flex: 1 }}>
                      نسخ النص
                    </Button>
                  </View>
                </View>
              </View>
            )}
          </BottomSheet>

          {/* Delete Confirmation BottomSheet */}
          <BottomSheet visible={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} maxHeight={0.5} label="تأكيد حذف الفائدة">
            {deleteTarget && (
              <View style={{ gap: 14 }}>
                <Txt font="display" size={20} weight={700} color={t.ink}>
                  تأكيد حذف الفائدة
                </Txt>
                <View style={{ backgroundColor: t.soft, borderRadius: r(14), padding: 12, borderWidth: 1, borderColor: t.line }}>
                  <Txt size={14} lh={1.7} color={t.body} numberOfLines={3}>
                    {deleteTarget.text}
                  </Txt>
                </View>
                <Txt size={13} color={t.muted}>
                  هل تريد حذف هذه الفائدة من دفترك؟ لن يمكن التراجع بعد الحذف.
                </Txt>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button variant="secondary" onPress={() => setDeleteTarget(null)} style={{ flex: 1 }}>
                    إبقاء الفائدة
                  </Button>
                  <Button
                    onPress={() => {
                      deleteNote(deleteTarget.id);
                      setDeleteTarget(null);
                      flash('حُذفت الفائدة');
                    }}
                    style={{ flex: 1, backgroundColor: '#C83E3B' }}>
                    <Txt size={15} weight={700} color="#FFFFFF">
                      نعم، احذف
                    </Txt>
                  </Button>
                </View>
              </View>
            )}
          </BottomSheet>
        </>
      }>
      <BackLink label="حسابي" href="/account" />

      {/* Top Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Title>دفتر الفوائد</Title>
          {notes.length > 0 && <Pill label={`${toArabicDigits(notes.length)} فائدة`} bg={t.goldSoft} fg={t.goldInk} />}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {notes.length > 0 && (
            <Press
              onPress={() => setComposerOpen((v) => !v)}
              accessibilityRole="button"
              label={composerOpen ? 'طي صندوق الإضافة' : 'إضافة فائدة جديدة'}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 12,
                minHeight: 36,
                borderRadius: r(12),
                backgroundColor: composerOpen ? t.soft : pc,
                borderWidth: 1,
                borderColor: composerOpen ? t.line : pc,
              }}>
              <Txt size={12.5} weight={700} color={composerOpen ? t.primary : '#FFFFFF'}>
                {composerOpen ? 'طي الإضافة ▲' : '＋ فائدة جديدة'}
              </Txt>
            </Press>
          )}
          {notes.length > 0 && (
            <Press
              onPress={handleShareAll}
              accessibilityRole="button"
              label="مشاركة الدفتر كاملاً"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 12,
                minHeight: 36,
                borderRadius: r(12),
                backgroundColor: t.soft,
                borderWidth: 1,
                borderColor: t.line,
              }}>
              <Icon d={ICON.share} size={14} color={t.primary} sw={2} />
              <Txt size={12.5} weight={700} color={t.primary}>
                مشاركة الدفتر
              </Txt>
            </Press>
          )}
        </View>
      </View>

      {/* Aligned Inline Add Composer Card */}
      {composerOpen && (
        <Card
          variant="app"
          radius={18}
          pad={14}
          style={{
            gap: 10,
            borderWidth: 1.5,
            borderColor: draft.trim() ? pc : t.line,
          }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Txt size={13.5} weight={700} color={t.ink}>
              تدوين فائدة جديدة
            </Txt>
            <Press
              onPress={() => openAyahPicker('draft')}
              accessibilityRole="button"
              label="إدراج آية من القرآن"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 10,
                minHeight: 32,
                borderRadius: 99,
                backgroundColor: t.goldSoft,
                borderWidth: 1,
                borderColor: gc,
              }}>
              <Icon d={ICON.tabQuran} size={13} color={t.goldInk} sw={2} />
              <Txt size={12} weight={700} color={t.goldInk}>
                إدراج آية من القرآن
              </Txt>
            </Press>
          </View>

          <TextInput
            value={draft}
            onChangeText={setDraft}
            multiline
            placeholder="اكتب فائدة جديدة أو لطيفة علمية، أو أدرج آية من الأعلى..."
            placeholderTextColor={t.muted}
            accessibilityLabel="فائدة جديدة"
            maxLength={2000}
            style={{
              minHeight: 84,
              maxHeight: 180,
              borderWidth: 1,
              borderColor: t.line,
              borderRadius: r(14),
              backgroundColor: t.bg,
              color: t.ink,
              fontFamily: font('ui'),
              fontSize: 15.5,
              lineHeight: 24,
              paddingHorizontal: 14,
              paddingVertical: 12,
              textAlign: 'right',
              textAlignVertical: 'top',
              ...webInputExtra,
            }}
          />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {NOTE_CATEGORIES.map((cat) => (
              <Chip
                key={cat}
                label={cat}
                outline
                active={draftCategory === cat}
                onPress={() => setDraftCategory(cat)}
                height={32}
                fontSize={12.5}
              />
            ))}
          </ScrollView>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <Txt size={11.5} color={t.muted} ltr>
              {draft.length > 0 ? `${draft.length} / 2000` : 'التصنيف المختار: ' + draftCategory}
            </Txt>
            <Button onPress={handleAdd} disabled={!draft.trim()} radius={r(12)} size="sm" style={{ paddingHorizontal: 22 }}>
              إضافة
            </Button>
          </View>
        </Card>
      )}

      {!notes.length ? (
        <EmptyState>دفترك فارغ. دوّن ما تستفيده من الدروس والآيات والكتب لتراجعه وتشاركه لاحقًا.</EmptyState>
      ) : (
        <>
          {/* Smart Top Search Bar & Category Filters */}
          <View style={{ gap: 8 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                backgroundColor: t.card,
                borderWidth: 1.5,
                borderColor: searchQ.trim() ? pc : t.line,
                borderRadius: r(14),
                paddingHorizontal: 12,
                height: 46,
              }}>
              <Icon d={ICON.search} size={16} color={searchQ.trim() ? pc : t.muted} sw={2} />
              <TextInput
                value={searchQ}
                onChangeText={setSearchQ}
                placeholder="ابحث بأي كلمة أو آية (بدون تشكيل أو همزة) أو بالمصدر..."
                placeholderTextColor={t.muted}
                accessibilityLabel="بحث في دفتر الفوائد"
                style={{
                  flex: 1,
                  color: t.ink,
                  fontFamily: font('ui'),
                  fontSize: 15,
                  textAlign: 'right',
                  ...webInputExtra,
                }}
              />
              {searchQ.length > 0 && (
                <Press onPress={() => setSearchQ('')} label="مسح البحث" style={{ padding: 4 }}>
                  <Icon d={ICON.close} size={14} color={t.muted} sw={2.2} />
                </Press>
              )}
            </View>

            {activeQuery.length > 0 && (
              <Txt size={12.5} weight={700} color={pc}>
                نتائج البحث: {toArabicDigits(filteredNotes.length)} فائدة
              </Txt>
            )}

            {(pinnedCount > 0 || usedCategories.length > 0) && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                <Chip label={`الكل (${toArabicDigits(sortedNotes.length)})`} outline active={filter === 'الكل'} onPress={() => setFilter('الكل')} height={34} fontSize={13} />
                {pinnedCount > 0 && (
                  <Chip
                    label={`مثبتة 📌 (${toArabicDigits(pinnedCount)})`}
                    outline
                    active={filter === 'مثبتة'}
                    onPress={() => setFilter('مثبتة')}
                    height={34}
                    fontSize={13}
                  />
                )}
                {usedCategories.map((cat) => (
                  <Chip
                    key={cat}
                    label={cat}
                    outline
                    active={filter === cat}
                    onPress={() => setFilter(cat)}
                    height={34}
                    fontSize={13}
                  />
                ))}
              </ScrollView>
            )}
          </View>

          {/* Random Review Memory Card («تذكرة من فوائدك») — hidden while actively searching */}
          {!activeQuery && reviewNote && sortedNotes.length >= 2 && (
            <Card
              variant="app"
              radius={18}
              pad={14}
              style={{
                backgroundColor: t.soft,
                borderWidth: 1,
                borderColor: gc,
                gap: 8,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Icon d={ICON.sparkle} size={15} color={t.goldInk} sw={2} />
                  <Txt size={13} weight={700} color={t.goldInk}>
                    تذكرة من فوائدك للمراجعة
                  </Txt>
                </View>
                <Press
                  onPress={() => setReviewIdx((i) => i + 1)}
                  label="عرض فائدة أخرى"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 99,
                    backgroundColor: t.card,
                    borderWidth: 1,
                    borderColor: t.line,
                  }}>
                  <Txt size={11.5} weight={700} color={t.primary}>
                    فائدة أخرى ↻
                  </Txt>
                </Press>
              </View>
              <Txt size={14.5} lh={1.8} color={t.ink} numberOfLines={3}>
                {splitNoteSource(reviewNote.text).body}
              </Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Txt size={11.5} color={t.muted}>
                  {formatArabicDate(reviewNote.updatedAt ?? reviewNote.at)}
                </Txt>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <Press onPress={() => openEdit(reviewNote)} label="تعديل الفائدة المعروضة">
                    <Txt size={12} weight={700} color={t.primary}>
                      ✎ تعديل
                    </Txt>
                  </Press>
                  <Press onPress={() => setShareTarget(reviewNote)} label="مشاركة الفائدة المعروضة">
                    <Txt size={12} weight={700} color={t.primary}>
                      مشاركة
                    </Txt>
                  </Press>
                </View>
              </View>
            </Card>
          )}

          {/* Filtered Notes List */}
          {!filteredNotes.length ? (
            <EmptyState>لا توجد فوائد مطابقة للبحث أو التصنيف المحدد. جرّب كتابة كلمة واحدة من الآية أو الفائدة.</EmptyState>
          ) : (
            filteredNotes.map((n) => {
              const { body, source } = splitNoteSource(n.text);
              const dateLabel = formatArabicDate(n.updatedAt ?? n.at);
              const wasEdited = Boolean(n.updatedAt && n.updatedAt > n.at + 1000);
              const isLong = body.length > 380;
              const isExpanded = Boolean(expandedIds[n.id]) || activeQuery.length > 0;
              const bodyParts = activeQuery ? splitNoteHighlights(body, activeQuery) : null;
              const sourceParts = activeQuery && source ? splitNoteHighlights(source, activeQuery) : null;

              return (
                <Card
                  key={n.id}
                  variant="app"
                  radius={18}
                  pad={14}
                  style={{
                    gap: 10,
                    borderWidth: n.pinned ? 1.5 : 1,
                    borderColor: n.pinned ? gc : t.line,
                  }}>
                  {/* Card Meta Header */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Pill label={n.category ?? 'عام'} bg={t.soft} fg={t.primary} size={11} />
                      {n.pinned && <Pill label="📌 مثبتة" bg={t.goldSoft} fg={t.goldInk} size={11} />}
                    </View>
                    <Txt size={11.5} color={t.muted}>
                      {wasEdited ? `عُدّلت · ${dateLabel}` : dateLabel}
                    </Txt>
                  </View>

                  {/* Body Text (highlighted when searching) */}
                  {bodyParts ? (
                    <HighlightedQuranText
                      font="ui"
                      parts={bodyParts}
                      size={16.5}
                      lh={1.9}
                      color={t.ink}
                      selectable
                    />
                  ) : (
                    <Txt size={16.5} lh={1.9} color={t.ink} selectable numberOfLines={isLong && !isExpanded ? 6 : undefined}>
                      {body}
                    </Txt>
                  )}

                  {isLong && activeQuery.length === 0 && (
                    <Press
                      onPress={() => setExpandedIds((prev) => ({ ...prev, [n.id]: !isExpanded }))}
                      label={isExpanded ? 'طي النص' : 'عرض الفائدة كاملة'}
                      style={{ alignSelf: 'flex-start' }}>
                      <Txt size={12.5} weight={700} color={t.primary}>
                        {isExpanded ? 'عرض أقل ▲' : 'عرض الفائدة كاملة ▾'}
                      </Txt>
                    </Press>
                  )}

                  {/* Extracted Source Badge */}
                  {source && (
                    <View
                      style={{
                        backgroundColor: t.soft,
                        borderRadius: r(10),
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRightWidth: 3,
                        borderRightColor: pc,
                      }}>
                      {sourceParts ? (
                        <HighlightedQuranText
                          font="ui"
                          parts={[{ text: '📚 المصدر: ', highlight: false }, ...sourceParts]}
                          size={12.5}
                          lh={1.6}
                          color={t.muted}
                          selectable
                        />
                      ) : (
                        <Txt size={12.5} weight={600} color={t.muted} selectable>
                          📚 المصدر: {source}
                        </Txt>
                      )}
                    </View>
                  )}

                  {/* Card Actions */}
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
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Press
                        onPress={() => openEdit(n)}
                        accessibilityRole="button"
                        label="تعديل الفائدة"
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          minHeight: 34,
                          paddingHorizontal: 11,
                          borderRadius: r(10),
                          backgroundColor: t.soft,
                          borderWidth: 1,
                          borderColor: t.line,
                        }}>
                        <Txt size={12.5} weight={700} color={t.primary}>
                          ✎ تعديل
                        </Txt>
                      </Press>

                      <Press
                        onPress={() => setShareTarget(n)}
                        accessibilityRole="button"
                        label="مشاركة أو بطاقة صورة"
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          minHeight: 34,
                          paddingHorizontal: 11,
                          borderRadius: r(10),
                          backgroundColor: t.soft,
                          borderWidth: 1,
                          borderColor: t.line,
                        }}>
                        <Icon d={ICON.share} size={13} color={t.primary} sw={2} />
                        <Txt size={12.5} weight={700} color={t.primary}>
                          مشاركة
                        </Txt>
                      </Press>

                      <Press
                        onPress={() => {
                          togglePinNote(n.id);
                          flash(n.pinned ? 'أُلغي التثبيت' : 'تم تثبيت الفائدة بالأعلى 📌');
                        }}
                        accessibilityRole="button"
                        label={n.pinned ? 'إلغاء تثبيت الفائدة' : 'تثبيت الفائدة'}
                        style={{
                          minHeight: 34,
                          paddingHorizontal: 10,
                          borderRadius: r(10),
                          backgroundColor: n.pinned ? t.goldSoft : 'transparent',
                          borderWidth: 1,
                          borderColor: n.pinned ? gc : t.line,
                          justifyContent: 'center',
                        }}>
                        <Txt size={12} weight={700} color={n.pinned ? t.goldInk : t.muted}>
                          {n.pinned ? '📌 مثبتة' : 'تثبيت'}
                        </Txt>
                      </Press>
                    </View>

                    <Press
                      onPress={() => setDeleteTarget(n)}
                      accessibilityRole="button"
                      label="حذف الفائدة"
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: r(10),
                        backgroundColor: 'transparent',
                        borderWidth: 1,
                        borderColor: t.line,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Icon d={ICON.close} size={15} color={t.muted} sw={2.2} />
                    </Press>
                  </View>
                </Card>
              );
            })
          )}
        </>
      )}
    </Screen>
  );
}
