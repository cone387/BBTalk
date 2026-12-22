import WidgetKit
import SwiftUI

private let appGroupId = "group.com.chewy.bbtalk"
private let widgetDataFile = "widget-data.json"

struct WidgetTagModel: Codable, Hashable {
  let name: String
  let color: String
}

struct WidgetItemModel: Codable, Identifiable {
  let uid: String
  let content: String
  let updatedAt: String
  let isPinned: Bool
  let visibility: String
  let tags: [WidgetTagModel]
  let thumbnailUrl: String?

  var id: String { uid }
}

struct WidgetThemeModel: Codable {
  let primary: String
  let background: String
  let text: String
}

struct WidgetPayloadModel: Codable {
  let version: Int
  let generatedAt: String
  let configHash: String
  let locked: Bool
  let authenticated: Bool
  let theme: WidgetThemeModel
  let items: [WidgetItemModel]
  let placeholder: String?

  static let sample = WidgetPayloadModel(
    version: 1,
    generatedAt: ISO8601DateFormatter().string(from: Date()),
    configHash: "sample",
    locked: false,
    authenticated: true,
    theme: WidgetThemeModel(primary: "#2563EB", background: "#FFFFFF", text: "#111827"),
    items: [
      WidgetItemModel(
        uid: "sample-1",
        content: "随时记录脑海里闪过的灵感与碎碎念",
        updatedAt: ISO8601DateFormatter().string(from: Date()),
        isPinned: true,
        visibility: "private",
        tags: [WidgetTagModel(name: "灵感", color: "#2563EB")],
        thumbnailUrl: nil
      ),
      WidgetItemModel(
        uid: "sample-2",
        content: "喝完咖啡把今天的想法整理一下",
        updatedAt: ISO8601DateFormatter().string(from: Date()),
        isPinned: false,
        visibility: "private",
        tags: [],
        thumbnailUrl: nil
      )
    ],
    placeholder: nil
  )
}

struct BBTalkWidgetEntry: TimelineEntry {
  let date: Date
  let payload: WidgetPayloadModel?
}

struct BBTalkTimelineProvider: TimelineProvider {
  func placeholder(in context: Context) -> BBTalkWidgetEntry {
    BBTalkWidgetEntry(date: Date(), payload: .sample)
  }

  func getSnapshot(in context: Context, completion: @escaping (BBTalkWidgetEntry) -> Void) {
    let payload = loadPayload() ?? (context.isPreview ? .sample : nil)
    completion(BBTalkWidgetEntry(date: Date(), payload: payload))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<BBTalkWidgetEntry>) -> Void) {
    let entry = BBTalkWidgetEntry(date: Date(), payload: loadPayload())
    let nextRefresh = Calendar.current.date(byAdding: .minute, value: 30, to: Date()) ?? Date().addingTimeInterval(1800)
    completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
  }

  private func loadPayload() -> WidgetPayloadModel? {
    guard let url = FileManager.default
      .containerURL(forSecurityApplicationGroupIdentifier: appGroupId)?
      .appendingPathComponent(widgetDataFile, isDirectory: false),
      let data = try? Data(contentsOf: url)
    else { return nil }
    return try? JSONDecoder().decode(WidgetPayloadModel.self, from: data)
  }
}

private func formatRelativeTime(_ iso: String) -> String {
  let parserWithFractional = ISO8601DateFormatter()
  parserWithFractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
  let parserPlain = ISO8601DateFormatter()
  guard let date = parserWithFractional.date(from: iso) ?? parserPlain.date(from: iso) else {
    return ""
  }
  let seconds = max(0, Int(Date().timeIntervalSince(date)))
  if seconds < 60 { return "刚刚" }
  if seconds < 3600 { return "\(seconds / 60)分钟前" }
  if seconds < 86400 { return "\(seconds / 3600)小时前" }
  let formatter = DateFormatter()
  formatter.dateFormat = "M/d"
  return formatter.string(from: date)
}

private func colorFromHex(_ hex: String, fallback: Color = Color(red: 0.145, green: 0.388, blue: 0.922)) -> Color {
  let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
  var int: UInt64 = 0
  guard Scanner(string: cleaned).scanHexInt64(&int), cleaned.count == 6 else { return fallback }
  let r = Double((int >> 16) & 0xFF) / 255.0
  let g = Double((int >> 8) & 0xFF) / 255.0
  let b = Double(int & 0xFF) / 255.0
  return Color(red: r, green: g, blue: b)
}

private func cleanPreviewText(_ raw: String) -> String {
  raw
    .replacingOccurrences(of: "\n", with: " ")
    .replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
    .trimmingCharacters(in: .whitespacesAndNewlines)
}

private extension View {
  @ViewBuilder
  func lockScreenWidgetBackground() -> some View {
    if #available(iOSApplicationExtension 17.0, *) {
      self.containerBackground(for: .widget) { Color.clear }
    } else {
      self
    }
  }

  @ViewBuilder
  func homeScreenWidgetBackground(colorScheme: ColorScheme) -> some View {
    let bg = colorScheme == .dark
      ? Color(red: 0.067, green: 0.075, blue: 0.094) // #111318 (BBTalk Dark)
      : Color(red: 0.969, green: 0.976, blue: 0.988) // #F7F9FC (BBTalk Light)
    if #available(iOSApplicationExtension 17.0, *) {
      self.containerBackground(bg, for: .widget)
    } else {
      self.padding(14).background(bg)
    }
  }
}

// MARK: - 1. 锁屏圆形快捷记录
struct QuickComposeWidgetView: View {
  var body: some View {
    ZStack {
      AccessoryWidgetBackground()
      Circle()
        .strokeBorder(.white.opacity(0.28), lineWidth: 1)
      VStack(spacing: 1) {
        Image(systemName: "square.and.pencil")
          .font(.system(size: 20, weight: .semibold))
          .widgetAccentable()
      }
    }
    .widgetURL(URL(string: "bbtalk://compose"))
    .lockScreenWidgetBackground()
  }
}

struct BBTalkQuickComposeWidget: Widget {
  let kind = "BBTalkQuickComposeWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: BBTalkTimelineProvider()) { _ in
      QuickComposeWidgetView()
    }
    .configurationDisplayName("快速记录")
    .description("锁屏一键打开 BBTalk 写一条碎碎念。")
    .supportedFamilies([.accessoryCircular])
  }
}

// MARK: - 2. 锁屏圆形语音录入
struct QuickVoiceWidgetView: View {
  var body: some View {
    ZStack {
      AccessoryWidgetBackground()
      Circle()
        .strokeBorder(.white.opacity(0.28), lineWidth: 1)
      Image(systemName: "mic.fill")
        .font(.system(size: 20, weight: .semibold))
        .widgetAccentable()
    }
    .widgetURL(URL(string: "bbtalk://compose?mode=voice"))
    .lockScreenWidgetBackground()
  }
}

struct BBTalkQuickVoiceWidget: Widget {
  let kind = "BBTalkQuickVoiceWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: BBTalkTimelineProvider()) { _ in
      QuickVoiceWidgetView()
    }
    .configurationDisplayName("语音碎碎念")
    .description("锁屏一键开始语音录入。")
    .supportedFamilies([.accessoryCircular])
  }
}

// MARK: - 3. 最近碎碎念（锁屏矩形卡片 / 锁屏单行 / 桌面小号 & 中号）
struct LatestWidgetView: View {
  @Environment(\.widgetFamily) private var family
  @Environment(\.colorScheme) private var colorScheme
  let entry: BBTalkWidgetEntry

  private var payload: WidgetPayloadModel? { entry.payload }
  private var isLocked: Bool { payload?.locked ?? false }
  private var isAuthenticated: Bool { payload?.authenticated ?? false }
  private var items: [WidgetItemModel] { payload?.items ?? [] }
  private var accentColor: Color {
    colorFromHex(payload?.theme.primary ?? "#2563EB")
  }
  private var cardFill: Color {
    colorScheme == .dark
      ? Color(red: 0.125, green: 0.141, blue: 0.176) // #20242D
      : Color.white
  }
  private var cardBorder: Color {
    colorScheme == .dark
      ? Color(red: 0.200, green: 0.255, blue: 0.333).opacity(0.6) // #334155
      : Color(red: 0.898, green: 0.906, blue: 0.922) // #E5E7EB
  }
  private var primaryText: Color {
    colorScheme == .dark
      ? Color(red: 0.945, green: 0.961, blue: 0.976) // #F1F5F9
      : Color(red: 0.067, green: 0.094, blue: 0.153) // #111827
  }
  private var secondaryText: Color {
    colorScheme == .dark
      ? Color(red: 0.580, green: 0.639, blue: 0.722) // #94A3B8
      : Color(red: 0.384, green: 0.420, blue: 0.478) // #626B7A
  }

  var body: some View {
    switch family {
    case .accessoryRectangular:
      lockScreenRectangularView.lockScreenWidgetBackground()
    case .accessoryInline:
      lockScreenInlineView.lockScreenWidgetBackground()
    case .systemMedium:
      homeScreenMediumView.homeScreenWidgetBackground(colorScheme: colorScheme)
    default:
      homeScreenSmallView.homeScreenWidgetBackground(colorScheme: colorScheme)
    }
  }

  private var lockScreenRectangularView: some View {
    ZStack {
      RoundedRectangle(cornerRadius: 12, style: .continuous)
        .fill(.white.opacity(0.12))
      RoundedRectangle(cornerRadius: 12, style: .continuous)
        .strokeBorder(.white.opacity(0.24), lineWidth: 0.8)

      VStack(alignment: .leading, spacing: 4) {
        HStack(spacing: 4) {
          Image(systemName: isLocked ? "lock.fill" : "square.and.pencil")
            .font(.system(size: 10, weight: .semibold))
            .widgetAccentable()
          if !isLocked, isAuthenticated, let tag = items.first?.tags.first {
            Text("#\(tag.name)")
              .font(.system(size: 11, weight: .semibold))
              .lineLimit(1)
          } else {
            Text("BBTalk")
              .font(.system(size: 11, weight: .semibold))
          }
          Spacer(minLength: 4)
          if !isLocked, isAuthenticated, let first = items.first {
            Text(formatRelativeTime(first.updatedAt))
              .font(.system(size: 10))
              .foregroundStyle(.secondary)
          }
        }

        if isLocked {
          Text("记下此刻想法")
            .font(.system(size: 12, weight: .medium))
            .foregroundStyle(.secondary)
            .lineLimit(1)
        } else if !isAuthenticated {
          Text("打开 BBTalk 登录")
            .font(.system(size: 12))
            .foregroundStyle(.secondary)
            .lineLimit(1)
        } else if let first = items.first {
          Text(cleanPreviewText(first.content))
            .font(.system(size: 12, weight: .regular))
            .lineLimit(2)
        } else {
          Text("记下此刻想法")
            .font(.system(size: 12))
            .foregroundStyle(.secondary)
            .lineLimit(1)
        }
      }
      .padding(.horizontal, 10)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
    .widgetURL(primaryDestinationURL)
  }

  private var lockScreenInlineView: some View {
    Group {
      if isLocked {
        Label("BBTalk", systemImage: "lock.fill")
      } else if let first = items.first, isAuthenticated {
        Label(cleanPreviewText(first.content), systemImage: "square.and.pencil")
      } else {
        Label("记一条 BBTalk", systemImage: "square.and.pencil")
      }
    }
    .widgetURL(primaryDestinationURL)
  }

  private var homeScreenSmallView: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 6) {
        RoundedRectangle(cornerRadius: 3, style: .continuous)
          .fill(accentColor)
          .frame(width: 4, height: 12)
        Text("BBTalk")
          .font(.caption.weight(.bold))
          .foregroundStyle(primaryText)
        Spacer()
        if isLocked {
          Image(systemName: "lock.fill")
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(secondaryText)
        } else if let first = items.first, isAuthenticated {
          Text(formatRelativeTime(first.updatedAt))
            .font(.system(size: 10, weight: .medium))
            .foregroundStyle(secondaryText)
        }
      }

      if isLocked {
        VStack(alignment: .leading, spacing: 6) {
          Text("此刻，有什么想记下来的？")
            .font(.system(size: 12, weight: .medium))
            .foregroundStyle(secondaryText)
            .lineLimit(3)
        }
        .padding(10)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(cardFill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(cardBorder, lineWidth: 0.5))

        HStack(spacing: 8) {
          Link(destination: URL(string: "bbtalk://compose")!) {
            Label("记录", systemImage: "square.and.pencil")
              .font(.system(size: 11, weight: .semibold))
              .frame(maxWidth: .infinity)
              .padding(.vertical, 6)
              .background(accentColor, in: Capsule())
              .foregroundStyle(.white)
          }
          Link(destination: URL(string: "bbtalk://compose?mode=voice")!) {
            Image(systemName: "mic.fill")
              .font(.system(size: 12, weight: .semibold))
              .frame(width: 28, height: 26)
              .background(accentColor.opacity(colorScheme == .dark ? 0.24 : 0.12), in: Circle())
              .foregroundStyle(accentColor)
          }
        }
      } else if !isAuthenticated {
        Spacer(minLength: 0)
        Text("打开 BBTalk 登录")
          .font(.subheadline.weight(.medium))
          .foregroundStyle(secondaryText)
        Spacer(minLength: 0)
      } else if let first = items.first {
        VStack(alignment: .leading, spacing: 4) {
          Text(cleanPreviewText(first.content))
            .font(.system(size: 13, weight: .regular))
            .lineSpacing(2)
            .lineLimit(4)
            .foregroundStyle(primaryText)
        }
        .padding(9)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(cardFill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(cardBorder, lineWidth: 0.5))

        HStack(spacing: 6) {
          if let tag = first.tags.first {
            Text("#\(tag.name)")
              .font(.system(size: 10, weight: .semibold))
              .padding(.horizontal, 7)
              .padding(.vertical, 3)
              .background(colorFromHex(tag.color, fallback: accentColor).opacity(0.14), in: Capsule())
              .foregroundStyle(colorFromHex(tag.color, fallback: accentColor))
              .lineLimit(1)
          }
          Spacer()
          Link(destination: URL(string: "bbtalk://compose?mode=voice")!) {
            Image(systemName: "mic.fill")
              .font(.system(size: 11, weight: .semibold))
              .foregroundStyle(accentColor)
              .frame(width: 24, height: 24)
              .background(accentColor.opacity(colorScheme == .dark ? 0.22 : 0.12), in: Circle())
          }
          Link(destination: URL(string: "bbtalk://compose")!) {
            Image(systemName: "plus")
              .font(.system(size: 12, weight: .bold))
              .foregroundStyle(.white)
              .frame(width: 24, height: 24)
              .background(accentColor, in: Circle())
          }
        }
      } else {
        Spacer(minLength: 0)
        Text("还没有记录，点右下角写一条")
          .font(.caption)
          .foregroundStyle(secondaryText)
        Spacer(minLength: 0)
        HStack {
          Spacer()
          Link(destination: URL(string: "bbtalk://compose")!) {
            Image(systemName: "plus")
              .font(.system(size: 12, weight: .bold))
              .foregroundStyle(.white)
              .frame(width: 26, height: 26)
              .background(accentColor, in: Circle())
          }
        }
      }
    }
    .widgetURL(primaryDestinationURL)
  }

  private var homeScreenMediumView: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 6) {
        RoundedRectangle(cornerRadius: 3, style: .continuous)
          .fill(accentColor)
          .frame(width: 4, height: 14)
        Text("BBTalk")
          .font(.subheadline.weight(.bold))
          .foregroundStyle(primaryText)
        if isLocked {
          Image(systemName: "lock.fill")
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(secondaryText)
        }
        Spacer()
        Link(destination: URL(string: "bbtalk://compose?mode=voice")!) {
          Label("语音", systemImage: "mic.fill")
            .font(.system(size: 11, weight: .semibold))
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(accentColor.opacity(colorScheme == .dark ? 0.24 : 0.12), in: Capsule())
            .foregroundStyle(accentColor)
        }
        Link(destination: URL(string: "bbtalk://compose")!) {
          Label("记录", systemImage: "square.and.pencil")
            .font(.system(size: 11, weight: .semibold))
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(accentColor, in: Capsule())
            .foregroundStyle(.white)
        }
      }

      if isLocked {
        HStack(spacing: 10) {
          Image(systemName: "square.and.pencil")
            .font(.title3)
            .foregroundStyle(accentColor)
          Text("此刻，有什么想记下来的？")
            .font(.subheadline)
            .foregroundStyle(secondaryText)
            .lineLimit(2)
          Spacer(minLength: 0)
        }
        .padding(14)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(cardFill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(cardBorder, lineWidth: 0.5))
      } else if !isAuthenticated {
        Spacer(minLength: 0)
        Text("登录 BBTalk 后在这里查看最近碎碎念")
          .font(.caption)
          .foregroundStyle(secondaryText)
        Spacer(minLength: 0)
      } else if items.isEmpty {
        Spacer(minLength: 0)
        Text("还没有记录，点右上角记一条吧")
          .font(.caption)
          .foregroundStyle(secondaryText)
        Spacer(minLength: 0)
      } else {
        VStack(alignment: .leading, spacing: 6) {
          ForEach(items.prefix(3)) { item in
            Link(destination: URL(string: "bbtalk://record/\(item.uid)") ?? URL(string: "bbtalk://compose")!) {
              HStack(alignment: .center, spacing: 8) {
                Circle()
                  .fill(item.tags.first.map { colorFromHex($0.color, fallback: accentColor) } ?? accentColor.opacity(0.6))
                  .frame(width: 5, height: 5)
                Text(cleanPreviewText(item.content))
                  .font(.system(size: 12, weight: .regular))
                  .foregroundStyle(primaryText)
                  .lineLimit(1)
                Spacer(minLength: 6)
                Text(formatRelativeTime(item.updatedAt))
                  .font(.system(size: 10, weight: .medium))
                  .foregroundStyle(secondaryText)
              }
              .padding(.horizontal, 10)
              .padding(.vertical, 6)
              .background(cardFill, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
              .overlay(RoundedRectangle(cornerRadius: 9, style: .continuous).stroke(cardBorder, lineWidth: 0.5))
            }
          }
        }
        Spacer(minLength: 0)
      }
    }
    .widgetURL(primaryDestinationURL)
  }

  private var primaryDestinationURL: URL {
    if isLocked || !isAuthenticated {
      return URL(string: "bbtalk://compose")!
    }
    if let first = items.first {
      return URL(string: "bbtalk://record/\(first.uid)") ?? URL(string: "bbtalk://compose")!
    }
    return URL(string: "bbtalk://compose")!
  }
}

struct BBTalkLatestWidget: Widget {
  let kind = "BBTalkLatestWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: BBTalkTimelineProvider()) { entry in
      LatestWidgetView(entry: entry)
    }
    .configurationDisplayName("最近碎碎念")
    .description("在锁屏或桌面查看最新记录，并快速新建文字或语音。")
    .supportedFamilies([.accessoryRectangular, .accessoryInline, .systemSmall, .systemMedium])
  }
}

@main
struct BBTalkWidgetBundle: WidgetBundle {
  var body: some Widget {
    BBTalkQuickComposeWidget()
    BBTalkQuickVoiceWidget()
    BBTalkLatestWidget()
  }
}
