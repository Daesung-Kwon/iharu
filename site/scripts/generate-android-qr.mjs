#!/usr/bin/env node
/**
 * Build the Android APK QR as a local SVG. No network request.
 * Payload: https://github.com/Daesung-Kwon/iharu/releases/latest
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

export const ANDROID_APK_URL = 'https://github.com/Daesung-Kwon/iharu/releases/latest';
export const QR_MARGIN = 4;
export const QR_DARK = '#0F1419';
export const QR_LIGHT = '#FFFFFF';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = join(site, 'assets', 'android-apk-qr.svg');

export function buildAndroidQrSvg(url = ANDROID_APK_URL) {
  const qr = QRCode.create(url, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const dim = size + QR_MARGIN * 2;
  const rects = [];

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (qr.modules.get(x, y)) {
        rects.push(`<rect x="${x + QR_MARGIN}" y="${y + QR_MARGIN}" width="1" height="1"/>`);
      }
    }
  }

  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${dim * 8}" height="${dim * 8}" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges" role="img" aria-label="GitHub Releases의 Android APK로 가는 QR 코드">`,
    `<rect width="${dim}" height="${dim}" fill="${QR_LIGHT}"/>`,
    `<g fill="${QR_DARK}">`,
    ...rects,
    '</g>',
    '</svg>',
    '',
  ].join('\n');
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirectRun) {
  writeFileSync(outFile, buildAndroidQrSvg());
  console.log(`Wrote ${outFile}`);
}
