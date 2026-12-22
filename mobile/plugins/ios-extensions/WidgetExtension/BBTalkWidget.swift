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
    theme: WidgetThemeModel(primary: "#3B82F6", background: "#FFFFFF", text: "#1F2937"),
    items: [
      WidgetItemModel(
        uid: "sample-1",
        content: "随时记录脑海里闪过的灵感与碎碎念",
        updatedAt: ISO8601DateFormatter().string(from: Date()),
        isPinned: true,
        visibility: "private",
        tags: [WidgetTagModel(name: "灵感", color: "#3B82F6")],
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

private func colorFromHex(_ hex: String, fallback: Color = .blue) -> Color {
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
  func adaptiveWidgetBackground() -> some View {
    if #available(iOSApplicationExtension 17.0, *) {
      self.containerBackground(.fill.tertiary, for: .widget)
    } else {
      self.padding(12).background(Color(.systemBackground))
    }
  }
}

// MARK: - 1. 锁屏圆形快捷记录
struct QuickComposeWidgetView: View {
  var body: some View {
    ZStack {
      AccessoryWidgetBackground()
      Image(systemName: "square.and.pencil")
        .font(.system(size: 22, weight: .semibold))
        .widgetAccentable()
    }
    .widgetURL(URL(string: "bbtalk://compose"))
    .adaptiveWidgetBackground()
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
      Image(systemName: "mic.fill")
        .font(.system(size: 22, weight: .semibold))
        .widgetAccentable()
    }
    .widgetURL(URL(string: "bbtalk://compose?mode=voice"))
    .adaptiveWidgetBackground()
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

// MARK: - 3. 最近碎碎念（锁屏矩形 / 锁屏单行 / 桌面小号 & 中号）
struct LatestWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: BBTalkWidgetEntry

  private var payload: WidgetPayloadModel? { entry.payload }
  private var isLocked: Bool { payload?.locked ?? false }
  private var isAuthenticated: Bool { payload?.authenticated ?? false }
  private var items: [WidgetItemModel] { payload?.items ?? [] }
  private var accentColor: Color {
    colorFromHex(payload?.theme.primary ?? "#3B82F6")
  }

  var body: some View {
    Group {
      switch family {
      case .accessoryRectangular:
        lockScreenRectangularView
      case .accessoryInline:
        lockScreenInlineView
      case .systemMedium:
        homeScreenMediumView
      default:
        homeScreenSmallView
      }
    }
    .adaptiveWidgetBackground()
  }

  private var lockScreenRectangularView: some View {
    VStack(alignment: .leading, spacing: 3) {
      if isLocked {
        HStack(spacing: 4) {
          Image(systemName: "lock.fill")
            .font(.caption2)
          Text("BBTalk")
            .font(.caption2.weight(.semibold))
        }
        Text("防窥保护中 · 点击快速记录")
          .font(.caption)
          .lineLimit(2)
      } else if !isAuthenticated {
        Text("BBTalk")
          .font(.caption2.weight(.semibold))
        Text("登录查看最近碎碎念")
          .font(.caption)
          .lineLimit(2)
      } else if let first = items.first {
        HStack(spacing: 4) {
          if let tag = first.tags.first {
            Text("#\(tag.name)")
              .font(.caption2.weight(.semibold))
              .lineLimit(1)
          } else {
            Text("BBTalk")
              .font(.caption2.weight(.semibold))
          }
          Spacer(minLength: 4)
          Text(formatRelativeTime(first.updatedAt))
            .font(.caption2)
            .foregroundStyle(.secondary)
        }
        Text(cleanPreviewText(first.content))
          .font(.caption)
          .lineLimit(2)
      } else {
        Text("BBTalk")
          .font(.caption2.weight(.semibold))
        Text(payload?.placeholder ?? "点击记录一条碎碎念")
          .font(.caption)
          .lineLimit(2)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .widgetURL(primaryDestinationURL)
  }

  private var lockScreenInlineView: some View {
    Group {
      if isLocked {
        Label("BBTalk 防窥保护中", systemImage: "lock.fill")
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
      HStack(spacing: 5) {
        Circle()
          .fill(accentColor)
          .frame(width: 7, height: 7)
        Text("BBTalk")
          .font(.caption.weight(.semibold))
          .foregroundStyle(.secondary)
        Spacer()
        if let first = items.first, isAuthenticated, !isLocked {
          Text(formatRelativeTime(first.updatedAt))
            .font(.caption2)
            .foregroundStyle(.tertiary)
        }
      }

      if isLocked {
        Spacer(minLength: 0)
        Label("防窥保护中", systemImage: "lock.fill")
          .font(.subheadline.weight(.medium))
          .foregroundStyle(.secondary)
        Spacer(minLength: 0)
      } else if !isAuthenticated {
        Spacer(minLength: 0)
        Text("打开 BBTalk 登录")
          .font(.subheadline)
          .foregroundStyle(.secondary)
        Spacer(minLength: 0)
      } else if let first = items.first {
        Text(cleanPreviewText(first.content))
          .font(.subheadline)
          .lineLimit(4)
          .foregroundStyle(.primary)
        Spacer(minLength: 0)
      } else {
        Spacer(minLength: 0)
        Text(payload?.placeholder ?? "还没有记录，点右下角写一条")
          .font(.caption)
          .foregroundStyle(.secondary)
        Spacer(minLength: 0)
      }

      HStack {
        if let tag = items.first?.tags.first, isAuthenticated, !isLocked {
          Text("#\(tag.name)")
            .font(.caption2.weight(.medium))
            .foregroundStyle(colorFromHex(tag.color, fallback: accentColor))
            .lineLimit(1)
        }
        Spacer()
        Link(destination: URL(string: "bbtalk://compose")!) {
          Image(systemName: "plus")
            .font(.caption.weight(.bold))
            .foregroundStyle(.white)
            .frame(width: 26, height: 26)
            .background(accentColor, in: Circle())
        }
      }
    }
    .widgetURL(primaryDestinationURL)
  }

  private var homeScreenMediumView: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 6) {
        Circle()
          .fill(accentColor)
          .frame(width: 8, height: 8)
        Text("BBTalk")
          .font(.subheadline.weight(.semibold))
        Spacer()
        Link(destination: URL(string: "bbtalk://compose?mode=voice")!) {
          Label("语音", systemImage: "mic.fill")
            .font(.caption2.weight(.semibold))
            .padding(.horizontal, 9)
            .padding(.vertical, 5)
            .background(accentColor.opacity(0.14), in: Capsule())
            .foregroundStyle(accentColor)
        }
        Link(destination: URL(string: "bbtalk://compose")!) {
          Label("记录", systemImage: "square.and.pencil")
            .font(.caption2.weight(.semibold))
            .padding(.horizontal, 9)
            .padding(.vertical, 5)
            .background(accentColor, in: Capsule())
            .foregroundStyle(.white)
        }
      }

      if isLocked {
        Spacer(minLength: 0)
        HStack(spacing: 6) {
          Image(systemName: "lock.fill")
            .foregroundStyle(.secondary)
          Text("防窥保护中，点击右上角仍可快速记录")
            .font(.caption)
            .foregroundStyle(.secondary)
        }
        Spacer(minLength: 0)
      } else if !isAuthenticated {
        Spacer(minLength: 0)
        Text("登录 BBTalk 后在这里查看最近碎碎念")
          .font(.caption)
          .foregroundStyle(.secondary)
        Spacer(minLength: 0)
      } else if items.isEmpty {
        Spacer(minLength: 0)
        Text(payload?.placeholder ?? "还没有记录，点右上角记一条吧")
          .font(.caption)
          .foregroundStyle(.secondary)
        Spacer(minLength: 0)
      } else {
        VStack(alignment: .leading, spacing: 6) {
          ForEach(items.prefix(3)) { item in
            Link(destination: URL(string: "bbtalk://record/\(item.uid)") ?? URL(string: "bbtalk://compose")!) {
              HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(cleanPreviewText(item.content))
                  .font(.caption)
                  .foregroundStyle(.primary)
                  .lineLimit(1)
                Spacer(minLength: 6)
                Text(formatRelativeTime(item.updatedAt))
                  .font(.caption2)
                  .foregroundStyle(.tertiary)
              }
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
