/** المكتبة — `s.library`: search, الكتب / الصوتيات / التنزيلات, folder grid, resume, downloads quota. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

import { Button } from '@/components/core/Button';
import { Card } from '@/components/core/Card';
import { Chip } from '@/components/core/Chip';
import { Icon } from '@/components/core/Icon';
import { EmptyState, RowGroup, Skeleton } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { ProgressBar } from '@/components/core/ProgressBar';
import { Txt } from '@/components/core/Txt';
import { Note, Screen, Title, WebGrid } from '@/components/layout/Screen';
import { AUDIO_CATEGORIES, BOOK_CATEGORIES, ICON } from '@/data/structural';
import { BookCover } from '@/features/library/BookCover';
import { BookGrid } from '@/features/library/BookGrid';
import { FolderCover } from '@/features/library/FolderCover';
import { useSession } from '@/services/auth';
import { folderId, useHasAudio, useLibrary } from '@/services/content';
import { activeDownloadQuotaMb, deleteDownload, downloadHref, downloadsSupported } from '@/services/downloads';
import { useApp } from '@/state/app-store';
import { useTheme } from '@/theme/theme';
import { normalizeSearch } from '@/utils/normalizeSearch';
import { useMounted } from '@/utils/useMounted';

type Tab = 'books' | 'audio' | 'dl';

export default function Library() {
  const { t, r, cs, font } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const mounted = useMounted(); // the static page is always the books tab
  const hasAudio = useHasAudio();
  const tabs = ([['books', 'الكتب'], ['audio', 'الصوتيات'], ['dl', 'التنزيلات']] as [Tab, string][]).filter(([k]) => (k === 'audio' ? mounted && hasAudio : k === 'dl' ? downloadsSupported : true));
  const paramTab: Tab | null = !mounted ? null : params.tab === 'audio' || params.tab === 'dl' || params.tab === 'books' ? params.tab : null;
  const [tabState, setTabState] = useState<{ fromParam: Tab | null; value: Tab }>({
    fromParam: paramTab,
    value: paramTab ?? 'books',
  });
  const wanted = paramTab && tabState.fromParam !== paramTab ? paramTab : tabState.value;
  const tab = tabs.some(([k]) => k === wanted) ? wanted : 'books';
  const setTab = (next: Tab) => setTabState({ fromParam: paramTab, value: next });
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const { items, loading, error, reload } = useLibrary();
  const downloads = useApp((s) => s.downloads);
  useApp((s) => s.setting('dlQuota')); // re-render when the limit changes
  const quota = activeDownloadQuotaMb();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const { session } = useSession();
  const synced = useApp((s) => s.setting('sync')) && !!session;
  const lastBook = useApp((s) => s.lastBook);
  const qq = q.trim();
  const nq = normalizeSearch(q);
  const matches = (s: string) => normalizeSearch(s).includes(nq);

  const allBooks = items.filter((x) => x.kind === 'book');
  const bookCats = BOOK_CATEGORIES.filter((c) => allBooks.some((b) => b.category === c));
  const books = allBooks.filter((b) => (qq ? [b.title, b.author ?? '', b.category].some(matches) : !cat || b.category === cat));
  const lastItem = lastBook ? allBooks.find((b) => b.id === lastBook.id) : undefined;
  const shown = AUDIO_CATEGORIES.map((name, i) => ({ name, i, n: items.filter((x) => x.kind === 'audio' && x.category === name).length })).filter((c) => c.n && (!qq || matches(c.name)));
  const hits = qq ? items.filter((x) => x.kind === 'audio' && matches(x.title)) : [];
  const used = Math.round(downloads.reduce((a, d) => a + d.mb, 0) * 10) / 10;
  const searchLabel = tabs.some(([k]) => k === 'audio') ? 'ابحث في الكتب والصوتيات' : 'ابحث في الكتب';

  return (
    <Screen gap={14}>
      <Title>المكتبة</Title>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: cs.backgroundColor, borderColor: cs.borderColor, borderWidth: cs.borderWidth, boxShadow: cs.boxShadow, borderRadius: r(16), paddingHorizontal: 14, height: 48 }}>
        <Icon d={ICON.search} size={16} color={t.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={searchLabel}
          placeholderTextColor={t.muted}
          accessibilityLabel={searchLabel}
          style={{ flex: 1, minWidth: 0, fontFamily: font('ui'), fontSize: 17, color: t.ink, height: 44, textAlign: 'right' }}
        />
        {!!q && (
          <Press onPress={() => setQ('')} label="مسح البحث" style={{ width: 44, height: 44, marginEnd: -14, alignItems: 'center', justifyContent: 'center' }}>
            <Icon d={ICON.close} size={16} color={t.muted} />
          </Press>
        )}
      </View>
      {tabs.length > 1 && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {tabs.map(([k, l]) => (
            <Chip key={k} label={l} outline active={tab === k} onPress={() => setTab(k)} height={40} fontSize={16} />
          ))}
        </View>
      )}

      {error && (
        <View style={{ backgroundColor: t.errBg, borderRadius: r(16), padding: 14, gap: 8 }}>
          <Txt size={15} color={t.errInk} lh={1.8}>
            تعذّر الاتصال بخادم المكتبة. قد يكون الخادم متوقفاً مؤقتاً أو هناك عائق في الاتصال.
          </Txt>
          <Button variant="secondary" onPress={reload} style={{ alignSelf: 'flex-start', borderColor: t.errInk, minHeight: 36 }}>
            <Txt size={15} weight={600} color={t.errInk}>
              إعادة المحاولة
            </Txt>
          </Button>
        </View>
      )}

      {tab === 'dl' ? (
        <View style={{ gap: 10 }}>
          <Card variant="app" radius={18} pad={14} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt size={16} weight={600}>
                مساحة التنزيلات
              </Txt>
              <Txt size={16} weight={600} ltr>
                {Number.isFinite(quota) ? `${used} / ${quota} MB` : `${used} MB`}
              </Txt>
            </View>
            {Number.isFinite(quota) && <ProgressBar value={(used / quota) * 100} label="المساحة المستخدمة" />}
          </Card>
          {!downloads.length ? (
            <EmptyState>{`لا توجد تنزيلات. اضغط زر التنزيل داخل أي سورة أو كتاب${hasAudio ? ' أو تسجيل' : ''}.`}</EmptyState>
          ) : (
            downloads.map((d) => {
              const href = downloadHref(d.id);
              const confirming = confirmId === d.id;
              return (
              <Card key={d.id} variant="app" radius={16} pad={0} style={{ paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Press onPress={() => href && router.push(href)} disabled={!href} label={`فتح ${d.name}`} style={{ flex: 1, gap: 2, minHeight: 44, justifyContent: 'center' }}>
                  <Txt size={16} weight={600}>
                    {d.name}
                  </Txt>
                  <Txt size={14} color={t.muted}>
                    {d.kind} · {d.mb} MB
                  </Txt>
                </Press>
                <Press
                  onPress={() => {
                    if (confirming) deleteDownload(d.id);
                    setConfirmId(confirming ? null : d.id);
                  }}
                  label={confirming ? `تأكيد حذف ${d.name}` : `حذف ${d.name}`}
                  style={{ minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  {confirming ? (
                    <Txt size={15} weight={600} color={t.errInk}>
                      تأكيد الحذف
                    </Txt>
                  ) : (
                    <Icon d={ICON.close} size={18} color={t.muted} sw={2.2} />
                  )}
                </Press>
              </Card>
              );
            })
          )}
        </View>
      ) : loading ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {[1, 2, 3, 4].map((k) => (
            <Skeleton key={k} height={140} style={{ width: '47%', flexGrow: 1 }} />
          ))}
        </View>
      ) : tab === 'books' ? (
        <>
          {!qq && lastBook && (
            <Card variant="app" radius={18} pad={0} onPress={() => router.push(`/book/${lastBook.id}`)} label={`تابع القراءة: ${lastBook.title}`} style={{ paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <BookCover title={lastBook.title} category={lastItem?.category} size="sm" width={52} height={72} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt size={14} weight={600} color={t.goldInk}>
                  تابع من حيث توقفت
                </Txt>
                <Txt size={17} weight={600}>
                  {lastBook.title}
                </Txt>
                <Txt size={14} color={t.muted}>
                  صفحة {lastBook.page} · محفوظ على جهازك{synced ? ' ومتزامن مع حسابك' : ''}
                </Txt>
              </View>
              <Icon d={ICON.forward} size={18} color={t.muted} sw={2.2} directional />
            </Card>
          )}
          {!qq && <RowGroup rows={[{ label: 'تصفّح حسب العلم', onPress: () => router.navigate('/sciences') }]} />}
          {!qq && bookCats.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
              <Chip label="كل الكتب" outline active={!cat} onPress={() => setCat(null)} height={36} fontSize={14} />
              {bookCats.map((c) => (
                <Chip key={c} label={c} outline active={cat === c} onPress={() => setCat(c)} height={36} fontSize={14} />
              ))}
            </ScrollView>
          )}
          {books.length ? <BookGrid books={books} /> : <EmptyState>{qq ? `لا نتائج لـ «${qq}». جرّب كلمة أخرى.` : 'لم يُنشر كتاب بعد. تُضاف الكتب بعد توثيق مصدرها ومراجعتها.'}</EmptyState>}
        </>
      ) : (
        <>
          {!!hits.length && (
            <WebGrid cols={2} gap={12}>
              {hits.map((x) => (
                <Card key={x.id} variant="app" radius={16} pad={0} onPress={() => router.push(`/player/${x.id}`)} label={x.title} style={{ paddingVertical: 10, paddingHorizontal: 14, gap: 2 }}>
                  <Txt size={16} weight={600}>
                    {x.title}
                  </Txt>
                  <Txt size={14} color={t.muted}>
                    {x.category}
                  </Txt>
                </Card>
              ))}
            </WebGrid>
          )}
          {!!qq && !shown.length && !hits.length && <EmptyState>لا نتائج لـ «{qq}». جرّب كلمة أخرى أو تصفّح التصنيفات.</EmptyState>}
          <WebGrid cols={4} tabletCols={3} gap={18}>
            {shown.map((c) => (
              <FolderCover
                key={c.name}
                name={c.name}
                count={c.n === 1 ? 'تسجيل واحد' : c.n === 2 ? 'تسجيلان' : c.n <= 10 ? `${c.n} تسجيلات` : `${c.n} تسجيلًا`}
                onPress={() => router.navigate(`/library/folder/${folderId('audio', c.i)}`)}
              />
            ))}
          </WebGrid>
        </>
      )}
      <Note>المكتبة مجانية للجميع. لا تُعرض مادة إلا بعد توثيق مصدرها.</Note>
    </Screen>
  );
}
