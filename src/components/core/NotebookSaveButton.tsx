/** Reusable «+ دفتر الفوائد» toggle button (saves / unsaves with solid filled bookmark icon and optional share action). */
import { useMemo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon } from '@/components/core/Icon';
import { FillIn } from '@/components/core/motion';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { ICON } from '@/data/structural';
import { shareText } from '@/services/share';
import { useApp, type NoteCategory } from '@/state/app-store';
import { useUi } from '@/state/ui-store';
import { useTheme } from '@/theme/theme';

export interface NotebookSaveButtonProps {
  noteText: string;
  itemLabel?: string;
  category?: NoteCategory;
  share?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Saves or removes an item's formatted text in the user's Notebook (`دفتر الفوائد`). */
export function NotebookSaveButton({
  noteText,
  itemLabel = 'الفائدة',
  category,
  share = false,
  compact = false,
  style,
}: NotebookSaveButtonProps) {
  const { t, gc, r, dark } = useTheme();
  const notes = useApp((s) => s.notes);
  const addNote = useApp((s) => s.addNote);
  const deleteNote = useApp((s) => s.deleteNote);
  const flash = useUi((s) => s.flash);

  const clean = noteText.trim();
  const existingNote = useMemo(
    () => (clean ? notes.find((n) => n.text.trim() === clean) : undefined),
    [clean, notes],
  );
  const saved = Boolean(existingNote);

  const handleToggle = () => {
    if (!clean) return;
    if (existingNote) {
      deleteNote(existingNote.id);
      flash('أُزيلت الفائدة من دفتر الفوائد');
      return;
    }
    addNote(clean, category ? { category } : undefined);
    flash('تم حفظ الفائدة في دفتر الفوائد ✓');
  };

  if (!clean) return null;

  const minHeight = compact ? 34 : 38;
  const savedIconColor = dark ? t.goldInk : '#4A3610';

  const savePill = (
    <Press
      onPress={handleToggle}
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      label={saved ? `إزالة ${itemLabel} من دفتر الفوائد` : `حفظ ${itemLabel} في دفتر الفوائد`}
      style={[
        {
          minHeight,
          paddingHorizontal: compact ? 10 : 12,
          borderRadius: r(10),
          backgroundColor: saved ? t.goldSoft : t.soft,
          borderWidth: 1,
          borderColor: saved ? gc : t.line,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
        },
        !share ? style : undefined,
      ]}>
      <FillIn
        on={saved}
        empty={<Icon d={ICON.bookmark} size={compact ? 13 : 14} color={t.primary} sw={2} />}
        full={<Icon d={ICON.bookmark} size={compact ? 13 : 14} color={savedIconColor} filled sw={2} />}
      />
      <Txt size={compact ? 11.5 : 12} weight={700} color={saved ? savedIconColor : t.primary}>
        {saved ? 'في دفتر الفوائد ✓' : '+ دفتر الفوائد'}
      </Txt>
    </Press>
  );

  if (!share) return savePill;

  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, style]}>
      {savePill}
      <Press
        onPress={() => {
          void shareText(`${clean}\n\n— عبر تطبيق بصيرة`).then((res) => {
            if (res === 'copied') flash('نُسخت الفائدة إلى الحافظة ✓');
            else if (res === 'unavailable') flash('المشاركة غير متاحة على هذا الجهاز');
          });
        }}
        label={`مشاركة ${itemLabel}`}
        style={{
          minHeight,
          paddingHorizontal: compact ? 10 : 12,
          borderRadius: r(10),
          backgroundColor: 'transparent',
          borderWidth: 1,
          borderColor: t.line,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
        }}>
        <Icon d={ICON.share} size={compact ? 13 : 14} color={t.muted} sw={2} />
        <Txt size={compact ? 11.5 : 12} weight={600} color={t.muted}>
          مشاركة / نسخ
        </Txt>
      </Press>
    </View>
  );
}
