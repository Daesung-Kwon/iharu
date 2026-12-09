import ExpoModulesCore
import WidgetKit

let tomorrowWidgetSnapshotKey = "tomorrowWidgetSnapshot"
let tomorrowWidgetKind = "TomorrowWidget"

func tomorrowWidgetAppGroup() -> String {
  if let group = Bundle.main.object(forInfoDictionaryKey: "TomorrowWidgetAppGroup") as? String, !group.isEmpty {
    return group
  }
  let bundleId = Bundle.main.bundleIdentifier ?? "com.dailyschedule.app"
  return "group.\(bundleId).widget"
}

public class TomorrowWidgetModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TomorrowWidget")

    AsyncFunction("writeSnapshot") { (json: String) in
      let defaults = UserDefaults(suiteName: tomorrowWidgetAppGroup())
      defaults?.set(json, forKey: tomorrowWidgetSnapshotKey)
      if #available(iOS 14.0, *) {
        WidgetCenter.shared.reloadTimelines(ofKind: tomorrowWidgetKind)
      }
    }
  }
}
