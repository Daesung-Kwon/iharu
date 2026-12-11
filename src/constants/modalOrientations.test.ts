import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (name.endsWith('.tsx')) out.push(path);
  }
  return out;
}

describe('modal orientations', () => {
  it('allows every iPad orientation, including upside down', () => {
    const source = readFileSync(join(__dirname, 'modalStyle.ts'), 'utf8');
    for (const orientation of [
      'portrait',
      'portrait-upside-down',
      'landscape',
      'landscape-left',
      'landscape-right',
    ]) {
      assert.match(source, new RegExp(`'${orientation}'`));
    }
  });

  it('sets supportedOrientations on every React Native Modal', () => {
    const root = join(__dirname, '..');
    const files = walk(root);
    const missing: string[] = [];
    let modals = 0;
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      const opens = source.match(/<Modal[\s>]/g) ?? [];
      if (opens.length === 0) continue;
      modals += opens.length;
      const props = source.match(/supportedOrientations=\{MODAL_SUPPORTED_ORIENTATIONS\}/g) ?? [];
      if (props.length !== opens.length) missing.push(file.replace(root + '/', ''));
    }
    assert.deepEqual(missing, []);
    assert.equal(modals, 15, `found ${modals} modals`);
  });
});
