import Foundation
import WidgetKit
import React

@objc(HomeWidget)
class HomeWidgetModule: NSObject {
  private static let appGroupId = "group.com.chewy.bbtalk"
  private static let fileName = "widget-data.json"

  @objc
  static func requiresMainQueueSetup() -> Bool {
    return false
  }

  private func payloadFileURL() -> URL? {
    FileManager.default
      .containerURL(forSecurityApplicationGroupIdentifier: Self.appGroupId)?
      .appendingPathComponent(Self.fileName, isDirectory: false)
  }

  @objc(writeWidgetData:resolver:rejecter:)
  func writeWidgetData(
    _ json: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    guard let fileURL = payloadFileURL() else {
      reject("APP_GROUP_UNAVAILABLE", "App Group container unavailable for \(Self.appGroupId)", nil)
      return
    }
    do {
      guard let data = json.data(using: .utf8) else {
        reject("ENCODING_ERROR", "Failed to encode widget JSON as UTF-8", nil)
        return
      }
      try data.write(to: fileURL, options: [.atomic, .completeFileProtectionUnlessOpen])
      resolve(nil)
    } catch {
      reject("WRITE_FAILED", error.localizedDescription, error)
    }
  }

  @objc(readWidgetData:rejecter:)
  func readWidgetData(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    guard let fileURL = payloadFileURL() else {
      resolve(nil)
      return
    }
    guard FileManager.default.fileExists(atPath: fileURL.path) else {
      resolve(nil)
      return
    }
    do {
      let content = try String(contentsOf: fileURL, encoding: .utf8)
      resolve(content)
    } catch {
      reject("READ_FAILED", error.localizedDescription, error)
    }
  }

  @objc(reloadWidget:rejecter:)
  func reloadWidget(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    if #available(iOS 14.0, *) {
      WidgetCenter.shared.reloadAllTimelines()
    }
    resolve(nil)
  }
}
