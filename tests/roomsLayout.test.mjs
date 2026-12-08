import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gridGap, pageMaxWidth, pagePadding, roomColumns, roomRows } from '../src/services/responsiveLayout.ts';

const rooms = Array.from({ length: 13 }, (_, index) => ({ id: `raum-${index}`, name: `Raum ${index}` }));

test('iPhone und schmales Split View bleiben einspaltig mit 13 kompakten Raumzeilen', () => {
  for (const width of [320, 375, 390, 430, 600, 690]) {
    const columns = roomColumns(width);
    assert.equal(columns, 1, `Fensterbreite ${width}`);
    const rows = roomRows(rooms, columns);
    assert.equal(rows.length, 13);
    assert.ok(rows.every((row) => row.length === 1));
    assert.deepEqual(rows.flat(), rooms);
  }
});

test('iPad Hochformat/Querformat und breites Split View haben exakt zwei gleich breite Spalten', () => {
  for (const width of [744, 768, 820, 1024, 1194, 1366, 1800]) {
    const columns = roomColumns(width);
    assert.equal(columns, 2, `Fensterbreite ${width}`);
    const available = Math.min(width, pageMaxWidth(width)) - 2 * pagePadding;
    const cardWidth = (available - gridGap) / columns;
    assert.ok(cardWidth >= 330);
    const rows = roomRows(rooms, columns);
    assert.equal(rows.length, 7);
    assert.deepEqual(rows.map((row) => row.length), [2, 2, 2, 2, 2, 2, 1]);
    assert.deepEqual(rows.flat(), rooms);
  }
});

test('lange Raumnamen bleiben vollständig und werden in horizontalen Karten nicht auf eine Zeile begrenzt', () => {
  const longName = 'Wohnzimmer mit sehr langem Namen und mehreren Bereichen im Obergeschoss';
  const arranged = roomRows([{ id: 'long', name: longName }, ...rooms], 2);
  assert.equal(arranged[0][0].name, longName);
  const screen = readFileSync(new URL('../src/screens/RoomsScreen.tsx', import.meta.url), 'utf8');
  assert.match(screen, /<Text style=\{\[styles\.roomName[^\n]*\}>\{isDemo \? demoLabel\(room\.name, language\) : room\.name\}<\/Text>/);
  assert.match(screen, /roomRow: \{[^\n]*flexDirection: 'row'[^\n]*alignItems: 'center'/);
  assert.match(screen, /roomGridRow: \{[^\n]*flexDirection: 'row'/);
  assert.doesNotMatch(screen, /roomGrid: \{[^\n]*flexWrap:/);
});
