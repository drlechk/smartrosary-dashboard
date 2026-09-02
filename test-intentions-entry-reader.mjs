import assert from 'node:assert/strict';

import { readFullIntentionEntry } from './js/intentions-entry-reader.js';

const encoder = new TextEncoder();

function encodedJson(value) {
  return encoder.encode(JSON.stringify(value));
}

const writes = [];
let currentOffset = 0;
let staleReadPending = false;
const pages = new Map([
  [0, {
    present: true,
    index: 3,
    title: 'Prayer for peace',
    desc: 'Peace ',
    desc_offset: 0,
    desc_total: 18,
    start: 123,
    set: 2,
    part: 4,
  }],
  [6, {
    present: true,
    index: 3,
    title: 'Prayer for peace',
    desc: 'pokój ',
    desc_offset: 6,
    desc_total: 18,
    start: 123,
    set: 2,
    part: 4,
  }],
  [13, {
    present: true,
    index: 3,
    title: 'Prayer for peace',
    desc: 'Amen.',
    desc_offset: 13,
    desc_total: 18,
    start: 123,
    set: 2,
    part: 4,
  }],
]);

const full = await readFullIntentionEntry({
  index: 3,
  writeRequest: async (packet) => {
    writes.push([...packet]);
    currentOffset = packet[2] | (packet[3] << 8);
    staleReadPending = currentOffset > 0;
  },
  waitReady: async () => {},
  readValue: async () => {
    if (staleReadPending) {
      staleReadPending = false;
      return encodedJson(pages.get(0));
    }
    return encodedJson(pages.get(currentOffset));
  },
  pause: async () => {},
});

assert.equal(full.title, 'Prayer for peace');
assert.equal(full.desc, 'Peace pokój Amen.');
assert.equal(full.start, 123);
assert.equal(full.set, 2);
assert.equal(full.part, 4);
assert.deepEqual(writes, [
  [3, 0, 0, 0],
  [3, 0, 6, 0],
  [3, 0, 13, 0],
]);

const legacy = await readFullIntentionEntry({
  index: 0,
  writeRequest: async () => {},
  waitReady: async () => {},
  readValue: async () => encodedJson({
    present: true,
    index: 0,
    title: 'Legacy',
    desc: 'Complete legacy description',
  }),
});

assert.equal(legacy.desc, 'Complete legacy description');

await assert.rejects(
  readFullIntentionEntry({
    index: 1,
    writeRequest: async () => {},
    waitReady: async () => {},
    readValue: async () => encodedJson({
      present: true,
      index: 1,
      title: 'Broken',
      desc: '',
      desc_offset: 0,
      desc_total: 20,
    }),
  }),
  /Incomplete intention 2 description/,
);

console.log('dashboard paginated intention entry tests passed');
