/**
 * Intro page Android APK QR: local SVG, exact GitHub Releases payload, no
 * third-party QR request, and the page does not point at scripts/ or README.md.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import jsQR from 'jsqr';

const root = join(__dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const ANDROID_APK_URL = 'https://github.com/Daesung-Kwon/iharu/releases/latest';

function rasterizeQrSvg(svg: string, scale = 8) {
  const viewBox = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
  assert.ok(viewBox, 'QR SVG is missing a square viewBox');
  const dim = Number(viewBox[1]);
  assert.equal(dim, Number(viewBox[2]));

  const dark = new Set<string>();
  for (const match of svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="1" height="1"\/>/g)) {
    dark.add(`${match[1]},${match[2]}`);
  }
  assert.ok(dark.size > 0, 'QR SVG has no dark modules');

  const width = dim * scale;
  const height = dim * scale;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const moduleOn = dark.has(`${Math.floor(x / scale)},${Math.floor(y / scale)}`);
      const i = (y * width + x) * 4;
      data[i] = moduleOn ? 15 : 255;
      data[i + 1] = moduleOn ? 20 : 255;
      data[i + 2] = moduleOn ? 25 : 255;
      data[i + 3] = 255;
    }
  }
  return { data, width, height, dim, dark };
}

test('Android APK QR SVG decodes to the GitHub latest release URL', () => {
  const svg = read('site/assets/android-apk-qr.svg');
  assert.match(svg, /fill="#FFFFFF"/);
  assert.match(svg, /fill="#0F1419"/);
  assert.doesNotMatch(svg, /https?:\/\/(?!www\.w3\.org)/);
  assert.doesNotMatch(svg, /qrserver|googleapis|chart\.googleapis/);

  const raster = rasterizeQrSvg(svg);
  const quiet = 4;
  for (let y = 0; y < raster.dim; y += 1) {
    for (let x = 0; x < raster.dim; x += 1) {
      const inQuiet = x < quiet || y < quiet || x >= raster.dim - quiet || y >= raster.dim - quiet;
      if (inQuiet) assert.equal(raster.dark.has(`${x},${y}`), false, `quiet zone dirty at ${x},${y}`);
    }
  }

  const decoded = jsQR(raster.data, raster.width, raster.height);
  assert.ok(decoded, 'jsQR could not decode the Android QR');
  assert.equal(decoded.data, ANDROID_APK_URL);
});

test('intro page offers Android APK download without pointing at scripts or README', () => {
  const html = read('site/index.html');
  const css = read('site/styles.css');
  assert.match(html, /assets\/android-apk-qr\.svg/);
  assert.match(html, /iPhone · iPad/);
  assert.match(html, />Android</);
  assert.match(html, /휴대전화 카메라로 찍으면 App Store가 열려요/);
  assert.match(html, /휴대전화 카메라로 찍으면 APK를 받을 수 있어요/);
  assert.match(html, /지금은 미리보기 버전이에요\. Google Play 출시를 준비하고 있어요\./);
  assert.match(html, /Android APK 받기/);
  assert.match(html, /나중에 Google Play 버전으로 바꿀 때는 앱을 지우고 다시 설치해야 해요\. 먼저 설정 &gt; 백업을 해 두세요\./);
  assert.match(html, /aria-label="GitHub Releases의 Android APK로 가는 QR 코드"/);
  assert.equal((html.match(/https:\/\/github\.com\/Daesung-Kwon\/iharu\/releases\/latest/g) ?? []).length >= 2, true);
  assert.doesNotMatch(html, /Android는 준비 중/);
  assert.doesNotMatch(html, /미리보기 버전 · Google Play 출시 준비 중/);
  assert.doesNotMatch(html, /안드로이드 폰 카메라로 찍어 APK 받기/);
  assert.doesNotMatch(html, /(?:href|src)=["'][^"']*(?:scripts\/|README\.md)/);
  assert.doesNotMatch(html, /api\.qrserver\.com|qrserver/);
  const newCopy = [
    '지금은 미리보기 버전이에요. Google Play 출시를 준비하고 있어요.',
    '나중에 Google Play 버전으로 바꿀 때는 앱을 지우고 다시 설치해야 해요. 먼저 설정 &gt; 백업을 해 두세요.',
    '휴대전화 카메라로 찍으면 App Store가 열려요',
    '휴대전화 카메라로 찍으면 APK를 받을 수 있어요',
  ];
  for (const line of newCopy) assert.equal(line.includes('·'), false, line);
  assert.match(css, /\.android-caution\s*\{[^}]*color:\s*var\(--text-primary\)/);
  assert.match(css, /@media \(max-width: 599px\)[\s\S]*\.download-qrs\s*\{[^}]*display:\s*none/);
});
