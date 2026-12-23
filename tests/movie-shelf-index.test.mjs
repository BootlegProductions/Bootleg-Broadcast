import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const context = vm.createContext({});
vm.runInContext(readFileSync(new URL('../movie-shelf-index.js', import.meta.url), 'utf8'), context);
const rows = context.BOOTLEG_SHELF_INDEX;
assert.ok(rows.length >= 300);
assert.equal(rows.length, new Set(rows.map(movie => movie.id)).size);
assert.equal(rows.length, new Set(rows.map(movie => movie.title)).size);
for (const movie of rows) {
  assert.equal(movie.type, 'Movie');
  assert.ok(movie.title);
  assert.ok(movie.source_count >= 1);
  assert.equal(movie.url, undefined);
  assert.equal(movie.cover, undefined);
}
const byTitle = title => rows.find(movie => movie.title === title);
assert.ok(byTitle('Jingle All the Way (1996)').origins.includes('december'));
assert.ok(byTitle('The Hateful Eight (2015) — extended cut').duration_seconds > 12000);
assert.ok(byTitle('The Muppet Christmas Carol (1992) — extended cut'));
assert.ok(byTitle('The Muppet Christmas Carol (1992)'));
assert.ok(byTitle('Dumbo (1941)'));
assert.ok(byTitle('Dumbo (2019)'));
assert.ok(byTitle('Toy Story (1995)').source_count > 1);
assert.ok(byTitle('Gremlins (1984)').durations_seconds.length > 1);
assert.equal(byTitle('Fight Club (1999)').duration_seconds, null);
for (const title of ['Pikachu Christmas', 'Robotboy - Halloween', 'Doctor Who — The Christmas Invasion']) {
  assert.equal(byTitle(title), undefined);
}
console.log('PASS: ' + rows.length + ' film titles and editions; distinct versions and metadata-only index.');
