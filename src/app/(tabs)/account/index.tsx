/**
 * المزيد — بوابة الحساب والخدمات والأدوات الإسلامية الشاملة.
 * تجمع الملف الشخصي، الإحصائيات، دفتر الفوائد، وجميع الأدوات والعبادات الإسلامية (+20 خدمة).
 */
import { useRouter, type Href } from 'expo-router';
import { Platform, View } from 'react-native';

import { Card } from '@/components/core/Card';
import { Icon } from '@/components/core/Icon';
import { RowGroup, type Row } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { Hero } from '@/components/layout/Hero';
import { Screen, Title, WebGrid } from '@/components/layout/Screen';
import { DEVELOPER_INFO } from '@/data/credits';
import { ICON, NAMES_OF_ALLAH_COUNT } from '@/data/structural';
import { useAcademy } from '@/features/academy/useAcademy';
import { S } from '@/features/admin/strings';
import { useStaffRole } from '@/features/admin/useIsStaff';
import { useSession } from '@/services/auth';
import { useInbox } from '@/services/inbox';
import { useApp } from '@/state/app-store';
import { useAppUpdater } from '@/features/updater/useAppUpdater';
import { CURRENT_APP_VERSION } from '@/services/updater';
import { useTheme } from '@/theme/theme';

interface ToolItem {
  id: string;
  label: string;
  href: Href;
  value?: string;
}

interface ToolSection {
  title: string;
  items: ToolItem[];
}

const ISLAMIC_SECTIONS: ToolSection[] = [
  {
    title: 'العقيدة والتوحيد والمنهج الحق',
    items: [
      {
        id: 'tawheed-gateways',
        label: 'بوابات التوحيد واليقين',
        href: '/tawheed' as Href,
        value: '٧ بوابات',
      },
      {
        id: 'names',
        label: 'أسماء الله الحسنى الثابتة',
        href: '/names' as Href,
        value: `${NAMES_OF_ALLAH_COUNT} اسمًا`,
      },
      {
        id: 'terms',
        label: 'معجم المصطلحات الشرعية',
        href: '/terms' as Href,
      },
    ],
  },
  {
    title: 'العبادات والأذكار اليومية',
    items: [
      {
        id: 'tasbeeh',
        label: 'المسبحة الإلكترونية',
        href: '/tasbeeh' as Href,
      },
      {
        id: 'sunan',
        label: 'السنن النبوية اليومية',
        href: '/sunan' as Href,
      },
      {
        id: 'adhkar',
        label: 'أذكار المسلم الشاملة',
        href: '/prayer' as Href,
      },
      {
        id: 'duas',
        label: 'الأدعية المأثورة الجامعة',
        href: '/duas' as Href,
      },
    ],
  },
  {
    title: 'القرآن الكريم وتدبره',
    items: [
      {
        id: 'khatmah',
        label: 'متابع ختمة القرآن الكريم',
        href: '/quran/khatmah' as Href,
      },
      {
        id: 'vocab',
        label: 'مفردات وغريب القرآن',
        href: '/quran/vocab' as Href,
      },
      {
        id: 'tajweed',
        label: 'أحكام التجويد العملية',
        href: '/quran/tajweed' as Href,
      },
    ],
  },
  {
    title: 'الصلاة والتقويم والمواقيت',
    items: [
      {
        id: 'qibla',
        label: 'بوصلة القبلة ومواقيت الصلاة',
        href: '/prayer' as Href,
      },
      {
        id: 'kaaba',
        label: 'الكعبة المشرفة ثلاثية الأبعاد',
        href: '/prayer/kaaba' as Href,
      },
      {
        id: 'hijri',
        label: 'التقويم الهجري والمناسبات',
        href: '/hijri' as Href,
      },
    ],
  },
  {
    title: 'المتابعة والإثراء العلمي',
    items: [
      {
        id: 'stats',
        label: 'لوحة الإحصائيات الشاملة',
        href: '/stats' as Href,
      },
      {
        id: 'quotes',
        label: 'أقوال وحكم العلماء',
        href: '/quotes' as Href,
      },
      {
        id: 'sharia',
        label: 'الموسوعة الشرعية',
        href: '/sharia' as Href,
      },
      {
        id: 'stories',
        label: 'قصص الأنبياء والصحابة',
        href: '/stories' as Href,
      },
      {
        id: 'guide',
        label: 'كيف تستفيد من تطبيق بصيرة؟',
        href: '/guide' as Href,
      },
    ],
  },
];

export default function AccountScreen() {
  const { t, pc, gc, dark } = useTheme();
  const router = useRouter();
  const ac = useAcademy();
  const pname = useApp((s) => s.pname);
  const notes = useApp((s) => s.notes);
  const fs = useApp((s) => s.fs);
  const certs = useApp((s) => s.certificates);
  const attempts = useApp((s) => s.attempts);
  const set = useApp((s) => s.set);
  const { session } = useSession();
  const quizzes = Object.keys(attempts).length;
  const inbox = useInbox();
  const staffRole = useStaffRole();

  const settingsRows: Row[] = [
    ...(staffRole
      ? [{ label: 'لوحة الإدارة والتحكم', value: S.ar.roleN[staffRole], onPress: () => router.push('/admin') }]
      : []),
    ...(Platform.OS === 'android'
      ? [{ label: 'التحقق من وجود تحديثات', value: `v${CURRENT_APP_VERSION}`, onPress: () => useAppUpdater.getState().checkUpdate(false) }]
      : []),
    { label: 'الإشعارات', value: inbox.unread ? `${inbox.unread} جديد` : '', onPress: () => router.navigate('/account/notifications') },
    { label: 'حجم الخط', value: ['عادي', 'كبير', 'أكبر'][fs], onPress: () => set({ fs: ((fs + 1) % 3) as 0 | 1 | 2 }), inline: true },
    { label: 'الوضع الليلي', value: dark ? 'مفعّل' : 'متوقف', onPress: () => set({ dark: !dark }), inline: true },
    { label: 'إعدادات الحساب والمزامنة', value: '', onPress: () => router.navigate('/account/settings') },
  ];

  return (
    <Screen gap={16} padBottom={32}>
      <Title>المزيد</Title>

      <WebGrid cols={2} gap={16}>
        {/* User Profile Hero */}
        <Hero radius={20} pad={18} diamond={{ size: 110, left: -30, top: -30 }} style={{ gap: 14, justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#FAF8F2', alignItems: 'center', justifyContent: 'center' }}>
              <Txt size={24} weight={700} color={pc}>
                {(pname || 'ط').trim().charAt(0) || 'ط'}
              </Txt>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Txt size={20} weight={600} color="#FFFFFF">
                {pname || 'طالب العلم'}
              </Txt>
              <Txt size={15} weight={600} color={gc}>
                {staffRole ? S.ar.roleN[staffRole] : `المرحلة الأولى · ${ac.totalPassed ? 'متعلّم' : 'مبتدئ'}`}
              </Txt>
              {session?.user.email ? (
                <Txt size={13} color="#CFE0DA" ltr numberOfLines={1} style={{ alignSelf: 'flex-start' }}>
                  {session.user.email}
                </Txt>
              ) : null}
            </View>
          </View>
          {!session ? (
            <Press
              onPress={() => router.push('/auth/sign-in')}
              accessibilityRole="button"
              label="تسجيل الدخول"
              style={{
                height: 42,
                borderRadius: 14,
                backgroundColor: '#FAF8F2',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}>
              <Icon d={ICON.user} size={17} color={pc} sw={2.1} />
              <Txt size={15} weight={700} color={pc}>
                تسجيل الدخول أو إنشاء حساب
              </Txt>
            </Press>
          ) : null}
        </Hero>

        <View style={{ gap: 12, justifyContent: 'center' }}>
          <Card variant="app" pad={16} style={{ flexDirection: 'row' }}>
            {[
              { n: ac.totalPassed, l: 'درس مكتمل' },
              { n: quizzes, l: 'اختبار مُؤدّى' },
            ].map((x) => (
              <View key={x.l} style={{ flex: 1, alignItems: 'center' }}>
                <Txt size={24} weight={700} color={t.primary}>
                  {x.n}
                </Txt>
                <Txt size={13} color={t.muted}>
                  {x.l}
                </Txt>
              </View>
            ))}
          </Card>
          <RowGroup
            rows={[
              { label: 'دفتر الفوائد', value: String(notes.length), onPress: () => router.navigate('/account/notebook') },
              { label: 'المحفوظات', onPress: () => router.navigate('/account/memorized') },
              { label: 'الشهادات', value: String(certs.length), onPress: () => router.navigate('/account/certificates') },
            ]}
          />
        </View>
      </WebGrid>

      <WebGrid cols={2} gap={24} align="start" style={{ marginTop: 8 }}>
        {ISLAMIC_SECTIONS.map((section) => (
          <View key={section.title} style={{ gap: 10 }}>
            <Txt font="display" size={20} weight={700} accessibilityRole="header">
              {section.title}
            </Txt>
            <RowGroup rows={section.items.map((x) => ({ label: x.label, value: x.value, onPress: () => router.navigate(x.href) }))} />
          </View>
        ))}
        <View style={{ gap: 10 }}>
          <Txt font="display" size={20} weight={700} accessibilityRole="header">
            إعدادات التطبيق
          </Txt>
          <RowGroup rows={settingsRows.map((x) => ({ ...x, a11y: `${x.label}${x.value ? ` · ${x.value}` : ''}` }))} />
        </View>
      </WebGrid>

      <Press onPress={() => router.navigate('/account/settings/funding')} label="عن المطور ودعم المشروع" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
        <Txt size={15} weight={600} color={t.primary} align="center">
          تطبيق «بصيرة» صدقة جارية مجانية بلا إعلانات
        </Txt>
        <Txt size={13} color={t.muted} align="center">
          {`${DEVELOPER_INFO.arabicTitle}: ${DEVELOPER_INFO.name} · للمساهمة والدعم`}
        </Txt>
      </Press>
    </Screen>
  );
}
