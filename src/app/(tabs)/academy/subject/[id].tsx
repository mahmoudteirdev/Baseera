/** صفحة المادة — `s.subject` (and `s.stub` for subjects whose lessons are not published yet). */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { Card } from '@/components/core/Card';
import { Icon } from '@/components/core/Icon';
import { LessonRow } from '@/components/core/LessonRow';
import { Press } from '@/components/core/Press';
import { ProgressBar } from '@/components/core/ProgressBar';
import { Txt } from '@/components/core/Txt';
import { Hero } from '@/components/layout/Hero';
import { BackLink, Lead, Screen, Title, useTopPad } from '@/components/layout/Screen';
import { STAGE2_SUBJECTS } from '@/data/stage2Data';
import { STAGE3_SUBJECTS } from '@/data/stage3Data';
import { ALL_SUBJECTS, ICON, lessonCountLabel, STAGE2_SUBJECTS_LIST, STAGE3_SUBJECTS_LIST, SUBJECTS } from '@/data/structural';
import { useSubjectLessons } from '@/features/academy/useSubjectLessons';
import { withoutNote } from '@/features/library/BookGrid';
import { useLibrary } from '@/services/content';
import { lessonStates, useApp } from '@/state/app-store';
import { plannedCount, useConfig } from '@/state/config-store';
import { useLayout } from '@/theme/layout';
import { useTheme } from '@/theme/theme';

export function generateStaticParams() {
  return ALL_SUBJECTS.map((s) => ({ id: s.id }));
}

export default function Subject() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const subject = ALL_SUBJECTS.find((s) => s.id === id) ?? SUBJECTS[0];
  const lessons = useSubjectLessons(subject.prefix);
  const planned = useConfig((s) => plannedCount(s.curriculum, subject.id));
  const passed = useApp((s) => s.passed);
  const router = useRouter();
  const { t, gc, r } = useTheme();
  const { isWebWide } = useLayout();
  const top = useTopPad(0);

  const stageNum = STAGE3_SUBJECTS_LIST.some((s) => s.id === subject.id)
    ? 3
    : STAGE2_SUBJECTS_LIST.some((s) => s.id === subject.id)
      ? 2
      : 1;

  const stageLabel =
    stageNum === 3
      ? 'الأكاديمية · المرحلة الثالثة'
      : stageNum === 2
        ? 'الأكاديمية · المرحلة الثانية'
        : 'الأكاديمية · المرحلة الأولى';

  const s3Info = STAGE3_SUBJECTS.find((s) => s.id === subject.id);
  const s2Info = STAGE2_SUBJECTS.find((s) => s.id === subject.id);
  const info = s3Info ?? s2Info;
  const { items } = useLibrary();
  const books = items.filter((x) => x.kind === 'book' && s2Info?.bookIds.includes(x.id));

  const infoCard = info ? (
    <Card variant="app" radius={20} pad={16} style={{ gap: 10 }}>
      <View style={{ gap: 2 }}>
        <Txt size={17} weight={700} lh={1.5}>
          {s3Info ? 'المرجع المعتمد' : 'المتن المعتمد'}: {info.bookTitle}
        </Txt>
        <Txt size={15} color={t.muted} lh={1.6}>
          {info.author.includes('(ت ') ? info.author : `${info.author} (${info.era})`}
        </Txt>
      </View>
      {books.map((b) => (
        <Press key={b.id} onPress={() => router.push(`/book/${b.id}`)} label={`اقرأ ${withoutNote(b.title)}`} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Txt size={15} weight={600} color={t.primary} style={{ flex: 1 }}>
            اقرأ {withoutNote(b.title)}
          </Txt>
          <Icon d={ICON.forward} size={16} color={t.primary} sw={2.2} directional />
        </Press>
      ))}
      <Txt size={15} color={t.body} lh={1.8}>
        {info.description}
      </Txt>
      <View style={{ gap: 4 }}>
        {info.keyTopics.map((topic) => (
          <Txt key={topic} size={15} color={t.body} lh={1.8}>
            • {topic}
          </Txt>
        ))}
      </View>
      <Txt size={15} color={t.muted} lh={1.7}>
        الشرح: {info.referenceCommentary}
      </Txt>
    </Card>
  ) : null;

  if (!lessons.length) {
    return (
      <Screen>
        <BackLink label={stageLabel} href="/academy" />
        <Title>{subject.name}</Title>
        <Lead size={15}>
          تُنشر دروس هذه المادة ({lessonCountLabel(planned)}) هنا بعد إعدادها ومراجعتها من الإشراف العلمي.
        </Lead>
        {infoCard}
      </Screen>
    );
  }

  const states = lessonStates(lessons, passed);
  const doneN = states.filter((s) => s.state === 'done').length;
  const pct = Math.round((doneN / lessons.length) * 100);
  const passPct = lessons[0].quiz.passPct;

  return (
    <Screen
      noTopPad
      gap={10}
      header={
        <View style={isWebWide ? { paddingHorizontal: 32, paddingTop: 14, paddingBottom: 4 } : undefined}>
          <Hero
            radius={isWebWide ? 20 : 0}
            pad={0}
            style={
              isWebWide
                ? {
                    borderRadius: 20,
                    paddingTop: 18,
                    paddingBottom: 18,
                    paddingHorizontal: 22,
                    gap: 8,
                    borderWidth: 1,
                    borderColor: 'rgba(196,166,106,0.35)',
                  }
                : {
                    borderBottomLeftRadius: 28,
                    borderBottomRightRadius: 28,
                    paddingTop: top,
                    paddingBottom: 20,
                    paddingHorizontal: 20,
                    gap: 8,
                  }
            }>
            <BackLink label={stageLabel} href="/academy" color={gc} />
            <Txt font="display" size={30} weight={700} color="#FFFFFF" accessibilityRole="header">
              {subject.name}
            </Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <ProgressBar value={pct} light />
              </View>
              <Txt size={15} color="#FFFFFF">
                {doneN} من {lessonCountLabel(lessons.length)}
              </Txt>
            </View>
            <Txt size={15} color="#CFE0DA">
              النجاح المطلوب في كل اختبار: {passPct}%
            </Txt>
          </Hero>
        </View>
      }>
      {infoCard}

      <Txt size={20} weight={700} accessibilityRole="header" style={{ marginTop: 6 }}>
        الدروس
      </Txt>

      <Card variant="app" radius={20} pad={0} style={{ overflow: 'hidden' }}>
        {states.map(({ lesson, state }, i) => (
          <LessonRow key={lesson.code} n={i + 1} title={lesson.title} state={state} onPress={() => router.navigate(`/academy/lesson/${lesson.code}`)} />
        ))}
      </Card>
    </Screen>
  );
}
