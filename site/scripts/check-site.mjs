#!/usr/bin/env node
/**
 * Local checks for site/: HTML basics, local links, no unexpected external
 * requests, and WCAG contrast of the CSS color tokens.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];

const htmlFiles = ['index.html', 'privacy.html'];
const allowedExternal = [
  /^https:\/\/apps\.apple\.com\/app\/id6758513674$/,
  /^https:\/\/github\.com\/Daesung-Kwon\/iharu\/releases\/latest$/,
  /^https:\/\/iharu\.wodybody\.com\/(?:|privacy\.html|assets\/og\.png)$/,
  /^mailto:i\.haru\.dev@gmail\.com$/,
];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function attrValues(html, attr) {
  const re = new RegExp(`${attr}\\s*=\\s*["']([^"']+)["']`, 'gi');
  return [...html.matchAll(re)].map((m) => m[1]);
}

for (const file of htmlFiles) {
  const html = readFileSync(join(site, file), 'utf8');
  if (!/^<!DOCTYPE html>/i.test(html.trim())) errors.push(`${file}: missing <!DOCTYPE html>`);
  if (!/<html lang="ko">/.test(html)) errors.push(`${file}: missing lang=ko`);
  if (!/<meta charset="UTF-8">/.test(html)) errors.push(`${file}: missing charset`);
  if (!/<meta name="viewport"/.test(html)) errors.push(`${file}: missing viewport`);
  if (!/<title>[^<]+<\/title>/.test(html)) errors.push(`${file}: missing title`);
  if (/api\.qrserver\.com|iharu\.app|BMJUA|스티커|qrserver/.test(html)) {
    errors.push(`${file}: stale or external leftover`);
  }
  if (/(?:href|src)=["'][^"']*(?:scripts\/|README\.md)/.test(html)) {
    errors.push(`${file}: page must not reference scripts/ or README.md`);
  }
  if (file === 'index.html') {
    const required = [
      'iPhone · iPad',
      '휴대전화 카메라로 찍으면 App Store가 열려요',
      '휴대전화 카메라로 찍으면 APK를 받을 수 있어요',
      '지금은 미리보기 버전이에요. Google Play 출시를 준비하고 있어요.',
      '나중에 Google Play 버전으로 바꿀 때는 앱을 지우고 다시 설치해야 해요. 먼저 설정 &gt; 백업을 해 두세요.',
    ];
    for (const line of required) {
      if (!html.includes(line)) errors.push(`index.html: missing copy ${line}`);
    }
    if (/미리보기 버전 ·|안드로이드 폰 카메라로|Android는 준비 중/.test(html)) {
      errors.push('index.html: stale Android download copy');
    }
  }
  if (/linear-gradient|backdrop-filter|box-shadow/.test(html)) {
    errors.push(`${file}: forbidden visual effect in HTML`);
  }

  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dup.length) errors.push(`${file}: duplicate ids ${dup.join(', ')}`);

  for (const src of [...attrValues(html, 'src'), ...attrValues(html, 'href')]) {
    if (src.startsWith('#') || src.startsWith('assets/') || src === 'styles.css' || src === 'index.html' || src === 'privacy.html') {
      const local = src.startsWith('#') ? null : join(site, src);
      if (local && !existsSync(local)) errors.push(`${file}: missing local file ${src}`);
      continue;
    }
    if (!allowedExternal.some((re) => re.test(src))) {
      errors.push(`${file}: unexpected URL ${src}`);
    }
  }

  for (const img of html.matchAll(/<img\b[^>]*>/g)) {
    if (!/\salt=/.test(img[0])) errors.push(`${file}: img missing alt: ${img[0]}`);
  }
}

const css = readFileSync(join(site, 'styles.css'), 'utf8');
if (/linear-gradient|backdrop-filter|box-shadow/.test(css)) {
  errors.push('styles.css: forbidden visual effect');
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}
function lin(c) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
function lum(hex) {
  const [r, g, b] = hexToRgb(hex).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const pairs = [
  ['text.primary on canvas', '#0F1419', '#FFFFFF'],
  ['text.secondary on canvas', '#536471', '#FFFFFF'],
  ['text.muted on canvas', '#5B6B78', '#FFFFFF'],
  ['text.primary on surface', '#0F1419', '#F7F9F9'],
  ['text.secondary on surface', '#536471', '#F7F9F9'],
  ['text.muted on surface', '#5B6B78', '#F7F9F9'],
  ['white label on primary', '#FFFFFF', '#0F1419'],
  ['primary text on canvas', '#0F1419', '#FFFFFF'],
];

console.log('Contrast');
for (const [name, fg, bg] of pairs) {
  const ratio = contrast(fg, bg);
  const ok = ratio >= 4.5;
  console.log(`  ${ok ? 'OK' : 'FAIL'} ${name}: ${ratio.toFixed(2)}:1`);
  if (!ok) errors.push(`contrast ${name} ${ratio.toFixed(2)} < 4.5`);
}

const files = walk(site).filter((p) => !p.endsWith('.md'));
for (const file of files) {
  const rel = relative(site, file);
  if (/\.(html|css|svg)$/.test(file)) {
    const text = readFileSync(file, 'utf8');
    const urls = [...text.matchAll(/https?:\/\/[^"' )\]]+/g)].map((m) => m[0]);
    for (const url of urls) {
      if (!allowedExternal.some((re) => re.test(url)) && !url.startsWith('http://www.w3.org/')) {
        errors.push(`${rel}: unexpected URL ${url}`);
      }
    }
  }
}

if (errors.length) {
  console.error('\nSite check failed:');
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
console.log('\nSite check passed.');
