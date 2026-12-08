import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { gridColumns, gridItemWidth, pageMaxWidth, pagePadding } from '../src/services/responsiveLayout.ts';
import { createSvgVisibility } from '../src/services/svgSlots.ts';

test('iPhone und schmales Split View behalten die 640er Grenze und eine Spalte', () => {
  for (const width of [320, 390, 600]) {
    assert.equal(pageMaxWidth(width), 640);
    const content = Math.min(width, pageMaxWidth(width)) - 2 * pagePadding;
    assert.equal(gridColumns(content, 430), 1);
    assert.equal(gridItemWidth(content, 430), content);
  }
});

test('iPad Hochformat, Querformat und breites Split View nutzen Fensterbreite', () => {
  for (const width of [744, 820, 1024, 1194, 1366]) assert.equal(pageMaxWidth(width), 1440);
  for (const width of [1024, 1194, 1366]) {
    const content = width - 2 * pagePadding;
    assert.equal(gridColumns(content, 430), 2);
    assert.ok(gridItemWidth(content, 430) >= 430);
  }
  assert.equal(gridColumns(744 - 2 * pagePadding, 430), 1);
  assert.equal(gridColumns(820 - 2 * pagePadding, 330), 2);
  for (const width of [320, 600, 744, 820, 1024, 1366]) {
    const available = Math.min(width, pageMaxWidth(width)) - 2 * pagePadding;
    for (const minimum of [330, 430]) {
      const columns = gridColumns(available, minimum);
      assert.ok(columns * gridItemWidth(available, minimum) + (columns - 1) * 16 <= available);
    }
  }
});

test('iPhone bleibt nativ im Hochformat; iPad-Multitasking bleibt erlaubt', () => {
  const config = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo;
  assert.equal(config.orientation, 'portrait');
  assert.equal(config.ios.supportsTablet, true);
  assert.notEqual(config.ios.requireFullScreen, true);
});

test('sichtbare SVG-WebViews folgen der Fensterbreite statt eines Zwei-Slot-Limits', () => {
  const slots = createSvgVisibility();
  const ids = [Symbol(), Symbol(), Symbol()];
  let changes = 0;
  const unsubscribe = slots.subscribe(() => changes++);
  ids.forEach((id) => slots.set(id, 100));
  assert.deepEqual(ids.map(slots.has), [true, true, true]);
  slots.remove(ids[0]);
  assert.deepEqual(ids.map(slots.has), [false, true, true]);
  slots.remove(ids[1]);
  assert.equal(slots.has(ids[2]), true);
  assert.ok(changes >= 5);
  unsubscribe();
});
