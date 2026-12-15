import React, { useState } from 'react';
import { Linking, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { UI } from '../theme/materials';

interface Props {
  visible: boolean;
  onClose: () => void;
}

const SUPPORT_EMAIL = 'cone@cone387.top';

const FAQ_ITEMS = [
  {
    q: '忘记密码或收不到验证码怎么办？',
    a: '请在登录页点击「忘记密码」通过注册邮箱重置；若未收到验证码邮件，请检查垃圾邮件箱或联系服务管理员确认邮件发送配置。',
  },
  {
    q: '如何备份或迁移自己的记录？',
    a: '前往「我的 → 备份与导出」，支持导出 JSON 或包含图片/音视频附件的完整 ZIP 压缩包，随时保留自己的本地副本。',
  },
  {
    q: '如何开启或调整防窥模式？',
    a: '前往「我的 → 防窥设置」，可按需设置自动锁定超时、切换应用锁定、隐藏后台预览以及在标签管理中配置「防窥下可见」标签。',
  },
  {
    q: '如何永久删除账号？',
    a: '前往「我的 → 账号与安全 → 危险操作 → 删除账号」，验证登录密码后即可立即永久清除账号及所有关联数据。',
  },
];

export default function SupportModal({ visible, onClose }: Props) {
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const [copied, setCopied] = useState(false);

  const copyEmail = async () => {
    try {
      const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard');
      await Clipboard.setStringAsync(SUPPORT_EMAIL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore clipboard failures */
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <View style={[styles.header, { backgroundColor: c.surface, borderBottomColor: c.borderLight }]}>
          <Text style={[styles.headerTitle, { color: c.text }]}>帮助与支持</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="关闭帮助与支持"
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: c.surfaceSecondary }]}
          >
            <Ionicons name="close" size={18} color={c.textSecondary} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}>
          <View style={[styles.contactCard, { backgroundColor: c.cardBg, borderColor: c.borderLight }]}>
            <View style={styles.contactHead}>
              <View style={[styles.iconWrap, { backgroundColor: c.primaryLight }]}>
                <Ionicons name="mail-outline" size={20} color={c.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.contactTitle, { color: c.text }]}>联系支持</Text>
                <Text selectable style={[styles.contactEmail, { color: c.textSecondary }]}>{SUPPORT_EMAIL}</Text>
              </View>
            </View>
            <Text style={[styles.contactHint, { color: c.textTertiary }]}>
              遇到账号问题、数据咨询或功能建议，欢迎发邮件联系我们，通常会在 1–2 个工作日内回复。
            </Text>
            <View style={styles.contactActions}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="复制支持邮箱"
                onPress={() => { void copyEmail(); }}
                style={[styles.actionBtn, { borderColor: c.border, backgroundColor: c.surfaceSecondary }]}
              >
                <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={15} color={c.primary} />
                <Text style={[styles.actionBtnText, { color: c.primary }]}>{copied ? '已复制邮箱' : '复制邮箱'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="发送邮件给支持"
                onPress={() => { void Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => {}); }}
                style={[styles.actionBtn, { borderColor: c.primary, backgroundColor: c.primary }]}
              >
                <Ionicons name="send-outline" size={15} color="#fff" />
                <Text style={[styles.actionBtnText, { color: '#fff' }]}>发送邮件</Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={[styles.sectionLabel, { color: c.textSecondary }]}>常见问题</Text>
          {FAQ_ITEMS.map(item => (
            <View key={item.q} style={[styles.faqCard, { backgroundColor: c.cardBg, borderColor: c.borderLight }]}>
              <Text style={[styles.faqQ, { color: c.text }]}>{item.q}</Text>
              <Text style={[styles.faqA, { color: c.textSecondary }]}>{item.a}</Text>
            </View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 0.5,
  },
  headerTitle: { fontSize: 17, fontWeight: '600' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: 16,
    gap: 12,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  contactCard: {
    borderRadius: UI.radius.card,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  contactHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  contactTitle: { fontSize: 15, fontWeight: '600' },
  contactEmail: { fontSize: 13, marginTop: 2 },
  contactHint: { fontSize: 12.5, lineHeight: 19 },
  contactActions: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    borderRadius: UI.radius.pill,
    borderWidth: 1,
  },
  actionBtnText: { fontSize: 13.5, fontWeight: '600' },
  sectionLabel: { fontSize: 13, fontWeight: '600', marginLeft: 4, marginTop: 4 },
  faqCard: {
    borderRadius: UI.radius.card,
    borderWidth: 1,
    padding: 15,
    gap: 6,
  },
  faqQ: { fontSize: 14.5, fontWeight: '600' },
  faqA: { fontSize: 13, lineHeight: 20 },
});
