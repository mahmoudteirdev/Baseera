/**
 * مسار بوابات التوحيد واليقين — Tawheed & Sunnah Gateways Roadmap
 * عرض تفاعلي للبوابات السبع مع الأقفال ومعدل التقدم والأوسمة
 */
import { useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import { Card } from '@/components/core/Card';
import { Icon, LockIcon } from '@/components/core/Icon';
import { Press } from '@/components/core/Press';
import { ProgressBar } from '@/components/core/ProgressBar';
import { Txt } from '@/components/core/Txt';
import { RoundBackHeader, Screen, useTopPad } from '@/components/layout/Screen';
import { ICON } from '@/data/structural';
import { TAWHEED_GATES, type TawheedGate } from '@/data/tawheedGatewaysData';
import { useTawheed } from '@/state/tawheed-store';
import { useTheme } from '@/theme/theme';

export default function TawheedRoadmapScreen() {
  const { t, gc, dark } = useTheme();
  const top = useTopPad();
  const router = useRouter();
  const unlockedGates = useTawheed((s) => s.unlockedGates);
  const completedGates = useTawheed((s) => s.completedGates);
  const quizScores = useTawheed((s) => s.quizScores);

  const completedCount = Object.keys(completedGates).length;
  const totalGates = TAWHEED_GATES.length;
  const progressRatio = totalGates > 0 ? (completedCount / totalGates) * 100 : 0;
  const isMastered = completedCount >= totalGates;

  const handleGatePress = (gate: TawheedGate, isUnlocked: boolean) => {
    if (!isUnlocked) return;
    router.push({ pathname: '/tawheed/[id]', params: { id: gate.id } });
  };

  return (
    <Screen
      bg={t.bg}
      noTopPad
      padH={16}
      padBottom={48}
      gap={0}
      header={
        <View style={{ paddingTop: top, paddingHorizontal: 16, paddingBottom: 10 }}>
          <RoundBackHeader title="بوابات التوحيد واليقين" href="/" size={24} />
        </View>
      }>
      <StatusBar style={dark ? 'light' : 'dark'} />
        {/* بطاقة التقديم ونسبة الإنجاز */}
        <Card
          pad={18}
          radius={20}
          style={{
            marginBottom: 20,
            borderColor: isMastered ? gc : t.line,
            borderWidth: 1,
            backgroundColor: t.card,
          }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
            <Txt size={17} weight={700} color={t.ink} style={{ flex: 1 }}>
              معالم الدين الحق والطائفة المنصورة
            </Txt>
            <Txt size={15} color={t.muted}>
              {completedCount} من {totalGates}
            </Txt>
          </View>
          <ProgressBar value={progressRatio} label="التقدم في البوابات" />

          {/* وسام الإتقان عند إكمال البوابات */}
          {isMastered && (
            <Txt size={15} weight={700} color={t.goldInk} lh={1.6} style={{ marginTop: 14 }}>
              مبارك! حزت وسام «بصيرة التوحيد واليقين»
            </Txt>
          )}
        </Card>

        <Press
          onPress={() => router.push('/quran/tawheed-verses' as Href)}
          label="بصائر التوحيد في القرآن"
          style={{ marginBottom: 18 }}>
          <Card variant="tint" pad={16} radius={20} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Txt size={17} weight={700} color={t.primary} style={{ flex: 1 }}>
              بصائر التوحيد في القرآن
            </Txt>
            <Txt size={15} color={t.muted}>
              ١٣٨ آية
            </Txt>
            <Icon d={ICON.forward} size={18} color={t.primary} sw={2.2} directional />
          </Card>
        </Press>

        {/* قائمة البوابات السبع التفاعلية */}
        <View style={{ gap: 14 }}>
          {TAWHEED_GATES.map((gate) => {
            const isUnlocked = !!unlockedGates[gate.id];
            const isCompleted = !!completedGates[gate.id];
            const score = quizScores[gate.id];

            return (
              <Press
                key={gate.id}
                onPress={() => handleGatePress(gate, isUnlocked)}
                disabled={!isUnlocked}
                label={`البوابة ${gate.number}: ${gate.title}`}>
                <Card
                  pad={16}
                  radius={20}
                  style={{
                    backgroundColor: isCompleted ? t.soft : isUnlocked ? t.card : t.lockBg,
                    borderColor: isUnlocked && !isCompleted ? gc : t.line,
                    borderWidth: 1,
                  }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, width: '100%' }}>
                    {/* رقم البوابة أو حالة القفل */}
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        flexShrink: 0,
                        borderRadius: 22,
                        backgroundColor: isCompleted ? t.primary : isUnlocked ? t.goldSoft : 'transparent',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: 1,
                        borderColor: isCompleted ? t.primary : isUnlocked ? gc : 'transparent',
                      }}>
                      {isCompleted ? (
                        <Txt size={17} weight={700} color={t.onPrimary}>
                          ✓
                        </Txt>
                      ) : isUnlocked ? (
                        <Txt font="display" size={17} weight={700} color={t.goldInk}>
                          {gate.number}
                        </Txt>
                      ) : (
                        <LockIcon size={20} color={t.muted} />
                      )}
                    </View>

                    {/* تفاصيل البوابة */}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Txt size={17} weight={700} color={isUnlocked ? t.ink : t.muted}>
                        {gate.title}
                      </Txt>
                      <Txt size={15} color={t.muted} lh={1.5} style={{ marginTop: 2 }}>
                        {gate.subtitle}
                      </Txt>
                      {isCompleted && (
                        <Txt size={13} weight={600} color={t.primary} style={{ marginTop: 4 }}>
                          مكتملة · {score ?? 100}%
                        </Txt>
                      )}
                    </View>
                  </View>
                </Card>
              </Press>
            );
          })}
        </View>
    </Screen>
  );
}
