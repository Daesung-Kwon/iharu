import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');

type XmlNode = {
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
};

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([A-Za-z0-9_.:-]+)\s*=\s*"([^"]*)"/g;
  for (const match of raw.matchAll(re)) attrs[match[1]] = match[2];
  return attrs;
}

/** Small manifest parser. No XML dependency; enough for the committed AndroidManifest. */
function parseXml(source: string): XmlNode {
  const xml = source.replace(/<\?xml[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const top: XmlNode = { name: '#root', attrs: {}, children: [] };
  const stack: XmlNode[] = [top];
  const tag = /<(\/?)([A-Za-z0-9_.:-]+)([^>]*?)(\/?)>/g;
  for (const match of xml.matchAll(tag)) {
    const closing = match[1] === '/';
    const name = match[2];
    if (closing) {
      const open = stack.pop();
      assert.equal(open?.name, name, `mismatched close tag ${name}`);
      continue;
    }
    const node: XmlNode = { name, attrs: parseAttrs(match[3]), children: [] };
    stack[stack.length - 1].children.push(node);
    if (match[4] !== '/') stack.push(node);
  }
  assert.equal(stack.length, 1, 'unclosed XML tags');
  assert.equal(top.children.length, 1);
  return top.children[0];
}

function child(node: XmlNode, name: string): XmlNode {
  const found = node.children.find(item => item.name === name);
  assert.ok(found, `missing <${name}>`);
  return found!;
}

describe('android app scheme intent filter', () => {
  it('MainActivity has a VIEW/BROWSABLE filter for app.json expo.scheme', () => {
    const scheme = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo.scheme;
    assert.equal(typeof scheme, 'string');
    assert.ok(scheme.length > 0);

    const manifest = parseXml(readFileSync(join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8'));
    const application = child(manifest, 'application');
    const activity = application.children.find(
      item => item.name === 'activity' && item.attrs['android:name'] === '.MainActivity',
    );
    assert.ok(activity, 'MainActivity');

    const matches = activity!.children.filter(filter => {
      if (filter.name !== 'intent-filter') return false;
      const actions = filter.children
        .filter(item => item.name === 'action')
        .map(item => item.attrs['android:name']);
      const categories = filter.children
        .filter(item => item.name === 'category')
        .map(item => item.attrs['android:name']);
      const schemes = filter.children
        .filter(item => item.name === 'data')
        .map(item => item.attrs['android:scheme']);
      return actions.includes('android.intent.action.VIEW')
        && categories.includes('android.intent.category.BROWSABLE')
        && schemes.includes(scheme);
    });

    assert.equal(
      matches.length,
      1,
      `MainActivity is missing a VIEW/BROWSABLE intent-filter for scheme ${scheme}`,
    );
  });
});
