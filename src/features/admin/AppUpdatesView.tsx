/**
 * AppUpdatesView — GitHub Releases Monitor & Updater Diagnostics for Admin Console.
 */
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useAppUpdater } from '@/features/updater/useAppUpdater';
import {
  CURRENT_APP_VERSION,
  CURRENT_VERSION_CODE,
  fetchLatestGitHubRelease,
  GITHUB_ACTIONS_PAGE,
  GITHUB_RELEASES_PAGE,
  isNewerVersion,
  type AppUpdateData,
} from '@/services/updater';
import { useUi } from '@/state/ui-store';

import { Btn, C, Card, P, T, Title } from './ui';

export function AppUpdatesView() {
  const flash = useUi((s) => s.flash);
  const [latestRelease, setLatestRelease] = useState<AppUpdateData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadLatest = async () => {
    setLoading(true);
    try {
      const val = await fetchLatestGitHubRelease();
      setLatestRelease(val);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchLatestGitHubRelease()
      .then((val) => {
        if (active) setLatestRelease(val);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const hasNewer = latestRelease ? isNewerVersion(latestRelease.latestVersion, CURRENT_APP_VERSION) : false;
  const sizeMb =
    latestRelease?.fileSizeBytes && latestRelease.fileSizeBytes > 0
      ? `${(latestRelease.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB`
      : null;

  const handlePreview = () => {
    const target = latestRelease ?? {
      latestVersion: CURRENT_APP_VERSION,
      latestVersionCode: CURRENT_VERSION_CODE + 1,
      apkUrl: GITHUB_RELEASES_PAGE,
      releaseNotes: 'معاينة نافذة التحديث المباشر من GitHub Releases.',
      isMandatory: false,
    };
    useAppUpdater.setState({
      updateData: target,
      modalVisible: true,
    });
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 18, gap: 16 }}>
      <View style={{ gap: 4 }}>
        <Title>مركز تحديثات التطبيق (GitHub Releases)</Title>
        <T color={C.sub}>
          يعتمد التطبيق الآن حصرياً على GitHub Releases للتحقق من أحدث نسخة APK وتنزيلها دون أي تدخل يدوي في Supabase.
        </T>
      </View>

      <Card style={{ padding: 16, gap: 8, backgroundColor: C.white, borderRadius: 14 }}>
        <T w={700} size={15} color={C.green}>
          الإصدار المثبّت على هذا الجهاز
        </T>
        <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
          <T size={13} color={C.sub}>
            الإصدار الحالي: <T w={600} color={C.ink}>{`v${CURRENT_APP_VERSION}`}</T>
          </T>
          <T size={13} color={C.sub}>
            رمز البناء: <T w={600} color={C.ink}>{String(CURRENT_VERSION_CODE)}</T>
          </T>
        </View>
      </Card>

      <Card style={{ padding: 16, gap: 10, backgroundColor: C.white, borderRadius: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T w={700} size={15} color={C.gold}>
            أحدث إصدار منشور على GitHub
          </T>
          <P label="تحديث" onPress={loadLatest} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
            <T size={12} color={C.green}>
              {loading ? 'جارٍ الفحص…' : 'فحص الآن ↻'}
            </T>
          </P>
        </View>

        {latestRelease ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
              <T size={13} color={C.sub}>
                رقم الإصدار: <T w={700} color={C.green}>{`v${latestRelease.latestVersion}`}</T>
              </T>
              {sizeMb && (
                <T size={13} color={C.sub}>
                  حجم APK: <T w={600} color={C.ink}>{sizeMb}</T>
                </T>
              )}
              <T size={13} color={C.sub}>
                الحالة:{' '}
                <T w={700} color={hasNewer ? C.gold : C.green}>
                  {hasNewer ? 'يتوفر تحديث أحدث للمستخدمين' : 'مطابق أو أقدم من نسختك ✓'}
                </T>
              </T>
            </View>

            <T size={12} color={C.sub} numberOfLines={2}>
              {latestRelease.releaseNotes}
            </T>

            <T size={11} color={C.faint} numberOfLines={1}>
              {latestRelease.apkUrl}
            </T>

            {latestRelease.releasedAt && (
              <T size={11} color={C.faint}>
                تاريخ الإصدار: {new Date(latestRelease.releasedAt).toLocaleString('ar')}
              </T>
            )}
          </View>
        ) : (
          <T size={13} color={C.sub}>
            {loading ? 'جارٍ الاتصال بـ GitHub Releases…' : 'تعذر جلب أحدث إصدار من GitHub في هذه اللحظة.'}
          </T>
        )}

        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
          <Btn
            label="فحص وتحديث التطبيق"
            kind="p"
            onPress={() => {
              useAppUpdater.getState().checkUpdate(false).catch(() => flash('تعذر فحص التحديثات.'));
            }}
          />
          <Btn label="معاينة نافذة التحديث" kind="s" onPress={handlePreview} />
          <Btn label="GitHub Releases ↗" kind="s" onPress={() => Linking.openURL(GITHUB_RELEASES_PAGE)} />
          <Btn label="GitHub Actions ↗" kind="s" onPress={() => Linking.openURL(GITHUB_ACTIONS_PAGE)} />
        </View>
      </Card>
    </ScrollView>
  );
}
