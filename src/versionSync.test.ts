/**
 * T1-A: marketing versions and iOS build numbers stay aligned with app.json.
 * Failure messages name every mismatched file and value.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const ROOT = join(__dirname, '..');
const VERSION_RE = /^\d+\.\d+\.\d+$/;

const SOURCE_FILES = [
  'app.json',
  'package.json',
  'android/app/build.gradle',
  'ios/i/Info.plist',
  'ios/i.xcodeproj/project.pbxproj',
] as const;

export type VersionSources = {
  appJson: string;
  packageJson: string;
  buildGradle: string;
  infoPlist: string;
  pbxproj: string;
};

export type VersionSnapshot = {
  canonical: string;
  packageJson: string;
  versionName: string;
  plistShort: string;
  marketingVersions: string[];
  iosBuildNumber: string;
  plistBuild: string;
  projectVersions: string[];
};

function readSources(root: string): VersionSources {
  return {
    appJson: readFileSync(join(root, 'app.json'), 'utf8'),
    packageJson: readFileSync(join(root, 'package.json'), 'utf8'),
    buildGradle: readFileSync(join(root, 'android/app/build.gradle'), 'utf8'),
    infoPlist: readFileSync(join(root, 'ios/i/Info.plist'), 'utf8'),
    pbxproj: readFileSync(join(root, 'ios/i.xcodeproj/project.pbxproj'), 'utf8'),
  };
}

function plistString(plist: string, key: string): string {
  const match = plist.match(new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`));
  if (!match) throw new Error(`ios/i/Info.plist: missing ${key}`);
  return match[1];
}

function gradleVersionName(gradle: string): string {
  const match = gradle.match(/versionName\s+"([^"]+)"/);
  if (!match) throw new Error('android/app/build.gradle: missing versionName');
  return match[1];
}

function pbxValues(pbx: string, key: string): string[] {
  return [...pbx.matchAll(new RegExp(`${key} = ([^;]+);`, 'g'))].map(match => match[1].trim());
}

export function parseVersionSnapshot(sources: VersionSources): VersionSnapshot {
  const app = JSON.parse(sources.appJson) as { expo: { version: string; ios: { buildNumber: string } } };
  const pkg = JSON.parse(sources.packageJson) as { version: string };
  return {
    canonical: app.expo.version,
    packageJson: pkg.version,
    versionName: gradleVersionName(sources.buildGradle),
    plistShort: plistString(sources.infoPlist, 'CFBundleShortVersionString'),
    marketingVersions: pbxValues(sources.pbxproj, 'MARKETING_VERSION'),
    iosBuildNumber: String(app.expo.ios.buildNumber),
    plistBuild: plistString(sources.infoPlist, 'CFBundleVersion'),
    projectVersions: pbxValues(sources.pbxproj, 'CURRENT_PROJECT_VERSION'),
  };
}

export function versionSyncErrors(snapshot: VersionSnapshot): string[] {
  const errors: string[] = [];
  const expected = snapshot.canonical;

  if (!VERSION_RE.test(expected)) {
    errors.push(`app.json: expo.version "${expected}" is not \\d+.\\d+.\\d+`);
  }

  const marketing: Array<[string, string]> = [
    ['package.json', snapshot.packageJson],
    ['android/app/build.gradle', snapshot.versionName],
    ['ios/i/Info.plist', snapshot.plistShort],
  ];
  for (const [file, value] of marketing) {
    if (!VERSION_RE.test(value)) {
      errors.push(`${file}: version "${value}" is not \\d+.\\d+.\\d+`);
    }
    if (value !== expected) {
      errors.push(`${file}: version "${value}" !== app.json expo.version "${expected}"`);
    }
  }

  if (snapshot.marketingVersions.length !== 2) {
    errors.push(
      `ios/i.xcodeproj/project.pbxproj: expected 2 MARKETING_VERSION values, got ${snapshot.marketingVersions.length}`,
    );
  }
  snapshot.marketingVersions.forEach((value, index) => {
    if (!VERSION_RE.test(value)) {
      errors.push(
        `ios/i.xcodeproj/project.pbxproj: MARKETING_VERSION[${index}] "${value}" is not \\d+.\\d+.\\d+`,
      );
    }
    if (value !== expected) {
      errors.push(
        `ios/i.xcodeproj/project.pbxproj: MARKETING_VERSION[${index}] "${value}" !== app.json expo.version "${expected}"`,
      );
    }
  });

  const builds: Array<[string, string]> = [
    ['app.json ios.buildNumber', snapshot.iosBuildNumber],
    ['ios/i/Info.plist CFBundleVersion', snapshot.plistBuild],
  ];
  snapshot.projectVersions.forEach((value, index) => {
    builds.push([`ios/i.xcodeproj/project.pbxproj CURRENT_PROJECT_VERSION[${index}]`, value]);
  });
  if (snapshot.projectVersions.length !== 2) {
    errors.push(
      `ios/i.xcodeproj/project.pbxproj: expected 2 CURRENT_PROJECT_VERSION values, got ${snapshot.projectVersions.length}`,
    );
  }
  const buildCanonical = snapshot.iosBuildNumber;
  for (const [label, value] of builds) {
    if (value !== buildCanonical) {
      errors.push(`${label} "${value}" !== app.json ios.buildNumber "${buildCanonical}"`);
    }
  }

  return errors;
}

export function assertVersionSync(sources: VersionSources): VersionSnapshot {
  const snapshot = parseVersionSnapshot(sources);
  const errors = versionSyncErrors(snapshot);
  assert.equal(errors.length, 0, errors.join('\n'));
  return snapshot;
}

function writeFixture(overrides: Partial<Record<(typeof SOURCE_FILES)[number], string>>): string {
  const dir = mkdtempSync(join(tmpdir(), 'iharu-version-sync-'));
  for (const rel of SOURCE_FILES) {
    const dest = join(dir, rel);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, overrides[rel] ?? readFileSync(join(ROOT, rel), 'utf8'));
  }
  return dir;
}

test('A1/A7 current repo marketing versions and iOS build numbers match app.json', () => {
  const snapshot = assertVersionSync(readSources(ROOT));
  assert.match(snapshot.canonical, VERSION_RE);
  assert.equal(snapshot.packageJson, snapshot.canonical);
  assert.equal(snapshot.versionName, snapshot.canonical);
  assert.equal(snapshot.plistShort, snapshot.canonical);
  assert.deepEqual(snapshot.marketingVersions, [snapshot.canonical, snapshot.canonical]);
  assert.equal(snapshot.plistBuild, snapshot.iosBuildNumber);
  assert.deepEqual(snapshot.projectVersions, [snapshot.iosBuildNumber, snapshot.iosBuildNumber]);
});

test('A2 package.json mismatch fails and names package.json', () => {
  const dir = writeFixture({
    'package.json': readFileSync(join(ROOT, 'package.json'), 'utf8').replace(
      /"version": "[^"]+"/,
      '"version": "1.3.0"',
    ),
  });
  const errors = versionSyncErrors(parseVersionSnapshot(readSources(dir)));
  assert.ok(errors.length > 0);
  assert.ok(errors.some(line => line.includes('package.json')), errors.join('\n'));
});

test('A3 versionName mismatch fails and names build.gradle', () => {
  const dir = writeFixture({
    'android/app/build.gradle': readFileSync(join(ROOT, 'android/app/build.gradle'), 'utf8').replace(
      /versionName "[^"]+"/,
      'versionName "1.3.0"',
    ),
  });
  const errors = versionSyncErrors(parseVersionSnapshot(readSources(dir)));
  assert.ok(errors.length > 0);
  assert.ok(errors.some(line => line.includes('build.gradle')), errors.join('\n'));
});

test('A4 one MARKETING_VERSION mismatch fails and names project.pbxproj', () => {
  const pbx = readFileSync(join(ROOT, 'ios/i.xcodeproj/project.pbxproj'), 'utf8');
  const dir = writeFixture({
    'ios/i.xcodeproj/project.pbxproj': pbx.replace('MARKETING_VERSION = 1.3.1;', 'MARKETING_VERSION = 1.3.0;'),
  });
  const errors = versionSyncErrors(parseVersionSnapshot(readSources(dir)));
  assert.ok(errors.length > 0);
  assert.ok(errors.some(line => line.includes('project.pbxproj')), errors.join('\n'));
});

test('A5 malformed marketing version fails', () => {
  const dir = writeFixture({
    'app.json': readFileSync(join(ROOT, 'app.json'), 'utf8').replace(
      /"version": "[^"]+"/,
      '"version": "1.3"',
    ),
  });
  const errors = versionSyncErrors(parseVersionSnapshot(readSources(dir)));
  assert.ok(errors.length > 0);
  assert.ok(errors.some(line => line.includes('app.json') && line.includes('1.3')), errors.join('\n'));
});

test('A6 mismatched iOS build numbers fail', () => {
  const dir = writeFixture({
    'ios/i/Info.plist': readFileSync(join(ROOT, 'ios/i/Info.plist'), 'utf8').replace(
      /<key>CFBundleVersion<\/key>\s*<string>[^<]*<\/string>/,
      '<key>CFBundleVersion</key>\n    <string>9</string>',
    ),
  });
  const errors = versionSyncErrors(parseVersionSnapshot(readSources(dir)));
  assert.ok(errors.length > 0);
  assert.ok(
    errors.some(line => line.includes('CFBundleVersion') || line.includes('Info.plist')),
    errors.join('\n'),
  );
});
