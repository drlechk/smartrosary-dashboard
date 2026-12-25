import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { decodeHistory, encodeHistory, localTime, withTime, deviceWall, sortedIndices, filteredIndices, allHistory,
  HistoryTransport, initHistoryConfirmation } from '../dist/design/history-editor.js';

test('round trip all 256 flag combinations, unsigned timestamps and view offsets', () => {
  const bytes = new Uint8Array(1282).subarray(1,1281);
  for (let i=0; i<256; i++) bytes.set([i,0,0,255,i], i*5);
  const records = decodeHistory(bytes);
  assert.deepEqual(encodeHistory(records), bytes);
  assert.equal(records[255].ts, 0xff0000ff);
  assert.equal(records[255].noDate, true);
  assert.throws(() => decodeHistory(bytes.slice(1)), /five-byte/);
});

test('sorting leaves physical order intact, preserves undated timestamps and edits local seconds', () => {
  const rows = decodeHistory(Uint8Array.of(1,0,0,0,39, 0,0,0,100,64));
  assert.deepEqual(sortedIndices(rows,'ts',true), [1,0]);
  assert.equal(localTime(rows[0]), '');
  assert.equal(withTime(rows[0],''),rows[0]);
  const input='2026-03-24T11:24:37';
  const changed=withTime(rows[0],input);
  assert.equal(localTime(changed),input);
  assert.equal(encodeHistory([changed])[4],37);
  assert.equal(encodeHistory(rows)[4],39);
  assert.throws(()=>withTime(rows[1],'2025-02-29T00:00:00'),/valid date/);
  assert.throws(()=>withTime(rows[1],'2010-03-15T00:00:00'),/valid date/);
});

test('history charts use the device civil day across winter and summer', () => {
  assert.equal(deviceWall(new Date('2026-01-03T23:10:00Z')).toISOString(),'2026-01-04T00:10:00.000Z');
  assert.equal(deviceWall(new Date('2026-07-04T22:10:00Z')).toISOString(),'2026-07-05T00:10:00.000Z');
});

test('history periods include entire local days across a daylight saving transition', () => {
  const now = new Date(2026, 2, 30, 11);
  const ts = (day, h=0, m=0, s=0) => new Date(2026, 2, day, h, m, s).getTime() / 1000;
  const rows = [ts(1), ts(23,23,59,59), ts(24), ts(29,23,59,59), ts(30,23,59,59), ts(31), 0, ts(30)]
    .map((ts,i) => ({ts, noDate:i === 7, pk:1, dec:0, intent:false}));
  const matching = (period, from='', to='') => filteredIndices(rows, {...allHistory(), period, from, to}, now);
  assert.deepEqual(matching('today'), [4]);
  assert.deepEqual(matching('last7'), [2,3,4]);
  assert.deepEqual(matching('last30'), [0,1,2,3,4]);
  assert.deepEqual(matching('dated'), [0,1,2,3,4,5]);
  assert.deepEqual(matching('undated'), [6,7]);
  assert.deepEqual(matching('custom','2026-03-29','2026-03-29'), [3]);
  assert.deepEqual(matching('custom','2026-03-30','2026-03-29'), []);
  assert.deepEqual(matching('custom','','2026-03-29'), []);
});

test('combining filters and sorting retains original indexes and hidden bytes', () => {
  const rows = [2,1,1,3,3].map((pk,i) => ({
    pk, ts:1783349900+i, noDate:false, dec:i === 2 ? 1 : 0, intent:i === 3,
  }));
  const original = encodeHistory(rows);
  const filter = {...allHistory(), kinds:[1,3], parts:[0], intents:[false], period:'dated'};
  assert.deepEqual(filteredIndices(rows,{...filter,parts:[0,1]}),[1,2,4]);
  for (const field of ['kinds','parts','intents']) {
    assert.deepEqual(filteredIndices(rows,{...allHistory(),[field]:[]}),[]);
  }
  const visible = filteredIndices(rows,filter);
  const order = sortedIndices(rows,'ts',true,visible);
  assert.deepEqual(order,[4,1]);
  assert.deepEqual(visible,[1,4]);
  assert.deepEqual(encodeHistory(rows),original);
  rows[order[0]].intent = true;
  assert.deepEqual(filteredIndices(rows,filter),[1]);
  original[24] |= 1;
  assert.deepEqual(encodeHistory(rows),original);
  assert.deepEqual(filteredIndices(rows,allHistory()),[0,1,2,3,4]);
});

const noop=()=>{};
function simulated(onWrite) {
  const writes=[];
  const view=payload=>new DataView(Uint8Array.of(9,...payload,9).buffer,1,payload.length);
  const session=new HistoryTransport(async packet=>{
    writes.push(packet[0]);
    onWrite(packet, (code,n=0)=>session.status(view([code,n&255,n>>>8,0,0])),
      data=>session.data(view(data)));
  },100);
  return {session,writes};
}

test('download uses the announced size, not notification boundaries, and closes the file',async()=>{
  for (const size of [0,5]) {
    const chunks=[[1,2],[3,4,5]];
    const {session,writes}=simulated(([op],stat,data)=>{
      if(op===0x71) stat(0xd0,size);
      if(op===0x72) data(chunks.shift());
      if(op===0x73) stat(0xd2);
    });
    const progress = [];
    assert.deepEqual([...await session.read(100,false,(n,total)=>progress.push([n,total]))],[1,2,3,4,5].slice(0,size));
    assert.deepEqual(progress, size ? [[0,5],[2,5],[5,5]] : [[0,0]]);
    assert.equal(writes.at(-1),0x73);
  }
});

test('reject short, overlong and unaligned downloads',async()=>{
  for(const size of [4,5,10]) {
    const {session,writes}=simulated(([op],stat,data)=>{
      if(op===0x71) stat(0xd0,size);
      if(op===0x72) size===5 ? data([1,2,3,4,5,6]) : stat(0xd1,0);
      if(op===0x73) stat(0xd2);
    });
    await assert.rejects(session.read(100,false,noop));
    assert.equal(writes.at(-1),0x73);
  }
});

test('invalid input cannot issue a destructive BEGIN',async()=>{
  const {session,writes}=simulated(noop);
  for(const length of [0,7,15]) await assert.rejects(session.restore(new Uint8Array(length),10,20,noop));
  await assert.rejects(session.restore(new Uint8Array(5),10,5,noop));
  assert.deepEqual(writes,[]);
});

test('upload verifies CRC, early credits, negotiated packet length and final byte count',async()=>{
  for(const final of [35,34]) {
    const bytes=Uint8Array.from({length:35},(_,i)=>i);
    const received=[];
    const {session,writes}=simulated((packet,stat)=>{
      const view=new DataView(packet.buffer);
      if(packet[0]===0x77) assert.equal(view.getUint32(1,true),35);
      if(packet[0]===0x78){
        assert.ok(packet.length<=20);
        const block=packet.slice(1,-4);
        assert.equal(view.getUint32(packet.length-4,true),crc32(block));
        received.push(...block);
      }
      packet[0]===0x79 ? stat(0,final) : stat(1);
    });
    const restore=session.restore(bytes,100,20,noop);
    if(final===35) await restore;
    else await assert.rejects(restore,/incorrect history size/);
    assert.deepEqual(received,[...bytes]);
    assert.deepEqual(writes,[0x77,0x78,0x78,0x78,0x79]);
  }
});

test('never replay appends after CRC errors, failed writes or lost credits',async()=>{
  for(const code of [0xc3,0xf4,0]) {
    const {session,writes}=simulated(([op],stat)=>{
      if(op===0x77) stat(1);
      else if(code) stat(code);
    });
    await assert.rejects(session.restore(new Uint8Array(30),100,20,noop),code ? /failed/ : /timed out/);
    assert.deepEqual(writes,[0x77,0x78]);
  }
});

test('disconnect cancels the waiter and invalidates the old connection',async()=>{
  const {session,writes}=simulated(noop);
  const pending=session.confirm(Uint8Array.of(0x7a));
  session.close();
  await assert.rejects(pending,/disconnected/);
  await assert.rejects(session.confirm(Uint8Array.of(0x75)),/disconnected/);
  assert.deepEqual(writes,[0x7a]);
});

function uploadPrompt(readDevice, download = () => true) {
  const elements = {};
  const dialog = {
    open:false, dataset:{},
    querySelector(selector) { return elements[selector] ??= {}; },
    showModal() { this.open = true; },
    close() { this.open = false; }
  };
  const writes = [];
  const prompt = initHistoryConfirmation(dialog, {readDevice, download, confirm:operation=>writes.push(operation)});
  return {dialog, prompt, writes, save:elements['#heBackup'], confirm:elements['#heConfirmUpload'],
    cancel:elements['#heAbortUpload'], status:elements['#heBackupStatus']};
}

test('saving the latest device history never starts an upload', async()=>{
  const files=[];
  const file=new Blob([Uint8Array.of(9,8,7,6,5)]);
  const {prompt,save,confirm,dialog,writes}=uploadPrompt(async()=>file,
    (blob,name)=>{ files.push({blob,name}); return true; });
  await prompt.open('upload');
  assert.equal(confirm.textContent,'Upload without backup');
  save.onclick();
  assert.equal(files[0].blob,file);
  assert.match(files[0].name,/^history-backup-[\dTZ-]+\.bin$/);
  assert.ok(dialog.open);
  assert.equal(writes.length,0);
  assert.equal(confirm.textContent,'Upload now');
  confirm.onclick();
  confirm.onclick();
  assert.deepEqual(writes,['upload']);
});

test('clearing requires explicit confirmation after a fresh backup offer, even after switching modes',async()=>{
  const files = [];
  let reads = 0;
  const {dialog,prompt,save,confirm,cancel,status,writes} = uploadPrompt(
    async()=>new Blob([String(++reads)]),
    (blob,name)=>{ files.push({blob,name}); return true; });
  await prompt.open('clear');
  assert.equal(dialog.dataset.operation,'clear');
  assert.equal(confirm.textContent,'Delete without backup');
  save.onclick();
  assert.equal(await files[0].blob.text(),'1');
  assert.match(status.textContent,/before deleting/);
  assert.equal(confirm.textContent,'Delete all entries');
  cancel.onclick();
  await prompt.open('upload');
  assert.equal(confirm.textContent,'Upload without backup');
  cancel.onclick();
  await prompt.open('clear');
  assert.equal(confirm.textContent,'Delete without backup');
  assert.deepEqual(writes,[]);
  confirm.onclick();
  confirm.onclick();
  assert.deepEqual(writes,['clear']);
});

test('a failed backup download cannot mark deletion as backed up', async()=>{
  const {prompt,save,confirm,status,writes} = uploadPrompt(async()=>new Blob(['12345']),()=>false);
  await prompt.open('clear');
  save.onclick();
  assert.match(status.textContent,/Could not/);
  assert.equal(confirm.textContent,'Delete without backup');
  assert.deepEqual(writes,[]);
});

test('empty logs, Escape and disconnect cannot trigger deletion',async()=>{
  const empty=uploadPrompt(async()=>new Blob());
  await empty.prompt.open('clear');
  assert.ok(empty.confirm.disabled);
  empty.confirm.onclick();
  assert.deepEqual(empty.writes,[]);
  for (const dismiss of ['escape','disconnect']) {
    let finish;
    const {prompt,dialog,confirm,writes}=uploadPrompt(()=>new Promise(resolve=>finish=resolve));
    const request=prompt.open('clear');
    assert.ok(confirm.disabled);
    confirm.onclick();
    if (dismiss==='escape') dialog.oncancel();
    else prompt.close();
    finish(new Blob(['12345']));
    await request;
    confirm.onclick();
    assert.deepEqual(writes,[]);
  }
});

test('cancel, escape and connection loss invalidate a pending backup',async()=>{
  for (const dismiss of ['cancel','escape','disconnect']) {
    let finish;
    const {prompt,dialog,save,confirm,cancel,writes}=uploadPrompt(()=>new Promise(resolve=>finish=resolve));
    const request=prompt.open('upload');
    assert.ok(save.disabled && confirm.disabled);
    confirm.onclick();
    if(dismiss==='cancel') cancel.onclick();
    else if(dismiss==='escape') dialog.oncancel();
    else prompt.close();
    finish(new Blob(['12345']));
    await request;
    confirm.onclick();
    assert.equal(dialog.open,false);
    assert.equal(writes.length,0);
  }
});

test('a failed read cannot offer a stale file, and skipping the backup is explicit',async()=>{
  let reads=0;
  const {prompt,save,confirm,cancel,status,writes}=uploadPrompt(async()=>{
    if(reads++) throw Error('read failed');
    return new Blob(['12345']);
  });
  await prompt.open('upload');
  save.onclick();
  cancel.onclick();
  await prompt.open('upload');
  assert.ok(save.disabled);
  assert.match(status.textContent,/Cannot read/);
  assert.equal(confirm.textContent,'Upload without backup');
  assert.equal(writes.length,0);
  confirm.onclick();
  assert.equal(writes.length,1);
});

test('failed downloads and empty device histories never imply a saved backup',async()=>{
  const {prompt,save,confirm,status,writes}=uploadPrompt(async()=>new Blob(['12345']),()=>false);
  await prompt.open('upload');
  save.onclick();
  assert.match(status.textContent,/Could not/);
  assert.equal(confirm.textContent,'Upload without backup');
  assert.equal(writes.length,0);
  const empty=uploadPrompt(async()=>new Blob());
  await empty.prompt.open('upload');
  assert.ok(empty.save.disabled);
  assert.match(empty.status.textContent,/empty/);
  assert.equal(empty.writes.length,0);
});

test('editor colors match companion completion and part shades', async () => {
  const { entryColor } = await import('../dist/design/history-colors.js');
  assert.equal(entryColor(1,0),'#1a3453');
  assert.equal(entryColor(1,1),'#b2d8fa');
  assert.equal(entryColor(7,7),'#6e38c9');
  for (const kind of [0,1,2,3,4,7]) {
    assert.equal(new Set([0,1,2,3,4,5].map(part => entryColor(kind,part))).size,6);
    assert.equal(entryColor(kind,5),entryColor(kind,7));
  }
  for (const kind of [5,6]) assert.equal(entryColor(kind,0),entryColor(kind,5));
});

test('missed prayer expands into five dated records and never duplicates chaplets', async()=>{
  const {newPrayer, encodeHistory, decodeHistory}=await import('../dist/design/history-editor.js');
  const row={ts:1750000000,pk:2,dec:3,intent:true,noDate:false};
  const added=decodeHistory(encodeHistory(newPrayer(row,true)));
  assert.deepEqual(added,[1,2,3,4,5].map(dec=>({...row,dec})));
  assert.deepEqual(newPrayer(row,false),[row]);
  assert.deepEqual(newPrayer({...row,pk:5},true),[{...row,pk:5,dec:0}]);
});

test('WebMCP compares only dated decades in the current device year through now', async () => {
  const {yearToDateMysteries} = await import('../dist/js/history-summary.js');
  const now = new Date('2027-01-01T10:00:00Z');
  const row = (pk, dec, when='2026-12-31T23:00:00Z') => {
    const date = new Date(when);
    return {pk, dec, date:deviceWall(date), ts:+date/1000, intent:true};
  };
  const skipped = [row(1,1,'2026-12-31T22:59:59Z'),row(1,1,'2027-01-01T10:00:01Z'),
    row(0,1),row(5,0),row(6,0),row(3,6)];
  assert.equal(yearToDateMysteries(skipped, 2027, +now),null);
  const rows = [...skipped,row(1,1),row(2,2),row(2,2),row(3,5),row(4,4,now)];
  assert.deepEqual(yearToDateMysteries(rows,2027,+now),{year:2027,groups:{
    joyful:{total:1,parts:[1,0,0,0,0]}, luminous:{total:2,parts:[0,2,0,0,0]},
    sorrowful:{total:1,parts:[0,0,0,0,1]}, glorious:{total:1,parts:[0,0,0,1,0]}
  }});
});
