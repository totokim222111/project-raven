import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readRadioClip} from '../dist/src/engine/radio-playback.mjs';
import {checks} from '../tools/standard_checks.mjs';

for (const [id, check] of Object.entries(checks)) test(`production standard ${id}`, check);

test('repacked radio clips work with Range, full responses and the in-memory bank cache', async () => {
  const directory = new URL('../dist/assets/audio/radio/', import.meta.url);
  const index = JSON.parse(await readFile(new URL('index.json', directory), 'utf8'));
  const [first, second] = Object.entries(index.takes).filter(([, row]) => row[0] === 0).slice(-2);
  const bank = index.banks[0];
  const bytes = await readFile(new URL(bank.file, directory));
  const cache = new Map();
  const [id, [, offset, length]] = first;
  const ranged = await readRadioClip(index, id, async (url, options) => {
    const end = offset + length - 1;
    assert.ok(url.endsWith('/' + bank.file));
    assert.equal(options.headers.Range, `bytes=${offset}-${end}`);
    return new Response(bytes.subarray(offset, end + 1), {status: 206,
      headers: {'Content-Range': `bytes ${offset}-${end}/${bank.bytes}`}});
  });
  const full = await readRadioClip(index, id, async () => new Response(bytes), cache);
  assert.deepEqual(Buffer.from(ranged), Buffer.from(full));
  const [cachedId, [, start, size]] = second;
  const cached = await readRadioClip(index, cachedId, async () => assert.fail('cache must avoid a request'), cache);
  assert.deepEqual(Buffer.from(cached), bytes.subarray(start, start + size));
  assert.equal(Buffer.from(cached).subarray(0, 4).toString(), 'OggS');
});
