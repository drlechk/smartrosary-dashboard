import { validFormat } from './display-format.js';
import { isPercent } from './brightness.js';
import { enc, le16, le32, le64Big, packKV, encSize } from './utils.js';

const OP_SET_PREF = 0x50;
const OP_SET_STAT = 0x53;
const OP_REST_DONE = 0x55;
const OP_REST_BEGIN = 0x54;

export async function restoreFromJson(js, { chCtrl, waitReady, writePrefKey, writeStatKey, onProgress, supportsFormat = false, supportsPeace = false }) {
  const prefs = js.settings || js.prefs || {};
  const stAll = js.stats || {};

  const totalsObj = stAll.totals || {};
  const lastObj   = stAll.lastMystery || {};
  const setsObj   = stAll.sets || {};
  const ringArr   = stAll.ring || [];
  const partsObj  = js.setsParts || stAll.setsParts || {};
  const durObj    = stAll.durations || {};

  const setMap = { None:0, Joyful:1, Luminous:2, Sorrowful:3, Glorious:4, Chaplet:5 };
  const order = ['none','joyful','luminous','sorrowful','glorious'];

  const restoreFormat = supportsFormat && validFormat(prefs.fmt);
  const totalSteps = Number(restoreFormat) + 16 + Number(isPercent(prefs.display?.brightness)) + Number(isPercent(prefs.wallpaper?.brightness)) + 5 + 3 + 2 + 30 + 5 + (5*5) + 8 + (supportsPeace ? 3 : 0);
  let step=0; const tick = ()=>onProgress?.(++step, totalSteps);

  // PREPASS: compute totalBytes for RESTORE_BEGIN
  let totalBytes = 0;
  const sumKV = (key, type, value) => { totalBytes += key.length + encSize(type, value); };

  if (restoreFormat) sumKV('fmt', 0x11, prefs.fmt);
  // prefs booleans
  sumKV("haptic-en",     0x01, !!prefs.haptic);
  sumKV("afeed-vol",     0x21, prefs.feedbackVolume ?? 25);
  sumKV("audio-en",      0x01, !!prefs.audio?.enabled);
  sumKV("audio-vol",     0x21, prefs.audio?.volume ?? 90);
  sumKV("m-preset-en",   0x01, !!(prefs.mystery?.preset));
  sumKV("m-autosave-en", 0x01, !!(prefs.mystery?.autosave));
  sumKV("m-intro-en",    0x01, !!(prefs.mystery?.intro));
  const mysteryIntentSel = prefs.mystery?.intentionSelected ?? prefs.mystery?.iSel;
  sumKV("m-intention",   0x01, !!mysteryIntentSel);
  if (supportsPeace) sumKV("peace-type", 0x01, prefs.mystery?.type === 'peace');
  sumKV("i-en",          0x01, !!(prefs.intentions?.enabled));

  // prefs ints
  if (isPercent(prefs.display?.brightness)) { sumKV("disp-bright",   0x21, prefs.display.brightness); }
  sumKV("disp-rot",      0x21, prefs.display?.rotation ?? 0);
  if (isPercent(prefs.wallpaper?.brightness)) { sumKV("wall-bright",   0x21, prefs.wallpaper.brightness); }
  sumKV("ImageIndex",    0x14, prefs.wallpaper?.imageIndex ?? 0);
  sumKV("beadIndex",     0x21, prefs.mystery?.beadIndex ?? -1);
  sumKV("m-pos",         0x21, prefs.mystery?.pos ?? 0);
  sumKV("m-part",        0x21, prefs.mystery?.part ?? 0);
  const mysterySelection = prefs.mystery?.selection ?? prefs.mystery?.sel ?? 0;
  sumKV("m-select",      0x21, mysterySelection);
  sumKV("i-pos",         0x21, prefs.intentions?.pos ?? 0);
  if (prefs.shutdownTimer !== undefined) {
    sumKV("a-shut",      0x21, prefs.shutdownTimer);
  }

  // stats scalars
  sumKV("beads",    0x14, totalsObj.beads    ?? 0);
  sumKV("paters",   0x14, totalsObj.paters   ?? 0);
  sumKV("glorias",  0x14, totalsObj.glorias  ?? 0);
  sumKV("decades",  0x14, totalsObj.decades  ?? 0);
  sumKV("rosaries", 0x14, totalsObj.rosaries ?? 0);

  // last mystery + ts
  sumKV("lastSet", 0x11, setMap[lastObj.set] ?? 0);
  sumKV("lastIdx", 0x11, lastObj.index ?? 0);
  sumKV("lastTs",  0x14, stAll.lastPrayer ?? 0);

  // streak + baseDay
  sumKV("streak",  0x12, stAll.streakDays ?? 0);
  sumKV("baseDay", 0x14, 0);

  // ring[30]
  for (let i=0;i<30;i++) sumKV(`r${String(i).padStart(2,'0')}`, 0x12, ringArr[i] ?? 0);

  // sets totals set0..set4
  for (let si=0; si<5; si++) sumKV(`set${si}`, 0x14, setsObj[order[si]] ?? 0);

  // parts pXY
  for (let si=0; si<5; si++) {
    const arr = partsObj[order[si]] || [0,0,0,0,0];
    for (let pi=0; pi<5; pi++) sumKV(`p${si}${pi}`, 0x14, arr[pi] ?? 0);
  }

  // durations
  sumKV("bSum", 0x18, BigInt(durObj.totalBeadMs   ?? 0));
  sumKV("bInt", 0x14, (durObj.beadIntervals ?? 0));
  sumKV("dSum", 0x18, BigInt(durObj.totalDecadeMs ?? 0));
  sumKV("dCnt", 0x14, (durObj.decadeCount  ?? 0));
  sumKV("rSum", 0x18, BigInt(durObj.totalRosaryMs ?? 0));
  sumKV("rCnt", 0x14, (durObj.rosaryCount  ?? 0));
  sumKV("cSum", 0x18, BigInt(durObj.totalChapletMs ?? 0));
  sumKV("cCnt", 0x14, (stAll.totals?.chaplets ?? durObj.chapletCount ?? 0));
  if (supportsPeace) {
    sumKV("pSum", 0x18, BigInt(durObj.totalPeaceRosaryMs ?? 0));
    sumKV("pCnt", 0x14, (stAll.totals?.peaceRosaries ?? durObj.peaceRosaryCount ?? 0));
  }

  // RESTORE_BEGIN
  const begin = new Uint8Array(1+2+4);
  begin[0] = OP_REST_BEGIN;
  begin.set(le16(totalSteps), 1);
  begin.set(le32(totalBytes), 3);
  await chCtrl.writeValue(begin);
  try { await waitReady(); } catch { /* if pacing not started yet, continue */ }

  // PREFS
  await writePrefKey("haptic-en",     0x01, !!prefs.haptic);                     tick();
  await writePrefKey("afeed-vol",     0x21, prefs.feedbackVolume ?? 25);        tick();
  await writePrefKey("audio-en",      0x01, !!prefs.audio?.enabled);             tick();
  await writePrefKey("audio-vol",     0x21, prefs.audio?.volume ?? 90);          tick();
  await writePrefKey("m-preset-en",   0x01, !!(prefs.mystery?.preset));          tick();
  await writePrefKey("m-autosave-en", 0x01, !!(prefs.mystery?.autosave));        tick();
  await writePrefKey("m-intro-en",    0x01, !!(prefs.mystery?.intro));           tick();
  await writePrefKey("m-intention",   0x01, !!mysteryIntentSel);                   tick();
  await writePrefKey("i-en",          0x01, !!(prefs.intentions?.enabled));      tick();

  if (restoreFormat) { await writePrefKey('fmt', 0x11, prefs.fmt); tick(); }
  if (isPercent(prefs.display?.brightness)) { await writePrefKey("disp-bright",   0x21, prefs.display.brightness);     tick(); }
  await writePrefKey("disp-rot",      0x21, prefs.display?.rotation ?? 0);       tick();
  if (isPercent(prefs.wallpaper?.brightness)) { await writePrefKey("wall-bright",   0x21, prefs.wallpaper.brightness);   tick(); }
  await writePrefKey("ImageIndex",    0x14, prefs.wallpaper?.imageIndex ?? 0);   tick();
  await writePrefKey("beadIndex",     0x21, prefs.mystery?.beadIndex ?? -1);     tick();
  await writePrefKey("m-pos",         0x21, prefs.mystery?.pos ?? 0);            tick();
  await writePrefKey("m-part",        0x21, prefs.mystery?.part ?? 0);           tick();
  await writePrefKey("m-select",      0x21, mysterySelection);                   tick();
  if (supportsPeace) { await writePrefKey("peace-type", 0x01, prefs.mystery?.type === 'peace'); tick(); }
  await writePrefKey("i-pos",         0x21, prefs.intentions?.pos ?? 0);         tick();
  if (prefs.shutdownTimer !== undefined) {
    await writePrefKey("a-shut",      0x21, prefs.shutdownTimer);                tick();
  }

  // STATS
  await writeStatKey("beads",    0x14, totalsObj.beads    ?? 0); tick();
  await writeStatKey("paters",   0x14, totalsObj.paters   ?? 0); tick();
  await writeStatKey("glorias",  0x14, totalsObj.glorias  ?? 0); tick();
  await writeStatKey("decades",  0x14, totalsObj.decades  ?? 0); tick();
  await writeStatKey("rosaries", 0x14, totalsObj.rosaries ?? 0); tick();

  await writeStatKey("lastSet",  0x11, setMap[lastObj.set] ?? 0); tick();
  await writeStatKey("lastIdx",  0x11, lastObj.index ?? 0);       tick();
  await writeStatKey("lastTs",   0x14, stAll.lastPrayer ?? 0);    tick();

  await writeStatKey("streak",   0x12, stAll.streakDays ?? 0);    tick();
  await writeStatKey("baseDay",  0x14, 0);                        tick();

  for (let i=0;i<30;i++){
    await writeStatKey(`r${String(i).padStart(2,'0')}`, 0x12, ringArr[i] ?? 0); tick();
  }

  for (let si=0; si<5; si++) {
    await writeStatKey(`set${si}`, 0x14, setsObj[order[si]] ?? 0); tick();
  }

  for (let si=0; si<5; si++){
    const arr = partsObj[order[si]] || [0,0,0,0,0];
    for (let pi=0; pi<5; pi++){
      await writeStatKey(`p${si}${pi}`, 0x14, arr[pi] ?? 0); tick();
    }
  }

  await writeStatKey("bSum", 0x18, BigInt(durObj.totalBeadMs   ?? 0)); tick();
  await writeStatKey("bInt", 0x14, (durObj.beadIntervals ?? 0));       tick();
  await writeStatKey("dSum", 0x18, BigInt(durObj.totalDecadeMs ?? 0)); tick();
  await writeStatKey("dCnt", 0x14, (durObj.decadeCount  ?? 0));        tick();
  await writeStatKey("rSum", 0x18, BigInt(durObj.totalRosaryMs ?? 0)); tick();
  await writeStatKey("rCnt", 0x14, (durObj.rosaryCount  ?? 0));        tick();
  await writeStatKey("cSum", 0x18, BigInt(durObj.totalChapletMs ?? 0));                    tick();
  await writeStatKey("cCnt", 0x14, (stAll.totals?.chaplets ?? durObj.chapletCount ?? 0));  tick();
  if (supportsPeace) {
    await writeStatKey("pSum", 0x18, BigInt(durObj.totalPeaceRosaryMs ?? 0)); tick();
    await writeStatKey("pCnt", 0x14, (stAll.totals?.peaceRosaries ?? durObj.peaceRosaryCount ?? 0)); tick();
  }

  await chCtrl.writeValue(new Uint8Array([OP_REST_DONE]));
  await waitReady();
}
