#!/usr/bin/env node
/**
 * Rasterize the committed Android QR SVG and decode it with jsQR.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import jsQR from 'jsqr';

export const ANDROID_APK_URL = 'https://github.com/Daesung-Kwon/iharu/releases/latest';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const svgPath = join(site, 'assets', 'android-apk-qr.svg');

function parseSvg(svg) {
  const viewBox = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
  if (!viewBox) throw new Error('QR SVG is missing a square viewBox');
  const dim = Number(viewBox[1]);
  if (dim !== Number(viewBox[2])) throw new Error('QR SVG viewBox is not square');

  const dark = new Set();
  for (const match of svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="1" height="1"\/>/g)) {
    dark.add(`${match[1]},${match[2]}`);
  }
  if (dark.size === 0) throw new Error('QR SVG has no dark modules');
  return { dim, dark };
}

export function rasterizeQrSvg(svg, scale = 8) {
  const { dim, dark } = parseSvg(svg);
  const width = dim * scale;
  const height = dim * scale;
  const data = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const moduleOn = dark.has(`${Math.floor(x / scale)},${Math.floor(y / scale)}`);
      const i = (y * width + x) * 4;
      const v = moduleOn ? 15 : 255;
      data[i] = v;
      data[i + 1] = moduleOn ? 20 : 255;
      data[i + 2] = moduleOn ? 25 : 255;
      data[i + 3] = 255;
    }
  }

  return { data, width, height, dim, dark };
}

export function decodeAndroidQrSvg(svg = readFileSync(svgPath, 'utf8')) {
  const raster = rasterizeQrSvg(svg);
  const decoded = jsQR(raster.data, raster.width, raster.height);
  if (!decoded) throw new Error('jsQR could not decode the Android QR');
  return { payload: decoded.data, raster };
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirectRun) {
  const { payload, raster } = decodeAndroidQrSvg();
  const quiet = 4;
  let quietOk = true;
  for (let y = 0; y < raster.dim; y += 1) {
    for (let x = 0; x < raster.dim; x += 1) {
      const inQuiet = x < quiet || y < quiet || x >= raster.dim - quiet || y >= raster.dim - quiet;
      if (inQuiet && raster.dark.has(`${x},${y}`)) quietOk = false;
    }
  }
  console.log(`decoded: ${payload}`);
  console.log(`quiet zone ${quiet} modules: ${quietOk ? 'OK' : 'FAIL'}`);
  if (payload !== ANDROID_APK_URL || !quietOk) process.exit(1);
}
