/**
 * Build an unsigned Microsoft Store .appx package ready for Partner Center upload.
 *
 * For Store submission, set the 3 Partner Center Identity env vars:
 *   MSSTORE_IDENTITY_NAME          (Package/Identity/Name)
 *   MSSTORE_PUBLISHER              (Package/Identity/Publisher, e.g. CN=XXXXXXXX-...)
 *   MSSTORE_PUBLISHER_DISPLAY_NAME (Package/Properties/PublisherDisplayName)
 *
 * Pass --strict in CI to fail if any Partner Center identity variable is missing.
 */
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const strict = process.argv.includes('--strict');
const identityName = process.env.MSSTORE_IDENTITY_NAME || (strict ? '' : 'cone387.BBTalk');
const publisher = process.env.MSSTORE_PUBLISHER || (strict ? '' : 'CN=00000000-0000-0000-0000-000000000000');
const publisherDisplayName = process.env.MSSTORE_PUBLISHER_DISPLAY_NAME || (strict ? '' : 'cone387');

if (strict && (!identityName || !publisher || !publisherDisplayName)) {
  console.error('Missing Microsoft Partner Center identity env vars: MSSTORE_IDENTITY_NAME, MSSTORE_PUBLISHER, MSSTORE_PUBLISHER_DISPLAY_NAME');
  process.exit(1);
}

const cwd = path.resolve(__dirname, '..');
const run = (cmd, args) => {
  const result = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

run('npm', ['run', 'build']);
run('npx', [
  'electron-builder',
  '--win', 'appx',
  '--config', 'electron-builder.msstore.yml',
  '--publish', 'never',
  `-c.appx.identityName=${identityName}`,
  `-c.appx.publisher=${publisher}`,
  `-c.appx.publisherDisplayName=${publisherDisplayName}`,
]);
