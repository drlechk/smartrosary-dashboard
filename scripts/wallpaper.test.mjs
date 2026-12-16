import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { wallpaperTransfer } from '../js/wallpaper-transfer.js';

const view = data => new DataView(data.buffer, data.byteOffset, data.byteLength);

function header(w, h, size) {
  const dv = new DataView(new ArrayBuffer(10));
  dv.setUint8(0, 0x11);
  dv.setUint16(1, w, true);
  dv.setUint16(3, h, true);
  dv.setUint8(5, 1);
  dv.setUint32(6, size, true);
  return dv;
}

function simulateRead(w, h, chunk, legacy = false, fault = '') {
  const size = w * h * 2 + (legacy ? 4 : 0);
  const bytes = Uint8Array.from({ length:size }, (_, i) => (i ^ (i >> 6)) & 255);
  let arm = false, credits = 0, pos = 0, cancelled = false;
  const session = wallpaperTransfer(async packet => {
    const [op, flags] = packet;
    if (op === 0x11) {
      assert.ok(arm);
      session.header(header(w, h, size));
      return;
    }
    assert.equal(op, 0x13);
    if (flags === 0x80) arm = true;
    if (flags === 0x40) cancelled = true;
    if (flags === 1) {
      credits += view(packet).getUint16(2, true);
      assert.ok(credits > 0 && credits <= 244);
      while (pos < size) {
        const n = Math.min(chunk, size - pos);
        if (credits < n) break;
        credits -= n;
        const payload = bytes.subarray(pos, pos + n);
        pos += n;
        if (fault === 'drop' && pos >= size * 0.36) break;
        const tag = legacy || pos === size ? 0x91 : 0x90;
        const block = Uint8Array.of(0xff, tag, ...payload, 0xff);
        session.data(view(block.subarray(1, fault === 'truncate' ? -2 : -1)));
      }
    }
    session.status(0);
  }, 'incomplete', fault ? 15 : 1000);
  return { bytes, session, cancelled: () => cancelled };
}

for (const [w,h,chunk,legacy] of [[240,240,242,true],[466,466,244,true],[448,368,180,false],[368,448,242,false],[240,240,84,false]]) {
  test('wallpaper download '+w+'x'+h+' in '+chunk+' byte blocks', async () => {
    const mock = simulateRead(w,h,chunk,legacy);
    const result = await mock.session.read('/fatima.bin', () => {});
    assert.deepEqual(result.bytes,mock.bytes);
    assert.ok(mock.cancelled());
  });
}

test('missing data at 36% and truncated packets expire without returning a partial image', async () => {
  for (const fault of ['drop','truncate']) {
    const mock = simulateRead(466,466,244,true,fault);
    let last = 0;
    await assert.rejects(mock.session.read('/fatima.bin', (_, n) => { last = n; }), /incomplete/);
    if (fault === 'drop') assert.equal(Math.round(last / mock.bytes.length * 100),36);
    assert.ok(mock.cancelled());
  }
});

test('reject invalid dimensions, overflow, missing last tag and disconnect', async () => {
  for (const fault of ['size','overflow','last','disconnect']) {
    const session = wallpaperTransfer(async ([op,flag]) => {
      if (op === 0x11) session.header(header(1,1,fault === 'size' ? 99 : 2));
      if (op === 0x13 && flag === 1) {
        if (fault === 'disconnect') session.fail();
        else session.data(view(fault === 'overflow' ? Uint8Array.of(0x91,1,2,3) : Uint8Array.of(0x90,1,2)));
      }
    },'incomplete',50);
    await assert.rejects(session.read('/file.bin',() => {}),/incomplete/);
  }
});

// Independent encoder using Node's CRC implementation. Supply DataViews with
// nonzero byteOffset, as is possible with Web Bluetooth notifications.
function addressedRead(w, h, blockSize, persistent = false) {
  const size = w * h * 2 + 4;
  const bytes = Uint8Array.from({ length: size }, (_, i) => (i ^ (i >> 8)) & 255);
  view(bytes).setUint32(0, (h << 21) | (w << 10) | 4, true);
  let id, cancelled = false, previous;
  const requests = new Map();
  const client = wallpaperTransfer(async packet => {
    const [op, flag] = packet;
    if (op === 0x11) {
      const info = new Uint8Array(12);
      info.set(new Uint8Array(header(w, h, size).buffer));
      info[5] = 0x81;
      view(info).setUint16(10, id ^ 1, true);
      client.header(view(info)); // stale header
      view(info).setUint16(10, id, true);
      client.header(view(info));
      return;
    }
    assert.equal(op, 0x13);
    if (flag === 0x80) {
      id = view(packet).getUint16(4, true);
      assert.ok(id);
      return;
    }
    if (flag === 0x40) { cancelled = true; return; }
    assert.equal(flag, 2);
    assert.equal(view(packet).getUint16(2, true), id);
    const start = view(packet).getUint32(4, true);
    const end = Math.min(start + blockSize, size);
    const first = !requests.has(start);
    requests.set(start, (requests.get(start) || 0) + 1);
    if (previous) client.data(view(previous)); // duplicate from the previous request
    if (first && start <= size * 0.36 && end > size * 0.36) return;
    const frame = new Uint8Array(11 + end - start + 2).subarray(1, -1);
    frame[0] = end === size ? 0x93 : 0x92;
    view(frame).setUint16(1, first && start === 0 ? id ^ 1 : id, true);
    view(frame).setUint32(3, start, true);
    frame.set(bytes.subarray(start, end), 7);
    view(frame).setUint32(frame.length - 4, crc32(frame.subarray(0, -4)), true);
    if (persistent || (first && start === blockSize)) frame[7] ^= 0x40;
    if (first && end === size) return client.data(view(frame.subarray(0, -2)));
    if (start === 2 * blockSize) return setImmediate(() => client.data(view(frame)));
    client.data(view(frame));
    previous = frame;
  }, 'incomplete', 15);
  return { client, bytes, requests, cancelled: () => cancelled };
}

for (const [w,h,n] of [[240,240,232],[466,466,234],[368,448,170],[448,368,232],[12,12,8]]) {
  test('addressed read repairs CRC, stale, dropped and short final frames '+w+'x'+h, async () => {
    const mock = addressedRead(w,h,n);
    let last = -1;
    const result = await mock.client.read('/fatima.bin', (_, done) => {
      assert.ok(done > last);
      last = done;
    });
    assert.equal(last, mock.bytes.length);
    assert.deepEqual(result.bytes, mock.bytes);
    assert.equal([...mock.requests.values()].filter(count => count === 2).length, 4);
    assert.ok(mock.cancelled());
  });
}

test('repeated bad CRC fails without exposing pixels or retrying indefinitely', async () => {
  const mock = addressedRead(240,240,232,true);
  await assert.rejects(mock.client.read('/fatima.bin', (_, done) => assert.equal(done, 0)), /incomplete/);
  assert.deepEqual([...mock.requests], [[0, 4]]);
  assert.ok(mock.cancelled());
});

test('upload accepts early credits, checks CRCs and waits for flash confirmation', async () => {
  const source = Uint8Array.from({length: 368*448*2+4}, (_, i) => i & 255);
  let sent = 0, progress = 0;
  const session = wallpaperTransfer(async packet => {
    if (packet[0] === 0x20) {
      assert.equal(view(packet).getUint32(6,true),source.length);
      session.status(1); // before the write promise resolves
      return;
    }
    assert.equal(packet[0],0x21);
    const data = packet.subarray(1,-4);
    assert.equal(view(packet).getUint32(packet.length-4,true),crc32(data));
    assert.deepEqual(data,source.subarray(sent,sent+data.length));
    sent += data.length;
    session.status(1);
    if (sent === source.length) setTimeout(() => {
      assert.ok(progress < source.length);
      session.status(0);
    },5);
  },'incomplete');
  await session.upload(source,'test.bin',368,448,n => { progress=n; });
  assert.equal(progress,source.length);
});

test('no replay or false upload success after CRC, write, timeout or commit failures', async () => {
  for (const fault of ['CRC','GATT','timeout','flash']) {
    let chunks = 0;
    const session = wallpaperTransfer(async packet => {
      if (packet[0] === 0x20) return session.status(1);
      chunks++;
      if (fault === 'GATT') throw new Error('GATT');
      if (fault === 'CRC') return session.status(0xc3, 'CRC');
      session.status(1);
      if (fault === 'flash') session.status(0xf4, 'flash');
    },'timeout',10);
    await assert.rejects(session.upload(new Uint8Array(12),'test.bin',2,2,()=>assert.fail()),new RegExp(fault));
    assert.equal(chunks,1);
  }
});

test('stalled GATT writes and cleanup cannot leave the controls locked', async () => {
  const commands = [];
  const session = wallpaperTransfer(packet => {
    commands.push(packet[0]);
    return new Promise(() => {});
  },'timeout',10);
  await assert.rejects(session.read('/file.bin',()=>assert.fail()), /timeout/);
  assert.deepEqual(commands,[0x13,0x13]);
});

test('abort a partial upload without duplicating a possibly accepted block', async () => {
  const commands = [];
  const session = wallpaperTransfer(async packet => {
    commands.push(packet[0]);
    if (packet[0] === 0x20) session.status(1);
    if (packet[0] === 0x21) throw new Error('lost response');
    if (packet[0] === 0x22) session.status(0);
  },'timeout',10);
  await assert.rejects(session.upload(new Uint8Array(204),'test.bin',10,10,()=>{}), /lost response/);
  assert.deepEqual(commands,[0x20,0x21,0x22]);
});

test('gallery preserves mystery categories and graphic file labels',async()=>{
  const {wallpaperGallery}=await import('../design/gallery.js');
  const previous=globalThis.document;
  try {
    globalThis.document={documentElement:{lang:'de'}};
    for(const suffix of ['','-graphic','-g']){
      const entry=wallpaperGallery.describe({id:'lichen'+suffix, category:'mary', name:'Licheń'});
      assert.equal(wallpaperGallery.labels()[entry.category],'Maria');
      assert.equal(entry.style,suffix ? 7 : 6);
      assert.equal(entry.name,'Licheń');
    }
    const newSaint = wallpaperGallery.describe({id:'aquinas-graphic',category:'saints',names:{de:'Hl. Thomas von Aquin'}});
    assert.equal(newSaint.category,20);
    wallpaperGallery.setCatalog([{id:'frassati-graphic',category:'saints',names:{de:'Hl. Pier Giorgio Frassati'}}]);
    assert.equal(wallpaperGallery.describe({id:'frassati-g'}).name,'Hl. Pier Giorgio Frassati');
    wallpaperGallery.setCatalog([]);
    assert.equal(newSaint.name,'Hl. Thomas von Aquin');
    for(const id of ['acutis', 'jp2', 'faustina', 'bernadette', 'therese', 'bosco', 'pio', 'teresa', 'kolbe', 'kolbe41', 'joseph', 'peter', 'paul', 'magdalene', 'augustine', 'nicholas', 'benedict', 'francis', 'anthony', 'clare', 'catherine', 'avila', 'adalbert', 'jadwiga', 'stanislaus']){
      for(const suffix of ['','-graphic','-g']){
        const entry=wallpaperGallery.describe({id:id+suffix});
        assert.equal(wallpaperGallery.labels()[entry.category],'Heilige');
        assert.equal(entry.style,suffix ? 7 : 6);
        assert.ok(entry.name);
      }
    }
    assert.equal(wallpaperGallery.describe({id:'magdalene-g'}).name,'Hl. Maria Magdalena');
    assert.equal(wallpaperGallery.describe({id:'stanislaus-graphic'}).name,'Hl. Stanislaus von Krakau');
    assert.equal(wallpaperGallery.describe({id:'kolbe41-graphic'}).name,'Hl. Maximilian Kolbe · Auschwitz');
    assert.equal(wallpaperGallery.describe({id:'kolbe'}).name,'Hl. Maximilian Kolbe');
    for (const id of ['joyful','luminous','sorrowful','glorious']) {
      const base=wallpaperGallery.describe({id});
      assert.equal(base.category,4);
      assert.equal(base.style,6);
      for(const suffix of ['-graphic','-g']){
        const graphic=wallpaperGallery.describe({id:id+suffix});
        assert.equal(graphic.name,base.name);
        assert.equal(graphic.style,7);
      }
    }
  }finally{globalThis.document=previous}
});
