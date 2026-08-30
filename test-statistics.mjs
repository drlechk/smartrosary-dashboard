import assert from 'node:assert/strict';

import { mysterySetBreakdown } from './js/charts.js';
import { safeNum, supportsAudioSettings } from './js/utils.js';

const fromParts = mysterySetBreakdown({
  totals: { decades: 25, chaplets: 2, peaceRosaries: 1 },
  sets: {},
  setsParts: {
    joyful: [1, 2, 3, 4, 5],
    luminous: [5, 0, 0, 0, 0],
    sorrowful: [0, 1, 0, 0, 0],
    glorious: [0, 0, 2, 0, 0],
  },
});

assert.deepEqual(fromParts, {
  none: 0.4,
  joyful: 3,
  sorrowful: 0.2,
  glorious: 0.4,
  luminous: 1,
  chaplet: 2,
  peace: 1,
});

const fromAggregates = mysterySetBreakdown({
  totals: { decades: 8, chaplets: '3', peaceRosaries: '2' },
  sets: { joyful: 5, luminous: 1, sorrowful: 1, glorious: 1, none: 0 },
  setsParts: { joyful: [1, 0, 0, 0, 0] },
});

assert.deepEqual(fromAggregates, {
  none: 0,
  joyful: 1,
  sorrowful: 0.2,
  glorious: 0.2,
  luminous: 0.2,
  chaplet: 3,
  peace: 2,
});

const compactDurations = {
  avgBeadMs: 1250,
  avgPeaceRosaryMs: 420000,
  totalRosaryMs: '3600000',
  totalPeaceRosaryMs: '840000',
};

assert.equal(safeNum(compactDurations.avgBeadMs, 0), 1250);
assert.equal(safeNum(compactDurations.avgPeaceRosaryMs, 0), 420000);
assert.equal(safeNum(compactDurations.totalRosaryMs, 0), 3600000);
assert.equal(safeNum(compactDurations.totalPeaceRosaryMs, 0), 840000);

const staleAudioSettings = {
  audio: { enabled: true, voice: 'pl', v: '1.0.0' },
  feedbackMode: 'audio',
};

assert.equal(supportsAudioSettings({
  ...staleAudioSettings,
  hardwareId: 'esp32-c3-01',
}), false);
assert.equal(supportsAudioSettings({
  ...staleAudioSettings,
  hardwareId: 'esp32-01',
}), false);
assert.equal(supportsAudioSettings({
  hardwareId: 'esp32-s3-touch-amoled-1-75',
}), true);
assert.equal(supportsAudioSettings({
  hardwareId: 'esp32-s3-touch-amoled-1-8-landscape',
}), true);
assert.equal(supportsAudioSettings(staleAudioSettings), true);

console.log('dashboard statistics and hardware capability tests passed');
