const fs = require('node:fs');
const path = require('node:path');
const xcode = require('xcode');
const pbxprojParser = require('xcode/lib/parser/pbxproj');
const withIosLocalization = require('../../plugins/withIosLocalization');
const {
  applyInfoPlistLocalization,
  applyXcodeProjectLocalization,
  quoteXcodeValue,
} = withIosLocalization;

function createMockXcodeProject(initial = {}) {
  const project = xcode.project('BBTalk.xcodeproj/project.pbxproj');
  project.hash = {
    project: {
      objects: {
        PBXProject: {
          ROOT_UUID: {
            isa: 'PBXProject',
            developmentRegion: initial.developmentRegion ?? 'en',
            knownRegions: initial.knownRegions ?? ['en', 'Base'],
          },
        },
      },
      rootObject: 'ROOT_UUID',
    },
  };
  return project;
}

describe('withIosLocalization config plugin', () => {
  it('quotes Xcode region values with hyphens without double-quoting', () => {
    expect(quoteXcodeValue('zh-Hans')).toBe('"zh-Hans"');
    expect(quoteXcodeValue('"zh-Hans"')).toBe('"zh-Hans"');
    expect(quoteXcodeValue('Base')).toBe('Base');
    expect(quoteXcodeValue('en')).toBe('en');
  });

  it('sets Simplified Chinese localization keys in Info.plist', () => {
    const infoPlist = { CFBundleDevelopmentRegion: '$(DEVELOPMENT_LANGUAGE)' };
    applyInfoPlistLocalization(infoPlist);

    expect(infoPlist.CFBundleDevelopmentRegion).toBe('zh-Hans');
    expect(infoPlist.CFBundleLocalizations).toEqual(['zh-Hans']);
    expect(infoPlist.CFBundleAllowMixedLocalizations).toBe(true);
  });

  it('replaces default English developmentRegion and knownRegions with quoted zh-Hans idempotently', () => {
    const project = createMockXcodeProject();

    applyXcodeProjectLocalization(project);
    applyXcodeProjectLocalization(project);

    const projectObj = project.pbxProjectSection().ROOT_UUID;
    expect(projectObj.developmentRegion).toBe('"zh-Hans"');
    expect(projectObj.knownRegions).toEqual(['"zh-Hans"', 'Base']);

    const serialized = project.writeSync();
    expect(serialized).toContain('developmentRegion = "zh-Hans";');
    expect(serialized).not.toContain('\ten,');
    expect(() => pbxprojParser.parse(serialized)).not.toThrow();
  });

  it('keeps English in knownRegions when explicitly declared in localizations', () => {
    const project = createMockXcodeProject();

    applyXcodeProjectLocalization(project, {
      developmentRegion: 'zh-Hans',
      localizations: ['zh-Hans', 'en'],
    });

    const projectObj = project.pbxProjectSection().ROOT_UUID;
    expect(projectObj.developmentRegion).toBe('"zh-Hans"');
    expect(projectObj.knownRegions).toEqual(['"zh-Hans"', 'en', 'Base']);
  });

  it('wires both Info.plist and Xcode project mods through the Expo config plugin', async () => {
    const config = withIosLocalization({
      name: 'BBTalk',
      slug: 'mobile',
      ios: {
        infoPlist: {
          CFBundleDevelopmentRegion: 'zh-Hans',
          CFBundleLocalizations: ['zh-Hans'],
        },
      },
    });

    const plistMod = await config.mods.ios.infoPlist({
      ...config,
      modRequest: { projectRoot: '/tmp/test', platform: 'ios', modName: 'infoPlist' },
      modResults: { CFBundleDevelopmentRegion: '$(DEVELOPMENT_LANGUAGE)' },
    });
    expect(plistMod.modResults.CFBundleDevelopmentRegion).toBe('zh-Hans');
    expect(plistMod.modResults.CFBundleLocalizations).toEqual(['zh-Hans']);
    expect(plistMod.modResults.CFBundleAllowMixedLocalizations).toBe(true);

    const project = createMockXcodeProject();
    const projectMod = await config.mods.ios.xcodeproj({
      ...config,
      modRequest: { projectRoot: '/tmp/test', platform: 'ios', modName: 'xcodeproj' },
      modResults: project,
    });
    expect(projectMod.modResults.pbxProjectSection().ROOT_UUID.developmentRegion).toBe('"zh-Hans"');
    expect(projectMod.modResults.pbxProjectSection().ROOT_UUID.knownRegions).toEqual([
      '"zh-Hans"',
      'Base',
    ]);
  });

  it('keeps app.json, zh-Hans locale resource, and iOS extension plists aligned', () => {
    const mobileRoot = path.resolve(__dirname, '../..');
    const appJson = JSON.parse(fs.readFileSync(path.join(mobileRoot, 'app.json'), 'utf8'));
    const localePath = path.join(mobileRoot, appJson.expo.locales['zh-Hans']);
    const localeJson = JSON.parse(fs.readFileSync(localePath, 'utf8'));

    expect(appJson.expo.plugins).toContain('./plugins/withIosLocalization');
    expect(appJson.expo.ios.infoPlist.CFBundleDevelopmentRegion).toBe('zh-Hans');
    expect(appJson.expo.ios.infoPlist.CFBundleLocalizations).toEqual(['zh-Hans']);
    expect(appJson.expo.ios.infoPlist.CFBundleAllowMixedLocalizations).toBe(true);

    expect(localeJson.ios.CFBundleDisplayName).toBe('BBTalk');
    for (const key of [
      'NSFaceIDUsageDescription',
      'NSMicrophoneUsageDescription',
      'NSSpeechRecognitionUsageDescription',
      'NSPhotoLibraryUsageDescription',
      'NSLocationWhenInUseUsageDescription',
      'NSCameraUsageDescription',
    ]) {
      expect(localeJson.ios[key]).toBe(appJson.expo.ios.infoPlist[key]);
    }
    expect(localeJson.android.app_name).toBe('BBTalk');

    for (const extDir of ['ShareExtension', 'WidgetExtension']) {
      const plist = fs.readFileSync(
        path.join(mobileRoot, 'plugins', 'ios-extensions', extDir, 'Info.plist'),
        'utf8',
      );
      expect(plist).toContain('<key>CFBundleLocalizations</key>');
      expect(plist).toContain('<string>zh-Hans</string>');
    }
  });
});
