const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const plugin = require('../../plugins/withIosExtensions');

describe('withIosExtensions config plugin', () => {
  it('attaches both Widget and Share extension metadata for EAS Build', () => {
    const config = plugin.attachEasAppExtensions({ ios: { bundleIdentifier: 'com.chewy.bbtalk' } }, 'com.chewy.bbtalk');
    const extensions = config.extra.eas.build.experimental.ios.appExtensions;

    expect(extensions).toEqual([
      {
        targetName: 'BBTalkWidgetExtension',
        bundleIdentifier: 'com.chewy.bbtalk.widget',
        entitlements: {
          'com.apple.security.application-groups': ['group.com.chewy.bbtalk'],
        },
      },
      {
        targetName: 'BBTalkShareExtension',
        bundleIdentifier: 'com.chewy.bbtalk.share',
        entitlements: {
          'com.apple.security.application-groups': ['group.com.chewy.bbtalk'],
        },
      },
    ]);
  });

  it('copies all native Swift/Obj-C bridge, WidgetKit, and Share Extension files idempotently', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bbtalk-ios-ext-'));
    try {
      plugin.copyNativeExtensionAssets(tmpRoot, 'BBTalk');
      plugin.copyNativeExtensionAssets(tmpRoot, 'BBTalk');

      for (const file of plugin.MAIN_APP_BRIDGE_FILES) {
        const dest = path.join(tmpRoot, 'BBTalk', file);
        expect(fs.existsSync(dest)).toBe(true);
      }

      const widgetSwift = fs.readFileSync(path.join(tmpRoot, 'BBTalkWidgetExtension', 'BBTalkWidget.swift'), 'utf8');
      expect(widgetSwift).toContain('group.com.chewy.bbtalk');
      expect(widgetSwift).toContain('bbtalk://compose');
      expect(widgetSwift).toContain('bbtalk://compose?mode=voice');
      expect(widgetSwift).toContain('accessoryCircular');
      expect(widgetSwift).toContain('accessoryRectangular');
      expect(widgetSwift).toContain('accessoryInline');

      const shareSwift = fs.readFileSync(path.join(tmpRoot, 'BBTalkShareExtension', 'ShareViewController.swift'), 'utf8');
      expect(shareSwift).toContain('group.com.chewy.bbtalk');
      expect(shareSwift).toContain('bbtalk://share');

      const widgetEntitlements = fs.readFileSync(
        path.join(tmpRoot, 'BBTalkWidgetExtension', 'BBTalkWidgetExtension.entitlements'),
        'utf8',
      );
      expect(widgetEntitlements).toContain('group.com.chewy.bbtalk');

      const shareEntitlements = fs.readFileSync(
        path.join(tmpRoot, 'BBTalkShareExtension', 'BBTalkShareExtension.entitlements'),
        'utf8',
      );
      expect(shareEntitlements).toContain('group.com.chewy.bbtalk');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
