const { withInfoPlist, withXcodeProject } = require('expo/config-plugins');

const DEFAULT_DEVELOPMENT_REGION = 'zh-Hans';
const DEFAULT_LOCALIZATIONS = ['zh-Hans'];

function unquoteXcodeValue(value) {
  const str = String(value ?? '').trim();
  if (str.length >= 2 && str.startsWith('"') && str.endsWith('"')) {
    return str.slice(1, -1);
  }
  return str;
}

function quoteXcodeValue(value) {
  const raw = unquoteXcodeValue(value);
  if (!raw) return raw;
  return /^[A-Za-z0-9_./]+$/.test(raw) ? raw : `"${raw}"`;
}

function normalizeLocalizations(localizations, fallback = DEFAULT_LOCALIZATIONS) {
  if (!Array.isArray(localizations)) return [...fallback];
  const normalized = [];
  for (const item of localizations) {
    const clean = unquoteXcodeValue(item);
    if (clean && !normalized.includes(clean)) {
      normalized.push(clean);
    }
  }
  return normalized.length > 0 ? normalized : [...fallback];
}

function applyInfoPlistLocalization(infoPlist, options = {}) {
  const developmentRegion =
    unquoteXcodeValue(options.developmentRegion) || DEFAULT_DEVELOPMENT_REGION;
  const localizations = normalizeLocalizations(
    options.localizations,
    [developmentRegion],
  );

  infoPlist.CFBundleDevelopmentRegion = developmentRegion;
  infoPlist.CFBundleLocalizations = localizations;
  infoPlist.CFBundleAllowMixedLocalizations = true;
  return infoPlist;
}

function applyXcodeProjectLocalization(xcodeProject, options = {}) {
  const developmentRegion =
    unquoteXcodeValue(options.developmentRegion) || DEFAULT_DEVELOPMENT_REGION;
  const localizations = normalizeLocalizations(
    options.localizations,
    [developmentRegion],
  );
  const firstProject = xcodeProject.getFirstProject();
  if (!firstProject || !firstProject.uuid) return xcodeProject;

  const projectSection = xcodeProject.pbxProjectSection();
  const projectObj = projectSection && projectSection[firstProject.uuid];
  if (!projectObj || typeof projectObj !== 'object') return xcodeProject;

  projectObj.developmentRegion = quoteXcodeValue(developmentRegion);

  const existingRegions = Array.isArray(projectObj.knownRegions)
    ? projectObj.knownRegions
    : [];
  const nextRegions = [];
  const seen = new Set();

  const pushRegion = (region) => {
    const raw = unquoteXcodeValue(region);
    if (!raw || seen.has(raw)) return;
    seen.add(raw);
    nextRegions.push(quoteXcodeValue(raw));
  };

  for (const lang of localizations) {
    pushRegion(lang);
  }
  pushRegion(developmentRegion);
  pushRegion('Base');

  const keepEnglish = localizations.includes('en') || developmentRegion === 'en';
  for (const region of existingRegions) {
    const raw = unquoteXcodeValue(region);
    if (raw === 'en' && !keepEnglish) continue;
    pushRegion(raw);
  }

  projectObj.knownRegions = nextRegions;
  return xcodeProject;
}

function withIosLocalization(config, options = {}) {
  const infoPlist = config.ios?.infoPlist || {};
  const developmentRegion =
    options.developmentRegion ||
    infoPlist.CFBundleDevelopmentRegion ||
    DEFAULT_DEVELOPMENT_REGION;
  const localizations = normalizeLocalizations(
    options.localizations || infoPlist.CFBundleLocalizations,
    [developmentRegion],
  );

  config = withInfoPlist(config, (mod) => {
    applyInfoPlistLocalization(mod.modResults, {
      developmentRegion,
      localizations,
    });
    return mod;
  });

  config = withXcodeProject(config, (mod) => {
    applyXcodeProjectLocalization(mod.modResults, {
      developmentRegion,
      localizations,
    });
    return mod;
  });

  return config;
}

module.exports = withIosLocalization;
module.exports.DEFAULT_DEVELOPMENT_REGION = DEFAULT_DEVELOPMENT_REGION;
module.exports.DEFAULT_LOCALIZATIONS = DEFAULT_LOCALIZATIONS;
module.exports.quoteXcodeValue = quoteXcodeValue;
module.exports.applyInfoPlistLocalization = applyInfoPlistLocalization;
module.exports.applyXcodeProjectLocalization = applyXcodeProjectLocalization;
