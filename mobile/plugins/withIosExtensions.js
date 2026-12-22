const fs = require('node:fs');
const path = require('node:path');
const { withXcodeProject, withDangerousMod } = require('expo/config-plugins');

const APP_GROUP_ID = 'group.com.chewy.bbtalk';
const WIDGET_TARGET_NAME = 'BBTalkWidgetExtension';
const SHARE_TARGET_NAME = 'BBTalkShareExtension';

const MAIN_APP_BRIDGE_FILES = [
  'HomeWidgetModule.swift',
  'HomeWidgetModule.m',
  'BBTalkShareBridge.swift',
  'BBTalkShareBridge.m',
];

const EXTENSION_SPECS = [
  {
    name: WIDGET_TARGET_NAME,
    bundleSuffix: 'widget',
    sourceDir: 'WidgetExtension',
    swiftFiles: ['BBTalkWidget.swift'],
    infoPlist: 'Info.plist',
    entitlements: 'BBTalkWidgetExtension.entitlements',
    frameworks: ['WidgetKit.framework', 'SwiftUI.framework'],
  },
  {
    name: SHARE_TARGET_NAME,
    bundleSuffix: 'share',
    sourceDir: 'ShareExtension',
    swiftFiles: ['ShareViewController.swift'],
    infoPlist: 'Info.plist',
    entitlements: 'BBTalkShareExtension.entitlements',
    frameworks: ['UIKit.framework', 'UniformTypeIdentifiers.framework'],
  },
];

function copyFileSynced(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const content = fs.readFileSync(src);
  if (fs.existsSync(dest) && Buffer.compare(fs.readFileSync(dest), content) === 0) return;
  fs.writeFileSync(dest, content);
}

function copyNativeExtensionAssets(iosRoot, appName) {
  const templatesRoot = path.join(__dirname, 'ios-extensions');
  const mainAppDir = path.join(iosRoot, appName);

  for (const file of MAIN_APP_BRIDGE_FILES) {
    copyFileSynced(
      path.join(templatesRoot, 'MainApp', file),
      path.join(mainAppDir, file),
    );
  }

  for (const spec of EXTENSION_SPECS) {
    const destDir = path.join(iosRoot, spec.name);
    fs.mkdirSync(destDir, { recursive: true });
    const filesToCopy = [...spec.swiftFiles, spec.infoPlist, spec.entitlements];
    for (const file of filesToCopy) {
      copyFileSynced(
        path.join(templatesRoot, spec.sourceDir, file),
        path.join(destDir, file),
      );
    }
  }
}

function addMainAppBridgeSources(xcodeProject, appName) {
  const mainTarget = xcodeProject.getFirstTarget();
  if (!mainTarget) return;
  const appGroupKey = xcodeProject.findPBXGroupKey({ name: appName }) || xcodeProject.findPBXGroupKey({ path: appName });

  for (const file of MAIN_APP_BRIDGE_FILES) {
    const relPath = `${appName}/${file}`;
    const alreadyExists = Object.values(xcodeProject.pbxFileReferenceSection() || {}).some(
      (entry) => typeof entry === 'object' && (entry.path === file || entry.path === `"${file}"` || entry.path === relPath || entry.path === `"${relPath}"`),
    );
    if (alreadyExists) continue;
    xcodeProject.addSourceFile(relPath, { target: mainTarget.uuid }, appGroupKey);
  }
}

function ensureExtensionTarget(xcodeProject, spec, options) {
  const { bundleIdentifier, version, buildNumber, developmentTeam } = options;
  const existing = xcodeProject.pbxTargetByName(spec.name);
  if (existing) return;

  const targetBundleId = `${bundleIdentifier}.${spec.bundleSuffix}`;
  const target = xcodeProject.addTarget(spec.name, 'app_extension', spec.name, targetBundleId);

  const pbxGroup = xcodeProject.addPbxGroup(
    [...spec.swiftFiles, spec.infoPlist, spec.entitlements],
    spec.name,
    spec.name,
  );
  const mainGroupKey = xcodeProject.getFirstProject().firstProject.mainGroup;
  xcodeProject.addToPbxGroup(pbxGroup.uuid, mainGroupKey);

  xcodeProject.addBuildPhase(
    spec.swiftFiles.map((f) => `${spec.name}/${f}`),
    'PBXSourcesBuildPhase',
    'Sources',
    target.uuid,
  );
  xcodeProject.addBuildPhase(
    [],
    'PBXResourcesBuildPhase',
    'Resources',
    target.uuid,
  );
  xcodeProject.addBuildPhase(
    spec.frameworks,
    'PBXFrameworksBuildPhase',
    'Frameworks',
    target.uuid,
  );

  const configurations = xcodeProject.pbxXCBuildConfigurationSection();
  for (const key of Object.keys(configurations)) {
    const cfg = configurations[key];
    if (!cfg || typeof cfg !== 'object' || !cfg.buildSettings) continue;
    if (cfg.buildSettings.PRODUCT_NAME !== `"${spec.name}"` && cfg.buildSettings.PRODUCT_NAME !== spec.name) {
      continue;
    }
    Object.assign(cfg.buildSettings, {
      APPLICATION_EXTENSION_API_ONLY: 'YES',
      CLANG_ENABLE_MODULES: 'YES',
      CODE_SIGN_ENTITLEMENTS: `"${spec.name}/${spec.entitlements}"`,
      CURRENT_PROJECT_VERSION: `"${buildNumber}"`,
      INFOPLIST_FILE: `"${spec.name}/${spec.infoPlist}"`,
      IPHONEOS_DEPLOYMENT_TARGET: '16.0',
      LD_RUNPATH_SEARCH_PATHS: '"$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"',
      MARKETING_VERSION: `"${version}"`,
      PRODUCT_BUNDLE_IDENTIFIER: `"${targetBundleId}"`,
      SKIP_INSTALL: 'YES',
      SWIFT_EMIT_LOC_STRINGS: 'YES',
      SWIFT_VERSION: '5.0',
      TARGETED_DEVICE_FAMILY: '"1"',
      ...(developmentTeam ? { DEVELOPMENT_TEAM: developmentTeam } : {}),
    });
  }
}

function attachEasAppExtensions(config, bundleIdentifier) {
  config.extra = config.extra || {};
  config.extra.eas = config.extra.eas || {};
  config.extra.eas.build = config.extra.eas.build || {};
  config.extra.eas.build.experimental = config.extra.eas.build.experimental || {};
  config.extra.eas.build.experimental.ios = config.extra.eas.build.experimental.ios || {};

  const existing = Array.isArray(config.extra.eas.build.experimental.ios.appExtensions)
    ? config.extra.eas.build.experimental.ios.appExtensions
    : [];
  const byName = new Map(existing.map((ext) => [ext.targetName, ext]));

  for (const spec of EXTENSION_SPECS) {
    byName.set(spec.name, {
      targetName: spec.name,
      bundleIdentifier: `${bundleIdentifier}.${spec.bundleSuffix}`,
      entitlements: {
        'com.apple.security.application-groups': [APP_GROUP_ID],
      },
    });
  }

  config.extra.eas.build.experimental.ios.appExtensions = Array.from(byName.values());
  return config;
}

function withIosExtensions(config) {
  const bundleIdentifier = config.ios?.bundleIdentifier || 'com.chewy.bbtalk';
  const version = config.version || '1.0.0';
  const buildNumber = config.ios?.buildNumber || '1';
  const developmentTeam = config.ios?.appleTeamId || '3GB4JPZU5X';

  config = attachEasAppExtensions(config, bundleIdentifier);

  config = withDangerousMod(config, [
    'ios',
    async (mod) => {
      const appName = mod.modRequest.projectName || 'BBTalk';
      copyNativeExtensionAssets(mod.modRequest.platformProjectRoot, appName);
      return mod;
    },
  ]);

  config = withXcodeProject(config, (mod) => {
    const appName = mod.modRequest.projectName || 'BBTalk';
    addMainAppBridgeSources(mod.modResults, appName);
    for (const spec of EXTENSION_SPECS) {
      ensureExtensionTarget(mod.modResults, spec, {
        bundleIdentifier,
        version,
        buildNumber,
        developmentTeam,
      });
    }
    return mod;
  });

  return config;
}

module.exports = withIosExtensions;
module.exports.APP_GROUP_ID = APP_GROUP_ID;
module.exports.EXTENSION_SPECS = EXTENSION_SPECS;
module.exports.MAIN_APP_BRIDGE_FILES = MAIN_APP_BRIDGE_FILES;
module.exports.attachEasAppExtensions = attachEasAppExtensions;
module.exports.copyNativeExtensionAssets = copyNativeExtensionAssets;
