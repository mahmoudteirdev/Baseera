/**
 * دليل بصيرة الإيماني — Roadmap & User Guide
 * مرجع إرشادي شامل يوضح للمستخدم خريطة السير المتكاملة بين العقيدة، والدروس، والعبادة اليومية
 */
import { type Href, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import { Button } from '@/components/core/Button';
import { Card } from '@/components/core/Card';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { RoundBackHeader, Screen, useTopPad } from '@/components/layout/Screen';
import { useTheme } from '@/theme/theme';

export default function GuideScreen() {
  const { t, r, dark } = useTheme();
  const top = useTopPad();
  const router = useRouter();

  return (
    <Screen
      bg={t.bg}
      noTopPad
      padH={16}
      padBottom={40}
      gap={16}
      header={
        <View style={{ paddingTop: top, paddingHorizontal: 16, paddingBottom: 10 }}>
          <RoundBackHeader title="دليل بصيرة الإيماني" href="/" size={20} />
        </View>
      }>
      <StatusBar style={dark ? 'light' : 'dark'} />
        {/* البطاقة الترحيبية الكبرى */}
        <Card
          pad={20}
          radius={20}
          style={{
            backgroundColor: t.soft,
            gap: 10,
          }}>
          <Txt font="display" size={24} weight={700} lh={1.4} color={t.ink}>
            كيف تستفيد من تطبيق «بصيرة»؟
          </Txt>
          <Txt size={15} color={t.ink} lh={1.7}>
            صُمم تطبيق «بصيرة» ليكون منصة متكاملة ورفيقاً يومياً للمسلم في رحلته إلى الله؛ يجمع بين صيانة الأصل والعقيدة، والتدرج في طلب العلم المؤصل، وعمارة الأوقات بالعبادة والذكر من الكتاب وصحيح السنة بفهم سلف الأمة.
          </Txt>
        </Card>

        {/* 1. المحطة الأولى: بوابات التوحيد */}
        <Card pad={18} radius={20} style={{ backgroundColor: t.card, borderColor: t.line, borderWidth: 1, gap: 10 }}>
          <Txt size={20} weight={700} color={t.ink}>
            بوابات التوحيد واليقين
          </Txt>

          <Txt size={15} color={t.body} lh={1.7}>
            التوحيد أول واجب على المكلف وآخر واجب. ابدأ رحلتك باجتياز البوابات السبع: معرفة أقسام التوحيد، شروط لا إله إلا الله، التحصن من الشرك ونواقض الإسلام، إفراد الله بالحكم والتحاكم لشريعته، الكفر بالطاغوت، الولاء والبراء، ومعالم الطائفة المنصورة.
          </Txt>

          <Button
            size="md"
            onPress={() => router.push('/tawheed')}
            style={{ marginTop: 4 }}>
            دخول بوابات التوحيد واليقين
          </Button>
        </Card>

        {/* 2. المحطة الثانية: الأكاديمية الشرعية */}
        <Card pad={18} radius={20} style={{ backgroundColor: t.card, borderColor: t.line, borderWidth: 1, gap: 10 }}>
          <Txt size={20} weight={700} color={t.ink}>
            الأكاديمية الشرعية
          </Txt>

          <Txt size={15} color={t.body} lh={1.7}>
            منهج تعليمي منظم مقسم إلى ٤ مراحل متدرجة: من لم يبدأ بعد، المبتدئ، المتوسط، والمتقدم. يدرس الطالب أسبوعياً دروساً مؤصلة في: الفقه، الحديث، التفسير، السيرة، والتزكية، مع بنك أسئلة واختبارات لترسيخ المفاهيم.
          </Txt>

          <Button
            size="md"
            variant="secondary"
            onPress={() => router.push('/academy/map')}
            style={{ marginTop: 4 }}>
            استكشاف خريطة الأكاديمية والدروس
          </Button>
        </Card>

        {/* 3. المحطة الثالثة: العبادة والمحيا اليومي */}
        <Card pad={18} radius={20} style={{ backgroundColor: t.card, borderColor: t.line, borderWidth: 1, gap: 10 }}>
          <Txt size={20} weight={700} color={t.ink}>
            المحيا والعبادة اليومية
          </Txt>

          <Txt size={15} color={t.body} lh={1.7}>
            العلم يهتف بالعمل؛ اجعل بصيرة رفيق يومك: إقامة الصلوات في مواقيتها الدقيقة وتحديد القبلة، ورد القرآن وتفسير السعدي، ومتابعة ختمتك، وأذكار الصباح والمساء بعدادات ذاتية، والمسبحة التفاعلية، ومتابعة السنن الرواتب.
          </Txt>

          {/* أزرار سريعة للأدوات اليومية */}
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
            {([
              { label: 'المصحف والختمة', href: '/quran' },
              { label: 'الأذكار المأثورة', href: '/prayer/adhkar/morning' },
              { label: 'المسبحة الذكية', href: '/tasbeeh' },
              { label: 'مواقيت الصلاة', href: '/prayer' },
            ] satisfies { label: string; href: Href }[]).map((btn, bIdx) => (
              <Press
                key={bIdx}
                onPress={() => router.push(btn.href)}
                label={btn.label}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: r(8),
                  minHeight: 44,
                  justifyContent: 'center',
                  backgroundColor: t.soft,
                }}>
                <Txt size={13} weight={600} color={t.ink}>
                  {btn.label}
                </Txt>
              </Press>
            ))}
          </View>
        </Card>

        {/* 4. المحطة الرابعة: المكتبة والموسوعة الشاملة */}
        <Card pad={18} radius={20} style={{ backgroundColor: t.card, borderColor: t.line, borderWidth: 1, gap: 10 }}>
          <Txt size={20} weight={700} color={t.ink}>
            المكتبة والموسوعة الجامعة
          </Txt>

          <Txt size={15} color={t.body} lh={1.7}>
            مئات أمهات الكتب المحققة والمبوبة، أسماء الله الحسنى الثابتة في القرآن وصحيح السنة مع شواهدها وتفسيرها العقدي والتعبد بها، وموسوعة الأدعية القرآنية والنبوية الجامعة لكل حوائج الدنيا والآخرة تعمل بالكامل بلا إنترنت.
          </Txt>

          <Button
            size="md"
            variant="secondary"
            onPress={() => router.push('/more')}
            style={{ marginTop: 4 }}>
            استعراض الموسوعة والمكتبة كاملة
          </Button>
        </Card>

        {/* وصايا ذهبية لطالب النجاة */}
        <Card
          pad={16}
          radius={20}
          style={{
            backgroundColor: t.card,
            borderColor: t.line,
            borderWidth: 1,
            gap: 8,
          }}>
          <Txt size={15} weight={700} color={t.goldInk}>
            وصايا سلفية للسالك إلى الله
          </Txt>
          <Txt size={15} color={t.ink} lh={1.7}>
            • <Txt size={15} weight={700} color={t.ink}>إخلاص النية:</Txt> تعلم لله وحده لرفع الجهل عن نفسك وعن غيرك.{'\n'}
            • <Txt size={15} weight={700} color={t.ink}>التدرج:</Txt> قليل دائم يثبت في القلب خير من كثير منقطع.{'\n'}
            • <Txt size={15} weight={700} color={t.ink}>مقرنة العلم بالعمل:</Txt> ثمرة التوحيد والعلم الخشية والاستقامة.
          </Txt>
        </Card>
    </Screen>
  );
}
