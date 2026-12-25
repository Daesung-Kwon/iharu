/**
 * T1-C: native icon copies stay pixel/mask aligned with assets/.
 * PNG decode uses Node zlib only — no new npm dependency.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { inflateSync } from 'node:zlib';

const ROOT = join(__dirname, '..', '..');

const LIGHT_MASTER = 'assets/icon.png';
const DARK_MASTER = 'assets/icon-dark.png';
const TINTED_MASTER = 'assets/icon-tinted.png';
const NOTIF_MASTER = 'assets/notification-icon.png';
const IOS_LIGHT = 'ios/i/Images.xcassets/AppIcon.appiconset/App-Icon-1024x1024@1x.png';
const IOS_DARK = 'ios/i/Images.xcassets/AppIcon.appiconset/App-Icon-dark-1024x1024@1x.png';
const IOS_TINTED = 'ios/i/Images.xcassets/AppIcon.appiconset/App-Icon-tinted-1024x1024@1x.png';

const NOTIF_DENSITIES = [
  ['mdpi', 24],
  ['hdpi', 36],
  ['xhdpi', 48],
  ['xxhdpi', 72],
  ['xxxhdpi', 96],
] as const;

const SUN_V2 = { r: 0xf5, g: 0x9e, b: 0x0b };
const INK = { r: 0x0f, g: 0x14, b: 0x19 };

type DecodedPng = {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  hasAlphaChannel: boolean;
  data: Buffer;
};

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buf: Buffer, label: string): DecodedPng {
  assert.equal(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), true, `${label}: not a PNG`);
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let hasTrns = false;
  const idat: Buffer[] = [];

  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'tRNS') {
      hasTrns = true;
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }

  assert.equal(bitDepth, 8, `${label}: expected 8-bit PNG`);
  assert.equal(interlace, 0, `${label}: interlaced PNG is unsupported`);
  assert.ok(colorType === 2 || colorType === 6, `${label}: expected RGB or RGBA, got color type ${colorType}`);

  const bpp = colorType === 6 ? 4 : 3;
  const inflated = inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  assert.equal(inflated.length, (stride + 1) * height, `${label}: unexpected inflated size`);

  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = inflated[y * (stride + 1)];
    const src = inflated.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const dest = raw.subarray(y * stride, (y + 1) * stride);
    const prev = y === 0 ? null : raw.subarray((y - 1) * stride, y * stride);
    for (let x = 0; x < stride; x++) {
      const left = x >= bpp ? dest[x - bpp] : 0;
      const up = prev ? prev[x] : 0;
      const upLeft = prev && x >= bpp ? prev[x - bpp] : 0;
      let value = src[x];
      if (filter === 1) value = (value + left) & 255;
      else if (filter === 2) value = (value + up) & 255;
      else if (filter === 3) value = (value + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) value = (value + paeth(left, up, upLeft)) & 255;
      else assert.equal(filter, 0, `${label}: unsupported PNG filter ${filter}`);
      dest[x] = value;
    }
  }

  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0, p = 0; i < raw.length; i += bpp, p += 4) {
    rgba[p] = raw[i];
    rgba[p + 1] = raw[i + 1];
    rgba[p + 2] = raw[i + 2];
    rgba[p + 3] = colorType === 6 ? raw[i + 3] : 255;
  }

  return {
    width,
    height,
    bitDepth,
    colorType,
    hasAlphaChannel: colorType === 6 || hasTrns,
    data: rgba,
  };
}

function loadPng(root: string, rel: string): DecodedPng {
  return decodePng(readFileSync(join(root, rel)), rel);
}

function pixelHash(png: DecodedPng): string {
  return createHash('sha256').update(png.data).digest('hex');
}

function assertOpaqueWhiteOrClear(png: DecodedPng, label: string) {
  for (let i = 0; i < png.data.length; i += 4) {
    const r = png.data[i];
    const g = png.data[i + 1];
    const b = png.data[i + 2];
    const a = png.data[i + 3];
    if (a === 0) continue;
    assert.ok(
      r >= 250 && g >= 250 && b >= 250,
      `${label}: notification pixel is not white+transparent (rgb ${r},${g},${b} a ${a})`,
    );
  }
}

function colorCount(png: DecodedPng, color: { r: number; g: number; b: number }): number {
  let count = 0;
  for (let i = 0; i < png.data.length; i += 4) {
    if (png.data[i] === color.r && png.data[i + 1] === color.g && png.data[i + 2] === color.b && png.data[i + 3] > 0) {
      count++;
    }
  }
  return count;
}

function boxDownsample(src: DecodedPng, size: number): DecodedPng {
  const data = Buffer.alloc(size * size * 4);
  const sx = src.width / size;
  const sy = src.height / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      const y0 = Math.floor(y * sy);
      const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * src.width + xx) * 4;
          r += src.data[i];
          g += src.data[i + 1];
          b += src.data[i + 2];
          a += src.data[i + 3];
          n++;
        }
      }
      const o = (y * size + x) * 4;
      data[o] = Math.round(r / n);
      data[o + 1] = Math.round(g / n);
      data[o + 2] = Math.round(b / n);
      data[o + 3] = Math.round(a / n);
    }
  }
  return {
    width: size,
    height: size,
    bitDepth: 8,
    colorType: 6,
    hasAlphaChannel: true,
    data,
  };
}

function meanAbsError(a: DecodedPng, b: DecodedPng): number {
  assert.equal(a.data.length, b.data.length);
  let sum = 0;
  for (let i = 0; i < a.data.length; i++) sum += Math.abs(a.data[i] - b.data[i]);
  return sum / a.data.length;
}

export function nativeIconSyncErrors(root: string): string[] {
  const errors: string[] = [];
  const lightMaster = loadPng(root, LIGHT_MASTER);
  const darkMaster = loadPng(root, DARK_MASTER);
  const tintedMaster = loadPng(root, TINTED_MASTER);
  const notifMaster = loadPng(root, NOTIF_MASTER);
  const iosLight = loadPng(root, IOS_LIGHT);
  const iosDark = loadPng(root, IOS_DARK);
  const iosTinted = loadPng(root, IOS_TINTED);

  if (pixelHash(lightMaster) !== pixelHash(iosLight)) {
    errors.push(`${IOS_LIGHT}: pixel hash differs from ${LIGHT_MASTER}`);
  }
  if (pixelHash(darkMaster) !== pixelHash(iosDark)) {
    errors.push(`${IOS_DARK}: pixel hash differs from ${DARK_MASTER}`);
  }
  if (pixelHash(tintedMaster) !== pixelHash(iosTinted)) {
    errors.push(`${IOS_TINTED}: pixel hash differs from ${TINTED_MASTER}`);
  }

  const xxx = `android/app/src/main/res/drawable-xxxhdpi/notification_icon.png`;
  const xxxPng = loadPng(root, xxx);
  if (pixelHash(notifMaster) !== pixelHash(xxxPng)) {
    errors.push(`${xxx}: pixel hash differs from ${NOTIF_MASTER}`);
  }

  for (const [density, size] of NOTIF_DENSITIES) {
    const rel = `android/app/src/main/res/drawable-${density}/notification_icon.png`;
    const png = loadPng(root, rel);
    if (png.width !== size || png.height !== size) {
      errors.push(`${rel}: expected ${size}x${size}, got ${png.width}x${png.height}`);
    }
    try {
      assertOpaqueWhiteOrClear(png, rel);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
    if (density !== 'xxxhdpi') {
      const down = boxDownsample(notifMaster, size);
      const mae = meanAbsError(png, down);
      if (mae > 3) {
        errors.push(`${rel}: density copy drifted from ${NOTIF_MASTER} (mae ${mae.toFixed(3)})`);
      }
    }
  }

  for (const [rel, png] of [[IOS_LIGHT, iosLight], [IOS_DARK, iosDark]] as const) {
    if (png.width !== 1024 || png.height !== 1024) {
      errors.push(`${rel}: expected 1024x1024`);
    }
    if (png.hasAlphaChannel) {
      errors.push(`${rel}: iOS light/dark icon has an alpha channel`);
    }
    for (let i = 3; i < png.data.length; i += 4) {
      if (png.data[i] !== 255) {
        errors.push(`${rel}: iOS light/dark icon is not fully opaque`);
        break;
      }
    }
  }

  try {
    assertOpaqueWhiteOrClear(notifMaster, NOTIF_MASTER);
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }

  if (colorCount(lightMaster, SUN_V2) === 0) {
    errors.push(`${LIGHT_MASTER}: missing Smiling Sun v2 #F59E0B`);
  }
  const ink = colorCount(lightMaster, INK);
  const sun = colorCount(lightMaster, SUN_V2);
  if (ink > 0 && sun === 0) {
    errors.push(`${LIGHT_MASTER}: looks like a single #0F1419 symbol, not Smiling Sun v2`);
  }

  return errors;
}

export function assertNativeIconSync(root: string) {
  const errors = nativeIconSyncErrors(root);
  assert.equal(errors.length, 0, errors.join('\n'));
}

function copyRel(root: string, destRoot: string, rel: string) {
  const dest = join(destRoot, rel);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(join(root, rel), dest);
}

test('C1 assets/icon.png pixels match the iOS light 1024 icon', () => {
  const master = loadPng(ROOT, LIGHT_MASTER);
  const ios = loadPng(ROOT, IOS_LIGHT);
  assert.equal(master.width, 1024);
  assert.equal(pixelHash(master), pixelHash(ios));
});

test('C2 assets/icon-dark.png pixels match the iOS dark 1024 icon', () => {
  const master = loadPng(ROOT, DARK_MASTER);
  const ios = loadPng(ROOT, IOS_DARK);
  assert.equal(pixelHash(master), pixelHash(ios));
});

test('C3 assets/icon-tinted.png pixels match the iOS tinted icon', () => {
  const master = loadPng(ROOT, TINTED_MASTER);
  const ios = loadPng(ROOT, IOS_TINTED);
  assert.equal(pixelHash(master), pixelHash(ios));
});

test('C9 light icon smile is the B-plan wider HaruSun curve', () => {
  const icon = loadPng(ROOT, LIGHT_MASTER);
  const geometry = readFileSync(join(ROOT, 'src/components/icons/haruSunGeometry.ts'), 'utf8');
  assert.ok(geometry.includes("d: 'M56.5 68Q64 75.125 71.375 68'"));
  assert.ok(geometry.includes('strokeWidth: 2.3'));
  let minX = icon.width;
  let maxX = -1;
  let ink = 0;
  for (let y = 530; y <= 585; y++) {
    for (let x = 430; x <= 595; x++) {
      const i = (y * icon.width + x) * 4;
      if (icon.data[i] < 40 && icon.data[i + 1] < 40 && icon.data[i + 2] < 50) {
        ink++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
  }
  assert.ok(ink > 2000, 'smile ink missing');
  assert.ok(maxX - minX + 1 >= 130, `B-plan smile should be wider than the old U-smile, got ${maxX - minX + 1}`);
});

test('C4 notification master matches Android copies', () => {
  const master = loadPng(ROOT, NOTIF_MASTER);
  const xxx = loadPng(ROOT, 'android/app/src/main/res/drawable-xxxhdpi/notification_icon.png');
  assert.equal(pixelHash(master), pixelHash(xxx));
  for (const [density, size] of NOTIF_DENSITIES) {
    const rel = `android/app/src/main/res/drawable-${density}/notification_icon.png`;
    const png = loadPng(ROOT, rel);
    assert.equal(png.width, size, rel);
    assert.equal(png.height, size, rel);
    if (density !== 'xxxhdpi') {
      assert.ok(meanAbsError(png, boxDownsample(master, size)) <= 3, rel);
    }
  }
});

test('C5 iOS light/dark 1024 icons have no alpha channel', () => {
  for (const rel of [IOS_LIGHT, IOS_DARK]) {
    const png = loadPng(ROOT, rel);
    assert.equal(png.width, 1024, rel);
    assert.equal(png.height, 1024, rel);
    assert.equal(png.hasAlphaChannel, false, `${rel} has an alpha channel`);
    for (let i = 3; i < png.data.length; i += 4) {
      assert.equal(png.data[i], 255, rel);
    }
  }
});

test('C6 notification icons contain only white and transparent pixels', () => {
  assertOpaqueWhiteOrClear(loadPng(ROOT, NOTIF_MASTER), NOTIF_MASTER);
  for (const [density] of NOTIF_DENSITIES) {
    const rel = `android/app/src/main/res/drawable-${density}/notification_icon.png`;
    assertOpaqueWhiteOrClear(loadPng(ROOT, rel), rel);
  }
});

test('C7 fixture: replacing only the iOS light copy fails and names the file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'iharu-icon-sync-'));
  for (const rel of [
    LIGHT_MASTER,
    DARK_MASTER,
    TINTED_MASTER,
    NOTIF_MASTER,
    IOS_LIGHT,
    IOS_DARK,
    IOS_TINTED,
    ...NOTIF_DENSITIES.map(([density]) => `android/app/src/main/res/drawable-${density}/notification_icon.png`),
  ]) {
    copyRel(ROOT, dir, rel);
  }
  copyFileSync(join(ROOT, DARK_MASTER), join(dir, IOS_LIGHT));
  const errors = nativeIconSyncErrors(dir);
  assert.ok(errors.length > 0);
  assert.ok(errors.some(line => line.includes('App-Icon-1024x1024@1x.png')), errors.join('\n'));
});

test('C8 Smiling Sun v2 #F59E0B is present and the mark is not a single #0F1419 symbol', () => {
  const icon = loadPng(ROOT, LIGHT_MASTER);
  assert.ok(colorCount(icon, SUN_V2) > 0, `${LIGHT_MASTER} is missing #F59E0B`);
  assert.ok(colorCount(icon, SUN_V2) > colorCount(icon, INK), `${LIGHT_MASTER} is not the smiling sun mark`);
});

test('live native icon copies stay in sync', () => {
  assertNativeIconSync(ROOT);
});
