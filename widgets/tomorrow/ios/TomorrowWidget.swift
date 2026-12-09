import SwiftUI
import WidgetKit

// Mirrors src/utils/tomorrowWidget.ts. One static line. A comma, never U+00B7.
// A timeline entry at the next local midnight drops yesterday's seal.

private let snapshotKey = "tomorrowWidgetSnapshot"
private let deepLink = URL(string: "iharu://tomorrow")!

private struct WidgetSnapshot: Codable {
  var version: Int
  var hasData: Bool
  var sealedDates: [String]
  var reminderEnabled: Bool
  var reminderHour: Int
  var reminderMinute: Int
  var updatedAt: Double?
}

private struct TomorrowEntry: TimelineEntry {
  let date: Date
  let snapshot: WidgetSnapshot?
}

private enum WidgetFont {
  static var name: String {
    if UIFont(name: "BMJUA", size: 12) != nil { return "BMJUA" }
    if UIFont(name: "BM JUA", size: 12) != nil { return "BM JUA" }
    return "BMJUA"
  }
}

private func appGroupId() -> String {
  if let group = Bundle.main.object(forInfoDictionaryKey: "TomorrowWidgetAppGroup") as? String, !group.isEmpty {
    return group
  }
  let bundle = Bundle.main.bundleIdentifier ?? "com.dailyschedule.app.TomorrowWidget"
  let appId = bundle.replacingOccurrences(of: ".TomorrowWidget", with: "")
  return "group.\(appId).widget"
}

private func loadSnapshot() -> WidgetSnapshot? {
  guard
    let raw = UserDefaults(suiteName: appGroupId())?.string(forKey: snapshotKey),
    let data = raw.data(using: .utf8),
    let decoded = try? JSONDecoder().decode(WidgetSnapshot.self, from: data),
    decoded.version == 1
  else { return nil }
  return decoded
}

private func localKey(_ date: Date) -> String {
  let parts = Calendar.current.dateComponents([.year, .month, .day], from: date)
  return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
}

private func tomorrowKey(_ date: Date) -> String {
  let start = Calendar.current.startOfDay(for: date)
  let next = Calendar.current.date(byAdding: .day, value: 1, to: start) ?? date
  return localKey(next)
}

private func nextMidnight(after date: Date) -> Date {
  let start = Calendar.current.startOfDay(for: date)
  return Calendar.current.date(byAdding: .day, value: 1, to: start) ?? date
}

private func formatClock(hour: Int, minute: Int) -> String? {
  guard (0...23).contains(hour), (0...59).contains(minute) else { return nil }
  let h12 = hour % 12 == 0 ? 12 : hour % 12
  return String(format: "%d:%02d", h12, minute)
}

private func statusLine(_ snapshot: WidgetSnapshot?, now: Date) -> String {
  guard let snapshot, snapshot.version == 1, snapshot.hasData else {
    return "내일 준비를 시작해요"
  }
  if snapshot.sealedDates.contains(tomorrowKey(now)) {
    return "내일 준비 끝 ✓"
  }
  if snapshot.reminderEnabled, let clock = formatClock(hour: snapshot.reminderHour, minute: snapshot.reminderMinute) {
    return "아직이에요, \(clock)"
  }
  return "아직이에요"
}

private struct HaruSun: View {
  var body: some View {
    Canvas { context, size in
      let s = min(size.width, size.height) / 128
      for angle in [0.0, 45, 90, 135, 180, 225, 270, 315] {
        var ray = Path(roundedRect: CGRect(x: 57 * s, y: 6 * s, width: 14 * s, height: 22 * s), cornerRadius: 7 * s)
        let center = CGPoint(x: 64 * s, y: 64 * s)
        ray = ray.applying(
          CGAffineTransform(translationX: center.x, y: center.y)
            .rotated(by: CGFloat(angle) * .pi / 180)
            .translatedBy(x: -center.x, y: -center.y)
        )
        context.fill(ray, with: .color(Color(red: 1, green: 0xB5 / 255, blue: 0x47 / 255)))
      }
      let body = Path(ellipseIn: CGRect(x: 26 * s, y: 26 * s, width: 76 * s, height: 76 * s))
      context.fill(body, with: .color(Color(red: 1, green: 0xD2 / 255, blue: 0x5E / 255)))
      context.stroke(body, with: .color(Color(red: 0xF2 / 255, green: 0xA9 / 255, blue: 0x3B / 255)), lineWidth: max(1, 3 * s))
      let ink = Color(red: 0x2D / 255, green: 0x34 / 255, blue: 0x36 / 255)
      let cheek = Color(red: 1, green: 0x9B / 255, blue: 0x9B / 255).opacity(0.7)
      context.fill(Path(ellipseIn: CGRect(x: 38 * s, y: 68 * s, width: 12 * s, height: 12 * s)), with: .color(cheek))
      context.fill(Path(ellipseIn: CGRect(x: 78 * s, y: 68 * s, width: 12 * s, height: 12 * s)), with: .color(cheek))
      context.fill(Path(ellipseIn: CGRect(x: 47.5 * s, y: 57.5 * s, width: 9 * s, height: 9 * s)), with: .color(ink))
      context.fill(Path(ellipseIn: CGRect(x: 71.5 * s, y: 57.5 * s, width: 9 * s, height: 9 * s)), with: .color(ink))
      var smile = Path()
      smile.move(to: CGPoint(x: 56 * s, y: 74 * s))
      smile.addQuadCurve(to: CGPoint(x: 72 * s, y: 74 * s), control: CGPoint(x: 64 * s, y: 81 * s))
      context.stroke(smile, with: .color(ink), style: StrokeStyle(lineWidth: max(1, 4 * s), lineCap: .round))
    }
    .accessibilityHidden(true)
  }
}

private struct CheckGlyph: View {
  var color: Color
  var size: CGFloat

  var body: some View {
    Path { path in
      path.move(to: CGPoint(x: size * 0.15, y: size * 0.52))
      path.addLine(to: CGPoint(x: size * 0.4, y: size * 0.78))
      path.addLine(to: CGPoint(x: size * 0.88, y: size * 0.22))
    }
    .stroke(color, style: StrokeStyle(lineWidth: max(1.5, size * 0.14), lineCap: .round, lineJoin: .round))
    .frame(width: size, height: size)
    .accessibilityHidden(true)
  }
}

/// BMJUA has no U+2713, so the check is drawn. The spoken line is still one status.
private struct StatusLine: View {
  var line: String
  var color: Color
  var size: CGFloat
  var limit: Int

  var body: some View {
    let korean = line.replacingOccurrences(of: " ✓", with: "")
    HStack(alignment: .center, spacing: 4) {
      Text(korean)
        .font(.custom(WidgetFont.name, size: size))
        .foregroundStyle(color)
        .lineLimit(limit)
        .minimumScaleFactor(0.8)
      if line.contains("✓") {
        CheckGlyph(color: color, size: size * 0.85)
      }
    }
  }
}

private struct TomorrowWidgetView: View {
  var entry: TomorrowEntry
  @Environment(\.widgetFamily) private var family
  @Environment(\.colorScheme) private var scheme

  private var line: String { statusLine(entry.snapshot, now: entry.date) }

  private var homeBackground: Color {
    scheme == .dark
      ? Color(red: 0x2D / 255, green: 0x34 / 255, blue: 0x36 / 255)
      : Color(red: 1, green: 0xF9 / 255, blue: 0xF0 / 255)
  }

  private var homeText: Color {
    scheme == .dark
      ? Color(red: 1, green: 0xF9 / 255, blue: 0xF0 / 255)
      : Color(red: 0x2D / 255, green: 0x34 / 255, blue: 0x36 / 255)
  }

  private var accessory: Bool {
    if #available(iOS 16.0, *) {
      return family == .accessoryRectangular || family == .accessoryInline
    }
    return false
  }

  var body: some View {
    let content = Group {
      if #available(iOS 16.0, *), family == .accessoryInline {
        StatusLine(line: line, color: .primary, size: 14, limit: 1)
      } else if #available(iOS 16.0, *), family == .accessoryRectangular {
        HStack(spacing: 8) {
          HaruSun().frame(width: 28, height: 28)
          StatusLine(line: line, color: .primary, size: 15, limit: 2)
          Spacer(minLength: 0)
        }
      } else {
        VStack(alignment: .leading, spacing: 8) {
          HaruSun().frame(width: 56, height: 56)
          StatusLine(line: line, color: homeText, size: 15, limit: 3)
          Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .padding(12)
      }
    }
    .widgetURL(deepLink)

    if #available(iOS 17.0, *) {
      content.containerBackground(accessory ? Color.clear : homeBackground, for: .widget)
    } else {
      content.background(accessory ? Color.clear : homeBackground)
    }
  }
}

private struct TomorrowProvider: TimelineProvider {
  func placeholder(in context: Context) -> TomorrowEntry {
    TomorrowEntry(date: Date(), snapshot: nil)
  }

  func getSnapshot(in context: Context, completion: @escaping (TomorrowEntry) -> Void) {
    completion(TomorrowEntry(date: Date(), snapshot: loadSnapshot()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<TomorrowEntry>) -> Void) {
    let now = Date()
    let snapshot = loadSnapshot()
    let midnight = nextMidnight(after: now)
    let entries = [
      TomorrowEntry(date: now, snapshot: snapshot),
      TomorrowEntry(date: midnight, snapshot: snapshot),
    ]
    completion(Timeline(entries: entries, policy: .after(midnight)))
  }
}

struct TomorrowPrepWidget: Widget {
  private static var families: [WidgetFamily] {
    if #available(iOS 16.0, *) {
      return [.systemSmall, .accessoryRectangular, .accessoryInline]
    }
    return [.systemSmall]
  }

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "TomorrowWidget", provider: TomorrowProvider()) { entry in
      TomorrowWidgetView(entry: entry)
    }
    .configurationDisplayName("내일 준비")
    .description("내일 준비가 끝났는지 보여 줘요")
    .supportedFamilies(Self.families)
  }
}

@main
struct TomorrowWidgetBundle: WidgetBundle {
  var body: some Widget {
    TomorrowPrepWidget()
  }
}
