import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { UI } from '../theme/materials';

interface Props {
  visible: boolean;
  onClose: () => void;
  onAgree?: () => void;
}

const SECTIONS: Array<{ title: string; paragraphs: string[] }> = [
  {
    title: '一、我们收集和使用的信息',
    paragraphs: [
      '1. 账号与邮箱信息：当您注册、登录、找回密码或更换邮箱时，我们会收集您的电子邮箱地址、密码（服务端仅以加盐哈希存储，不保存明文）以及您主动填写的显示名称、头像和个人简介。邮箱用于身份验证及发送 6 位一次性验证码。',
      '2. 个人记录与附件：您主动创建的碎碎念文字、标签、个人评论、欢迎页文案及上传的图片、音频、视频与文件附件，仅用于在您的多台设备间同步与展示。BBTalk 默认仅自己可见，不向其他用户公开展示您的记录。',
      '3. 设备权限（均在您主动触发对应功能时按需申请）：\n• 相机与相册：仅用于拍照、选取图片/视频附件或更换头像。\n• 麦克风与语音识别：仅用于语音录入与语音转文字，音频仅保存于您连接的服务器或自有存储。\n• GPS 位置信息：仅在编辑器点击“添加位置”时获取一次，不后台持续定位。\n• 生物识别（Face ID / 指纹）：仅用于本机防窥锁本地校验，应用不会获取或上传任何生物特征数据。\n• 推送通知（记录提醒）：仅在您主动开启“记录提醒”时收集推送令牌与时区，用于发送每日提醒。',
    ],
  },
  {
    title: '二、数据存储、安全与留存期限',
    paragraphs: [
      '• 所有客户端与服务端通信均通过 HTTPS 加密传输；登录凭据保存于系统安全存储（iOS Keychain / Android Keystore），离线缓存与草稿保存在应用私有沙盒内。',
      '• 您可连接自托管服务器或配置自有 S3 兼容对象存储。我们仅在您的账号存续期间保留您的数据，直至您主动删除记录或永久删除账号。',
    ],
  },
  {
    title: '三、第三方服务与数据共享',
    paragraphs: [
      '• BBTalk 不接入任何第三方广告 SDK、数据分析 SDK 或跨应用追踪技术，不会出售、出租或共享您的个人数据用于广告投放或用户画像。',
      '• 仅在您主动触发对应功能时涉及系统语音识别、Apple APNs / Expo 推送通知服务及服务配置的 SMTP 邮件服务。',
    ],
  },
  {
    title: '四、您的权利与账号删除',
    paragraphs: [
      '• 查阅与导出：您可随时查阅、修改个人资料与历史记录，并在「我的 → 备份与导出」以 JSON 或 ZIP 格式导出完整数据副本。',
      '• 永久删除账号：您可在「我的 → 账号与安全 → 危险操作 → 删除账号」验证密码后立即永久删除账号及全部服务端与本机数据。',
    ],
  },
  {
    title: '五、未成年人保护与联系我们',
    paragraphs: [
      '• 本应用不面向未满 14 周岁的未成年人。如对隐私政策有任何疑问或数据权利请求，请发送邮件至 cone@cone387.top，我们通常会在 1–2 个工作日内回复。',
    ],
  },
];

export default function PrivacyPolicyModal({ visible, onClose, onAgree }: Props) {
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <View style={[styles.header, { backgroundColor: c.surface, borderBottomColor: c.borderLight }]}>
          <Text style={[styles.headerTitle, { color: c.text }]}>隐私政策</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="关闭隐私政策"
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: c.surfaceSecondary }]}
          >
            <Ionicons name="close" size={18} color={c.textSecondary} />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 16) + (onAgree ? 16 : 24) },
          ]}
        >
          <View style={[styles.introCard, { backgroundColor: c.cardBg, borderColor: c.borderLight }]}>
            <Text style={[styles.appName, { color: c.text }]}>BBTalk 碎碎念 · 隐私政策</Text>
            <Text style={[styles.updated, { color: c.textTertiary }]}>最后更新日期：2026 年 12 月</Text>
            <Text style={[styles.body, { color: c.textSecondary }]}>
              感谢您使用 BBTalk。BBTalk 是一款面向个人的私密记录工具，我们遵循合法、正当、最小必要原则处理您的个人信息。
            </Text>
          </View>

          {SECTIONS.map(section => (
            <View
              key={section.title}
              style={[styles.sectionCard, { backgroundColor: c.cardBg, borderColor: c.borderLight }]}
            >
              <Text style={[styles.sectionTitle, { color: c.text }]}>{section.title}</Text>
              {section.paragraphs.map((p, idx) => (
                <Text key={idx} style={[styles.body, { color: c.textSecondary }]}>
                  {p}
                </Text>
              ))}
            </View>
          ))}
        </ScrollView>

        {onAgree && (
          <View
            style={[
              styles.footer,
              {
                backgroundColor: c.surface,
                borderTopColor: c.borderLight,
                paddingBottom: Math.max(insets.bottom, 14),
              },
            ]}
          >
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="同意隐私政策"
              onPress={() => {
                onAgree();
                onClose();
              }}
              style={[styles.agreeBtn, { backgroundColor: c.primary }]}
            >
              <Text style={styles.agreeBtnText}>已阅读并同意</Text>
            </TouchableOpacity>
          </View>
        )}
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
  introCard: {
    borderRadius: UI.radius.card,
    borderWidth: 1,
    padding: 16,
    gap: 6,
  },
  appName: { fontSize: 16, fontWeight: '700' },
  updated: { fontSize: 12, marginBottom: 4 },
  sectionCard: {
    borderRadius: UI.radius.card,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: '600', marginBottom: 2 },
  body: { fontSize: 13.5, lineHeight: 22 },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 0.5,
  },
  agreeBtn: {
    minHeight: UI.touch,
    borderRadius: UI.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  agreeBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
});
