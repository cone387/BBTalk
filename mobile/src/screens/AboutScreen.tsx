import { UI } from '../theme/materials';
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, ActivityIndicator, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { xAlert } from '../utils/crossAlert';
import { checkForUpdates } from '../utils/versionChecker';
import { getApiBaseUrl } from '../config';
import Constants from 'expo-constants';
import PrivacyPolicyModal from '../components/PrivacyPolicyModal';
import SupportModal from '../components/SupportModal';
import { getAppIcpNumber, MIIT_BEIAN_URL } from '../constants/icp';

export default function AboutScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const c = theme.colors;
  const version = Constants.expoConfig?.version || '1.1.0';
  const buildNumber = Constants.platform?.ios?.buildNumber || Constants.expoConfig?.ios?.buildNumber || '1';
  const appIcpNumber = getAppIcpNumber();
  const [checking, setChecking] = useState(false);
  const [showPrivacyPolicy, setShowPrivacyPolicy] = useState(false);
  const [showSupport, setShowSupport] = useState(false);

  const handleCheckUpdate = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const result = await checkForUpdates(true);
      if (result === 'current') xAlert('检查完成', '当前已是最新版本');
      else if (result === 'error') xAlert('检查失败', '暂时无法获取版本信息，请检查网络后重试');
      else if (result === 'unavailable') xAlert('当前已是最新', '当前为 TestFlight 测试版或暂未上架商店，请通过 TestFlight 查看更新。');
    } catch {
      xAlert('检查失败', '暂时无法获取版本信息，请稍后重试');
    } finally {
      setChecking(false);
    }
  };

  const rows: Array<{
    key: string;
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    subtitle: string;
    loading?: boolean;
    onPress: () => void;
  }> = [
    {
      key: 'update',
      icon: 'refresh-outline',
      title: checking ? '正在检查...' : '检查更新',
      subtitle: '检查是否有新版本可用',
      loading: checking,
      onPress: handleCheckUpdate,
    },
    {
      key: 'privacy-policy',
      icon: 'shield-checkmark',
      title: '隐私政策',
      subtitle: '查看数据收集与使用说明',
      onPress: () => setShowPrivacyPolicy(true),
    },
    {
      key: 'support',
      icon: 'help-circle-outline',
      title: '联系支持',
      subtitle: '账号问题、使用帮助与意见反馈',
      onPress: () => setShowSupport(true),
    },
    {
      key: 'github',
      icon: 'logo-github',
      title: 'GitHub 仓库',
      subtitle: '查看源代码和提交反馈',
      onPress: () => Linking.openURL('https://github.com/cone387/BBTalk').catch(() => xAlert('无法打开仓库', '请检查网络后重试')),
    },
  ];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: c.background }]}
      contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, width: '100%', maxWidth: 760, alignSelf: 'center' }}
    >
      <View style={[styles.logoCard, { backgroundColor: c.cardBg }]}>
        <Image source={require('../../assets/icon.png')} style={styles.logoIcon} accessibilityLabel="BBTalk 图标" />
        <Text style={[styles.appName, { color: c.text }]}>BBTalk</Text>
        <Text style={[styles.versionText, { color: c.textSecondary }]}>版本 {version} (Build {buildNumber})</Text>
        <Text style={[styles.descText, { color: c.textTertiary }]}>记录生活的点滴碎碎念</Text>
      </View>

      <View style={[styles.groupCard, { backgroundColor: c.cardBg }]}>
        {rows.map((row, idx) => (
          <React.Fragment key={row.key}>
            {idx > 0 && <View style={[styles.divider, { backgroundColor: c.borderLight }]} />}
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.actionRow}
              activeOpacity={0.7}
              onPress={row.onPress}
              disabled={row.loading}
            >
              <View style={[styles.actionIcon, { backgroundColor: c.primaryLight }]}>
                {row.loading ? <ActivityIndicator size="small" color={c.primary} /> : <Ionicons name={row.icon} size={20} color={c.primary} />}
              </View>
              <View style={styles.actionInfo}>
                <Text style={[styles.actionTitle, { color: c.text }]}>{row.title}</Text>
                <Text style={[styles.actionSub, { color: c.textSecondary }]}>{row.subtitle}</Text>
              </View>
              {!row.loading && <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />}
            </TouchableOpacity>
          </React.Fragment>
        ))}
      </View>

      <Text style={[styles.copyright, { color: c.textTertiary }]}>
        © 2024-2026 BBTalk{'\n'}Made with ❤️
      </Text>
      {!!appIcpNumber && (
        <TouchableOpacity
          accessibilityRole="link"
          accessibilityLabel={`ICP 备案号 ${appIcpNumber}`}
          style={styles.icpLink}
          activeOpacity={0.7}
          onPress={() =>
            Promise.resolve(Linking.openURL(MIIT_BEIAN_URL)).catch(() =>
              xAlert('无法打开备案查询页', '请检查网络后重试')
            )
          }
        >
          <Text style={[styles.icpText, { color: c.textTertiary }]}>
            ICP 备案号：{appIcpNumber}
          </Text>
        </TouchableOpacity>
      )}
      <PrivacyPolicyModal visible={showPrivacyPolicy} onClose={() => setShowPrivacyPolicy(false)} />
      <SupportModal visible={showSupport} onClose={() => setShowSupport(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  logoCard: {
    borderRadius: UI.radius.card, padding: 28, alignItems: 'center', marginBottom: 14,
  },
  logoIcon: { width: 72, height: 72, borderRadius: UI.radius.card, overflow: 'hidden', marginBottom: 14 },
  appName: { fontSize: 22, fontWeight: '700' },
  versionText: { fontSize: 14, marginTop: 4 },
  descText: { fontSize: 13, marginTop: 6 },
  groupCard: {
    borderRadius: UI.radius.card, overflow: 'hidden',
  },
  divider: { height: 0.5, marginHorizontal: 16 },
  actionRow: { flexDirection: 'row', alignItems: 'center', padding: 15, minHeight: UI.touch },
  actionIcon: { width: 38, height: 38, borderRadius: 11, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  actionInfo: { flex: 1 },
  actionTitle: { fontSize: 15, fontWeight: '600' },
  actionSub: { fontSize: 12, marginTop: 2 },
  copyright: { textAlign: 'center', fontSize: 12, marginTop: 22, lineHeight: 20 },
  icpLink: { alignItems: 'center', paddingVertical: 8, minHeight: 36, justifyContent: 'center' },
  icpText: { textAlign: 'center', fontSize: 12, textDecorationLine: 'underline' },
});
