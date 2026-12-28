import Foundation
import WidgetKit

// Only the local app can supply these six display fields. The widget never
// receives access to a browser, a credential, a grade or an editable database.
@objc(GKWidgetSink)
public final class GKWidgetSink: NSObject {
    private static let io = DispatchQueue(label: "app.guanke.widget.publish", qos: .utility)
    private static let kind = "app.guanke.campus.today"
    private static let maximum = 1_048_576

    @objc public static func publish(_ text: String) {
        io.async {
            guard let identifier = Bundle.main.bundleIdentifier,
                  let dir = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group." + identifier) else { return }
            let file = dir.appendingPathComponent("Today.json", isDirectory: false)
            let manager = FileManager.default
            let old = try? Data(contentsOf: file, options: .mappedIfSafe)
            guard !text.isEmpty, text.utf8.count <= maximum,
                  let data = text.data(using: .utf8),
                  let events = try? JSONDecoder().decode([[String]].self, from: data),
                  events.allSatisfy({ $0.count == 6 && $0.allSatisfy { $0.utf8.count <= 1024 } }) else {
                if old != nil || manager.fileExists(atPath: file.path) {
                    try? manager.removeItem(at: file)
                    WidgetCenter.shared.reloadTimelines(ofKind: kind)
                }
                return
            }
            guard old != data else { return }
            do {
                try data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
                var target = file
                var flags = URLResourceValues()
                flags.isExcludedFromBackup = true
                try? target.setResourceValues(flags)
                WidgetCenter.shared.reloadTimelines(ofKind: kind)
            } catch {
                // Avoid showing a different student's last schedule after a failed write.
                try? manager.removeItem(at: file)
                WidgetCenter.shared.reloadTimelines(ofKind: kind)
            }
        }
    }
}
