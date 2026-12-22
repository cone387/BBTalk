import Foundation
import React

@objc(BBTalkShareBridge)
class BBTalkShareBridge: NSObject {
  private static let appGroupId = "group.com.chewy.bbtalk"
  private static let payloadFileName = "share-payload.json"
  private static let inboxDirName = "share-inbox"
  private static let staleAgeSeconds: TimeInterval = 24 * 60 * 60

  @objc
  static func requiresMainQueueSetup() -> Bool {
    return false
  }

  private func containerURL() -> URL? {
    FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Self.appGroupId)
  }

  @objc(consumePendingShare:rejecter:)
  func consumePendingShare(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    guard let root = containerURL() else {
      resolve(nil)
      return
    }
    let payloadURL = root.appendingPathComponent(Self.payloadFileName, isDirectory: false)
    guard FileManager.default.fileExists(atPath: payloadURL.path) else {
      pruneStaleInboxFiles(root: root)
      resolve(nil)
      return
    }
    do {
      let json = try String(contentsOf: payloadURL, encoding: .utf8)
      try? FileManager.default.removeItem(at: payloadURL)
      pruneStaleInboxFiles(root: root)
      resolve(json)
    } catch {
      reject("SHARE_READ_FAILED", error.localizedDescription, error)
    }
  }

  private func pruneStaleInboxFiles(root: URL) {
    let inboxURL = root.appendingPathComponent(Self.inboxDirName, isDirectory: true)
    guard let items = try? FileManager.default.contentsOfDirectory(
      at: inboxURL,
      includingPropertiesForKeys: [.contentModificationDateKey],
      options: [.skipsHiddenFiles]
    ) else { return }
    let cutoff = Date().addingTimeInterval(-Self.staleAgeSeconds)
    for item in items {
      let values = try? item.resourceValues(forKeys: [.contentModificationDateKey])
      if let modified = values?.contentModificationDate, modified < cutoff {
        try? FileManager.default.removeItem(at: item)
      }
    }
  }
}
