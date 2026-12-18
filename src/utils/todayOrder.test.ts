import { test } from 'node:test';
import assert from 'node:assert/strict';
import { remainingFirst } from './todayOrder';

test('remaining items lead, completed follow, each group keeps its order', () => {
  const items = [
    { id: 'a', status: 'completed' },
    { id: 'b', status: 'planned' },
    { id: 'c', status: 'completed' },
    { id: 'd', status: 'in_progress' },
    { id: 'e', status: 'skipped' },
  ];
  assert.deepEqual(remainingFirst(items).map(i => i.id), ['b', 'd', 'e', 'a', 'c']);
  assert.deepEqual(items.map(i => i.id), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(remainingFirst([]), []);
});
