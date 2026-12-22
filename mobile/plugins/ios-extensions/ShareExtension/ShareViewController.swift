import UIKit
import UniformTypeIdentifiers

private struct SharedFilePayload: Codable {
  let uri: String
  let name: String
  let mime: String
  let size: Int?
}

private struct SharedExtensionPayload: Codable {
  let id: String
  let text: String?
  let url: String?
  let title: String?
  let files: [SharedFilePayload]
  let createdAt: String
}

@objc(ShareViewController)
class ShareViewController: UIViewController {
  private static let appGroupId = "group.com.chewy.bbtalk"
  private static let payloadFileName = "share-payload.json"
  private static let inboxDirName = "share-inbox"
  private static let maxAttachments = 9

  private var didProcess = false

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .clear
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    guard !didProcess else { return }
    didProcess = true
    processIncomingItems()
  }

  private func processIncomingItems() {
    guard let items = extensionContext?.inputItems as? [NSExtensionItem], !items.isEmpty else {
      finishExtension()
      return
    }

    let group = DispatchGroup()
    let syncQueue = DispatchQueue(label: "com.chewy.bbtalk.share.sync")

    var collectedTexts: [String] = []
    var collectedUrl: String?
    var collectedTitle: String?
    var collectedFiles: [SharedFilePayload] = []

    for item in items {
      if let attributedTitle = item.attributedTitle?.string.trimmingCharacters(in: .whitespacesAndNewlines),
         !attributedTitle.isEmpty {
        syncQueue.sync {
          if collectedTitle == nil { collectedTitle = attributedTitle }
        }
      }
      if let attributedBody = item.attributedContentText?.string.trimmingCharacters(in: .whitespacesAndNewlines),
         !attributedBody.isEmpty {
        syncQueue.sync { collectedTexts.append(attributedBody) }
      }

      guard let providers = item.attachments else { continue }
      for provider in providers {
        if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
          group.enter()
          loadMediaProvider(provider, typeIdentifier: UTType.image.identifier, defaultExt: "jpg", defaultMime: "image/jpeg") { file in
            if let file = file {
              syncQueue.sync {
                if collectedFiles.count < Self.maxAttachments { collectedFiles.append(file) }
              }
            }
            group.leave()
          }
        } else if provider.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier) {
          group.enter()
          loadMediaProvider(provider, typeIdentifier: UTType.fileURL.identifier, defaultExt: "bin", defaultMime: "application/octet-stream") { file in
            if let file = file {
              syncQueue.sync {
                if collectedFiles.count < Self.maxAttachments { collectedFiles.append(file) }
              }
            }
            group.leave()
          }
        } else if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
          group.enter()
          provider.loadItem(forTypeIdentifier: UTType.url.identifier, options: nil) { data, _ in
            defer { group.leave() }
            if let url = data as? URL {
              if url.isFileURL {
                if let copied = self.copyFileToInbox(sourceURL: url, fallbackName: url.lastPathComponent, fallbackMime: self.mimeType(for: url)) {
                  syncQueue.sync {
                    if collectedFiles.count < Self.maxAttachments { collectedFiles.append(copied) }
                  }
                }
              } else {
                syncQueue.sync {
                  if collectedUrl == nil { collectedUrl = url.absoluteString }
                }
              }
            }
          }
        } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
          group.enter()
          provider.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { data, _ in
            defer { group.leave() }
            if let text = data as? String {
              let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
              if !trimmed.isEmpty {
                syncQueue.sync { collectedTexts.append(trimmed) }
              }
            }
          }
        }
      }
    }

    group.notify(queue: .main) {
      let dedupedTexts = Array(NSOrderedSet(array: collectedTexts)) as? [String] ?? collectedTexts
      let mergedText = dedupedTexts.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
      let payload = SharedExtensionPayload(
        id: UUID().uuidString,
        text: mergedText.isEmpty ? nil : mergedText,
        url: collectedUrl,
        title: collectedTitle,
        files: collectedFiles,
        createdAt: ISO8601DateFormatter().string(from: Date())
      )

      if self.writePayload(payload) {
        self.openHostApp(url: URL(string: "bbtalk://share")!)
      }
      self.finishExtension()
    }
  }

  private func loadMediaProvider(
    _ provider: NSItemProvider,
    typeIdentifier: String,
    defaultExt: String,
    defaultMime: String,
    completion: @escaping (SharedFilePayload?) -> Void
  ) {
    provider.loadItem(forTypeIdentifier: typeIdentifier, options: nil) { data, _ in
      if let url = data as? URL {
        let name = url.lastPathComponent.isEmpty ? "shared.\(defaultExt)" : url.lastPathComponent
        let mime = self.mimeType(for: url) ?? defaultMime
        completion(self.copyFileToInbox(sourceURL: url, fallbackName: name, fallbackMime: mime))
        return
      }
      if let image = data as? UIImage, let jpeg = image.jpegData(compressionQuality: 0.88) {
        completion(self.writeDataToInbox(data: jpeg, fileName: "shared-image.jpg", mime: "image/jpeg"))
        return
      }
      if let rawData = data as? Data {
        completion(self.writeDataToInbox(data: rawData, fileName: "shared.\(defaultExt)", mime: defaultMime))
        return
      }
      completion(nil)
    }
  }

  private func inboxDirectory() -> URL? {
    guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Self.appGroupId) else {
      return nil
    }
    let inbox = root.appendingPathComponent(Self.inboxDirName, isDirectory: true)
    try? FileManager.default.createDirectory(at: inbox, withIntermediateDirectories: true)
    return inbox
  }

  private func copyFileToInbox(sourceURL: URL, fallbackName: String, fallbackMime: String?) -> SharedFilePayload? {
    guard let inbox = inboxDirectory() else { return nil }
    let accessed = sourceURL.startAccessingSecurityScopedResource()
    defer { if accessed { sourceURL.stopAccessingSecurityScopedResource() } }

    let ext = sourceURL.pathExtension.isEmpty ? (fallbackName as NSString).pathExtension : sourceURL.pathExtension
    let safeExt = ext.isEmpty ? "bin" : ext
    let destURL = inbox.appendingPathComponent("\(UUID().uuidString).\(safeExt)", isDirectory: false)
    do {
      try FileManager.default.copyItem(at: sourceURL, to: destURL)
      let size = (try? destURL.resourceValues(forKeys: [.fileSizeKey]))?.fileSize
      return SharedFilePayload(
        uri: destURL.absoluteString,
        name: fallbackName,
        mime: fallbackMime ?? "application/octet-stream",
        size: size
      )
    } catch {
      return nil
    }
  }

  private func writeDataToInbox(data: Data, fileName: String, mime: String) -> SharedFilePayload? {
    guard let inbox = inboxDirectory() else { return nil }
    let ext = (fileName as NSString).pathExtension
    let safeExt = ext.isEmpty ? "bin" : ext
    let destURL = inbox.appendingPathComponent("\(UUID().uuidString).\(safeExt)", isDirectory: false)
    do {
      try data.write(to: destURL, options: [.atomic])
      return SharedFilePayload(uri: destURL.absoluteString, name: fileName, mime: mime, size: data.count)
    } catch {
      return nil
    }
  }

  private func mimeType(for url: URL) -> String? {
    guard !url.pathExtension.isEmpty,
          let utType = UTType(filenameExtension: url.pathExtension) else {
      return nil
    }
    return utType.preferredMIMEType
  }

  private func writePayload(_ payload: SharedExtensionPayload) -> Bool {
    guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Self.appGroupId) else {
      return false
    }
    let fileURL = root.appendingPathComponent(Self.payloadFileName, isDirectory: false)
    do {
      let data = try JSONEncoder().encode(payload)
      try data.write(to: fileURL, options: [.atomic])
      return true
    } catch {
      return false
    }
  }

  private func openHostApp(url: URL) {
    var responder: UIResponder? = self
    while let current = responder {
      if let application = current as? UIApplication {
        application.open(url, options: [:], completionHandler: nil)
        return
      }
      responder = current.next
    }
  }

  private func finishExtension() {
    extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
  }
}
