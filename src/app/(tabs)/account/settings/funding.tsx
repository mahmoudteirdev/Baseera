/** عن المطور ودعم المشروع والشفافية — developer credits, email support, app sharing, and funding transparency. */
import { Linking, Share, View } from 'react-native';

import { Button } from '@/components/core/Button';
import { Card } from '@/components/core/Card';
import { Icon } from '@/components/core/Icon';
import { IconTile, PendingSlot } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { BackLink, Lead, Screen, Title } from '@/components/layout/Screen';
import { DEVELOPER_INFO, developerMailtoUrl } from '@/data/credits';
import { DEFAULT_FUNDING } from '@/data/defaults';
import { ICON } from '@/data/structural';
import { CURRENT_APP_VERSION } from '@/services/updater';
import { useContent } from '@/state/content-store';
import { useUi } from '@/state/ui-store';
import { useTheme } from '@/theme/theme';

const HEADINGS = ['مصادر التمويل', 'المصروفات', 'التقارير الدورية'];

export default function Funding() {
  const { t, pc, gc, r, lhBody } = useTheme();
  const flash = useUi((s) => s.flash);
  const page = useContent((s) => s.pages.funding) ?? DEFAULT_FUNDING;
  const sections = page?.sections ?? HEADINGS.map((heading) => ({ heading, body: '' }));

  const openMail = async (withSupportTemplate: boolean) => {
    const url = developerMailtoUrl(withSupportTemplate);
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        flash(`البريد الإلكتروني: ${DEVELOPER_INFO.email}`);
      }
    } catch {
      flash(`البريد الإلكتروني: ${DEVELOPER_INFO.email}`);
    }
  };

  const shareApp = async () => {
    try {
      await Share.share({
        message: `تطبيق «بصيرة» — القرآن الكريم، الأذكار، المواقيت، والعلم الشرعي المؤصل مجاناً بالكامل:\n${DEVELOPER_INFO.githubUrl}/releases`,
      });
    } catch {
      flash('تعذّر فتح نافذة المشاركة الآن');
    }
  };

  return (
    <Screen gap={14}>
      <BackLink label="الإعدادات" href="/account/settings" />
      <Title>عن المطور ودعم المشروع</Title>
      <Lead>بصيرة مشروع علمي وإيماني مجاني بالكامل: بلا اشتراكات ولا إعلانات ولا بيع بيانات، نسأل الله أن يجعله صدقةً جارية.</Lead>

      {/* بطاقة بصمة المطور */}
      <Card
        variant="app"
        radius={r(20)}
        pad={16}
        style={{
          gap: 12,
          borderWidth: 1.5,
          borderColor: gc,
          backgroundColor: t.card,
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconTile d={ICON.user} size={46} iconSize={22} bg={t.goldSoft} color={t.goldInk} radius={14} sw={1.9} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt size={12} weight={700} color={t.goldInk}>
              {DEVELOPER_INFO.arabicTitle} · الإصدار {CURRENT_APP_VERSION}
            </Txt>
            <Txt size={18} weight={700} color={t.ink} ltr style={{ alignSelf: 'flex-start' }}>
              {DEVELOPER_INFO.name}
            </Txt>
            <Txt size={13} color={t.muted} ltr selectable style={{ alignSelf: 'flex-start' }}>
              {DEVELOPER_INFO.email}
            </Txt>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Press
            onPress={() => openMail(false)}
            label={`مراسلة ${DEVELOPER_INFO.email}`}
            style={{
              flex: 1,
              minWidth: 140,
              minHeight: 40,
              borderRadius: r(12),
              backgroundColor: t.soft,
              borderWidth: 1,
              borderColor: t.line,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              paddingHorizontal: 10,
            }}>
            <Icon d={ICON.heart} size={15} color={t.primary} sw={2} />
            <Txt size={13} weight={700} color={t.primary}>
              تواصل مع المطور
            </Txt>
          </Press>
          <Press
            onPress={() => Linking.openURL(DEVELOPER_INFO.githubUrl).catch(() => {})}
            label="مشروع بصيرة على GitHub"
            style={{
              minHeight: 40,
              paddingHorizontal: 14,
              borderRadius: r(12),
              backgroundColor: t.bg,
              borderWidth: 1,
              borderColor: t.line,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}>
            <Icon d={ICON.link} size={15} color={t.ink} sw={2} />
            <Txt size={13} weight={600} color={t.ink} ltr>
              GitHub
            </Txt>
          </Press>
        </View>
      </Card>

      {/* بطاقة الدعم والمساهمة عبر البريد الإلكتروني */}
      <Card
        variant="app"
        radius={r(20)}
        pad={16}
        style={{
          gap: 12,
          backgroundColor: t.soft,
          borderWidth: 1,
          borderColor: t.line,
        }}>
        <View style={{ gap: 4 }}>
          <Txt size={17} weight={700} color={pc}>
            المساهمة ودعم استمرار «بصيرة»
          </Txt>
          <Txt size={14} color={t.ink} lh={1.75}>
            للمساهمة في تكاليف الخوادم والتشغيل والوقف التقني، يمكنك التواصل مباشرةً مع المطور عبر البريد الإلكتروني التالي (كما يمكنك الضغط مطوّلاً على البريد لنسخه):
          </Txt>
          <Txt size={14} weight={700} color={pc} ltr selectable style={{ alignSelf: 'flex-start', paddingVertical: 2 }}>
            {DEVELOPER_INFO.email}
          </Txt>
        </View>

        <Button onPress={() => openMail(true)}>
          مراسلة البريد للمساهمة والدعم
        </Button>

        <Button variant="secondary" onPress={shareApp}>
          مشاركة التطبيق كصدقة جارية
        </Button>
      </Card>

      {sections.map((x) => (
        <Card key={x.heading} variant="app" style={{ gap: 8 }}>
          <Txt size={17} weight={700} color={t.primary}>
            {x.heading}
          </Txt>
          {x.body ? (
            <Txt size={16} lh={lhBody}>
              {x.body}
            </Txt>
          ) : (
            <PendingSlot>تُنشر هنا البيانات المعتمدة من إدارة المشروع.</PendingSlot>
          )}
        </Card>
      ))}
    </Screen>
  );
}
