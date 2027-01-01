import test from 'node:test';
import assert from 'node:assert/strict';
import {openUsbDevice} from '../js/dashboard-usb.js';

const uuid={OTA_SVC:'info',STATUS:'status',INFO_CTRL:'ctrl',FS_SVC:'image0',FS_HIST_SVC:'history0'};
function fake(mode='normal'){
  let source;
  const lines=[];
  const port={
    lines, async open(){},async close(){port.closed=true;},
    readable:new ReadableStream({start(s){source=s;}}),
    writable:new WritableStream({write(bytes){
      const line=new TextDecoder().decode(bytes).trim();
      const [,session,seq,id,verb]=line.split(' ');
      lines.push([Number(id),verb]);
      if(mode==='timeout')return;
      const notify=verb==='U' && mode==='before'?'@DB '+session+' 0 2 N 01\n':id==='14'?'@DB '+session+' 0 2 N a1\n':'';
      const reply=mode==='busy'?'B':(verb==='R'?'+ 0a01':'+');
      for(const chunk of ['log\n@DB 0 1 0 B\n'+notify+'@D','B '+session+' '+seq+' '+id+' '+reply+'\r\n']){
        source.enqueue(new TextEncoder().encode(chunk));
      }
      if(verb==='U' && mode==='after')
        source.enqueue(new TextEncoder().encode('@DB '+session+' 0 2 N 01\n'));
      if(verb==='U' && mode==='unplug')source.close();
    }})
  };
  return port;
}

test('USB consent and file channels share the serialized connection',async()=>{
  const port=fake();
  const device=await openUsbDevice(uuid,port);
  try{
    const service=await device.gatt.getPrimaryService('info');
    const status=await service.getCharacteristic('status');
    await status.startNotifications();
    const ctrl=await service.getCharacteristic('ctrl');
    await ctrl.writeValue(Uint8Array.of(0x41));
    assert.equal(status.value.getUint8(0),0xa1);
    await assert.rejects(ctrl.writeValue(new Uint8Array(513)), RangeError);
    for(const id of ['image','history']){
      const fs=await device.gatt.getPrimaryService(id+'0');
      const [a,b]=await Promise.all([1,2].map(n=>fs.getCharacteristic(id+n)));
      const [,data]=await Promise.all([a.writeValue(Uint8Array.of(16)),b.readValue()]);
      assert.equal(data.getUint16(0),0x0a01);
    }
  }finally{await device.gatt.disconnect();}
  assert.deepEqual(port.lines,[[0,'H'],[14,'W'],[19,'W'],[20,'R'],[23,'W'],[24,'R'],[0,'X']]);
  assert.ok(port.closed);
});

test('busy and lost connections close without repeating commands',async()=>{
  for(const mode of ['busy','timeout']){
    const port=fake(mode);
    await assert.rejects(openUsbDevice(uuid,port,50),mode==='busy'?/USB_BUSY/:/USB_TIMEOUT/);
    assert.deepEqual(port.lines,mode==='busy'?[[0,'H']]:[[0,'H'],[0,'P']]);
    assert.ok(port.closed);
  }
});

// Firmware accepts only the next sequence. Exercise both a lost request
// and a lost acknowledgement with an otherwise healthy cable.
function strictPort(fault) {
  let rx, seq = 0, sid, damaged = false;
  const encode = s => new TextEncoder().encode(s);
  function fresh() { return new ReadableStream({ start(c) { rx = c; } }); }
  const port = {
    lines: [], async open(){}, async close(){ port.closed=true; },
    readable:fresh(),
    writable:new WritableStream({ write(bytes) {
      const [,session,n,channel,verb] = new TextDecoder().decode(bytes).trim().split(' ');
      sid ??= session;
      assert.equal(session,sid);
      port.lines.push([+n,+channel,verb]);
      if (verb !== 'H' && fault === 'silent') return;
      if (!damaged && verb === 'R' && fault === 'request') { damaged=true; return; }
      const accepted = +n === seq+1;
      if (accepted) seq++;
      const line = '@DB '+session+' '+n+' '+channel+' ';
      if (!damaged && verb === 'R' && fault === 'stream') {
        damaged = true;
        const old = rx;
        old.enqueue(encode(line+'+ ff'));
        port.readable = fresh();
        old.error(new DOMException('Dropped bytes','BufferOverrunError'));
        return;
      }
      if (!damaged && verb !== 'H' && ['response','expired','write'].includes(fault)) {
        damaged = true;
        if (fault === 'expired') seq = -1;
        return;
      }
      if (damaged && verb === 'P' && channel==='0' && fault==='response') {
        // Delayed replies to the timed-out read must not complete the probe.
        rx.enqueue(encode('@DB '+session+' 2 9 + ff\n'));
      }
      rx.enqueue(encode(line+(accepted ? (verb==='R'?'+ 0b':'+' ) : '-')+'\n'));
    }})
  };
  return port;
}

async function setupUsb(fault) {
  const port=strictPort(fault);
  const dev=await openUsbDevice({...uuid,INFO_SETTINGS:'settings',APP_PAIRING:'pairing'},port,40);
  const svc=await dev.gatt.getPrimaryService('info');
  return {port,dev,settings:await svc.getCharacteristic('settings'),ctrl:await svc.getCharacteristic('ctrl')};
}

test('USB keeps the same session through one missed settings poll, with writes queued behind it',async()=>{
  for (const fault of ['request','response','stream']) {
    const {port,dev,settings,ctrl}=await setupUsb(fault);
    try {
      const [value]=await Promise.all([settings.readValue(),ctrl.writeValue(Uint8Array.of(0x41))]);
      assert.equal(value.getUint8(0),11);
      assert.equal(dev.gatt.connected,true);
      assert.deepEqual(port.lines,[[1,0,'H'],[2,9,'R'],[2,0,'P'],
        ...(fault==='request'?[[3,9,'R'],[4,14,'W']]:[[3,0,'P'],[4,9,'R'],[5,14,'W']])]);
    } finally { await dev.gatt.disconnect(); }
  }
});

test('USB tolerates one missing heartbeat reply and continues past the device idle timeout',async t=>{
  t.mock.timers.enable({apis:['setInterval','setTimeout']});
  const {port,dev,settings}=await setupUsb('response');
  try {
    for(let i=0;i<6;i++) {
      t.mock.timers.tick(10000);
      await new Promise(resolve=>setImmediate(resolve));
      if(!i)t.mock.timers.tick(41);
      await new Promise(resolve=>setImmediate(resolve));
    }
    await settings.readValue();
    assert.equal(dev.gatt.connected,true);
    assert.deepEqual(port.lines.map(([seq])=>seq),[1,2,2,3,4,5,6,7,8,9]);
  } finally { await dev.gatt.disconnect(); }
  t.mock.timers.tick(20000);
  assert.equal(port.lines.at(-1)[2],'X');
});

test('USB closes on expired sessions or repeated silence and never replays writes',async()=>{
  for (const fault of ['expired','silent','write']) {
    const {port,dev,settings,ctrl}=await setupUsb(fault);
    let disconnects=0;
    dev.addEventListener('gattserverdisconnected',()=>disconnects++);
    const op=fault==='write'?ctrl.writeValue(Uint8Array.of(0x50)):settings.readValue();
    const queued=ctrl.writeValue(Uint8Array.of(0x53));
    await Promise.all([assert.rejects(op,/USB_REFUSED|USB_TIMEOUT/),assert.rejects(queued,/disconnected/)]);
    await dev.gatt.disconnect();
    assert.equal(disconnects,1);
    assert.equal(port.closed,true);
    assert.deepEqual(port.lines.map(x=>x[2]),fault==='write'?['H','W']:
      fault==='expired'?['H','R','P','P']:['H','R','P']);
  }
});

test('USB drops a missed live or pairing poll without replaying the write or closing the session',async()=>{
  for (const [name,bytes] of [
    ['ctrl',Uint8Array.of(0x70,...new TextEncoder().encode('{"cmd":"state.get"}'))],
    ['pairing',Uint8Array.of(4)]
  ]) {
    const {port,dev,settings}=await setupUsb('response');
    try {
      const svc=await dev.gatt.getPrimaryService('info');
      const ch=await svc.getCharacteristic(name);
      await assert.rejects(ch.writeValue(bytes),/USB_TIMEOUT/);
      assert.equal((await settings.readValue()).getUint8(0),11);
      assert.equal(dev.gatt.connected,true);
      assert.deepEqual(port.lines.map(x=>x[2]),['H','W','P','P','R']);
    } finally { await dev.gatt.disconnect(); }
  }
});

test('USB never retries file reads or commands that can change the rosary',async()=>{
  for(const kind of ['file','control','pairing']) {
    const {port,dev,ctrl}=await setupUsb('response');
    const file=await (await dev.gatt.getPrimaryService('image0')).getCharacteristic('image2');
    const pairing=await (await dev.gatt.getPrimaryService('info')).getCharacteristic('pairing');
    const result=kind==='file'?file.readValue():kind==='pairing'?pairing.writeValue(Uint8Array.of(3,1)):
      ctrl.writeValue(Uint8Array.of(0x70,...new TextEncoder().encode('{"cmd":"sd.select"}')));
    await assert.rejects(result,/USB_TIMEOUT/);
    await dev.gatt.disconnect();
    assert.equal(port.closed,true);
    assert.equal(port.lines.length,2);
  }
});

test('USB drains a held full packet without re-reading settings or losing notification order',async t=>{
  // The portrait S3 can return a 372-byte value in a 768-byte line.
  t.mock.timers.enable({apis:['setTimeout']});
  let rx,held,seq=0,reads=0;
  const bytes=new TextEncoder();
  const port={
    async open(){},async close(){},
    readable:new ReadableStream({start(s){rx=s;}}),
    writable:new WritableStream({write(buf){
      const [,session,n,channel,op]=new TextDecoder().decode(buf).trim().split(' ');
      const line=(id,ack,payload='')=>'\n@DB '+session+' '+n+' '+id+' '+ack+' '+payload+'\n';
      if(held) {
        assert.equal(op,'P');
        assert.equal(+n,seq);
        const duplicate=line(0,'-');
        const notify='@DB '+session+' 0 2 N a1\n';
        rx.enqueue(bytes.encode(notify+held.slice(0,704)));
        rx.enqueue(bytes.encode(held.slice(704)+duplicate));
        held=null;
        return;
      }
      assert.equal(+n,++seq);
      if(op==='R' && ++reads===99) {
        // Make the exact boundary independent of the random session width.
        const header=line(channel,'+');
        const length=768-header.length;
        held=line(channel,'+','0b'.repeat(Math.floor(length/2)));
        if(length%2)held=held.replace('\n@DB','\r\n@DB');
        assert.equal(held.length,768);
      } else rx.enqueue(bytes.encode(line(channel,'+',op==='R'?'0a':'')));
    }})
  };
  const dev=await openUsbDevice({...uuid,INFO_SETTINGS:'settings'},port);
  try {
    const svc=await dev.gatt.getPrimaryService('info');
    const status=await svc.getCharacteristic('status');
    await status.startNotifications();
    const settings=await svc.getCharacteristic('settings');
    for(let i=0;i<98;i++) await settings.readValue();
    const stalled=settings.readValue();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(seq,100);
    t.mock.timers.tick(300);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(held,null);
    assert.equal((await stalled).getUint8(0),11);
    assert.equal(status.value.getUint8(0),0xa1);
    assert.equal(reads,99);
    assert.equal((await settings.readValue()).getUint8(0),10);
    assert.equal(seq,101);
  } finally { await dev.gatt.disconnect(); }
});

test('USB recovers intention summaries, page selectors and page reads without replaying edits', async () => {
  const withIntentions = {...uuid, INFO_INTENTIONS:'schedule', INFO_INTENT_ENTRY:'entry'};
  for (const [channel, request] of [['schedule',null],['entry',null],['entry',[12,0,192,0]]]) {
    const port=strictPort('response');
    const device=await openUsbDevice(withIntentions, port, 55);
    try {
      const service=await device.gatt.getPrimaryService('info');
      const ch=await service.getCharacteristic(channel);
      if (request) await ch.writeValue(Uint8Array.from(request));
      else assert.equal((await ch.readValue()).getUint8(0),11);
      assert.equal(device.gatt.connected,true);
      assert.deepEqual(port.lines.map(row=>row[2]), request?['H','W','P','P','W']:['H','R','P','P','R']);
    } finally { await device.gatt.disconnect(); }
  }
  for(const payload of [[0x80,1,0,0],[0x82,0,0,0],[0x83],[0,1,0,0],[32,0,0,0],[0,0,0,0,0]]) {
    const port=strictPort('response');
    const device=await openUsbDevice(withIntentions,port,40);
    const svc=await device.gatt.getPrimaryService('info');
    const entry=await svc.getCharacteristic('entry');
    await assert.rejects(entry.writeValue(Uint8Array.from(payload)),/USB_TIMEOUT/);
    await device.gatt.disconnect();
    assert.deepEqual(port.lines.map(row=>row[2]),['H','W']);
  }
});

test('lost opening ACK is verified on the same session and simultaneous close sends one X',async()=>{
  let source;
  const frames=[];
  const port={async open(){},async close(){port.closed=true;},
    readable:new ReadableStream({start(s){source=s;}}),
    writable:new WritableStream({write(bytes){
      const [,sid,n,channel,verb]=new TextDecoder().decode(bytes).trim().split(' ');
      frames.push([sid,+n,+channel,verb]);
      if(verb!=='H')source.enqueue(new TextEncoder().encode('@DB '+sid+' '+n+' 0 +\n'));
    }})};
  const dev=await openUsbDevice(uuid,port,50);
  await Promise.all([dev.gatt.disconnect(),dev.gatt.disconnect()]);
  const id=frames[0][0];
  assert.deepEqual(frames,[[id,1,0,'H'],[id,2,0,'P'],[id,3,0,'X']]);
  assert.ok(port.closed);
});

test('one busy BLE snapshot is tolerated without reopening USB',async()=>{
  let rx,opens=0;
  const ops=[];
  const port={async open(){opens++},async close(){},
    readable:new ReadableStream({start(s){rx=s;}}),
    writable:new WritableStream({write(bytes){
      const [,sid,n,,verb]=new TextDecoder().decode(bytes).trim().split(' ');
      ops.push(verb);
      rx.enqueue(new TextEncoder().encode('@DB '+sid+' '+n+' 0 '+(ops.length===1?'B':'+')+'\n'));
    }})};
  const dev=await openUsbDevice(uuid,port);
  await dev.gatt.disconnect();
  assert.equal(opens,1);
  assert.deepEqual(ops,['H','H','X']);
});

test('unplug during open or during an active USB read releases the locks',async()=>{
  const broken=fake();
  broken.writable=null;
  await assert.rejects(openUsbDevice(uuid,broken));
  assert.ok(broken.closed && !broken.readable.locked);
  const port=Object.assign(new EventTarget(),fake());
  const dev=await openUsbDevice(uuid,port);
  const closed=new Promise(resolve=>dev.addEventListener('gattserverdisconnected',resolve));
  port.dispatchEvent(new Event('disconnect'));
  await closed;
  assert.ok(!dev.gatt.connected && !port.readable.locked && !port.writable.locked);
});

test('USB refresh resynchronizes missed history and wallpaper replies without advancing twice',async()=>{
  for (const payload of ['70','710b'+Buffer.from('history.bin').toString('hex'),'720000','728000','73',
      {cmd:'wall.get',page:5},{cmd:'sd.get'},{cmd:'device.status.get'}]) {
    const {dev,port,ctrl,settings}=await setupUsb('response');
    const history=await (await dev.gatt.getPrimaryService('history0')).getCharacteristic('history1');
    const query=typeof payload==='string'
      ? history.writeValue(Buffer.from(payload,'hex'))
      : ctrl.writeValue(Buffer.concat([Buffer.of(0x70),Buffer.from(JSON.stringify(payload))]));
    await assert.rejects(query,/USB_TIMEOUT/);
    assert.equal(dev.gatt.connected,true);
    assert.equal((await settings.readValue()).getUint8(0),11);
    assert.equal(port.lines.filter(([, ,verb])=>verb==='W').length,1);
    await dev.gatt.disconnect();
  }
});

test('USB reconnect on the same port releases only its own abandoned session, never replaying wall.set',async()=>{
  for(const delivered of [true,false]){
    let rx,owner,seq,commands=[];
    const port={
      async open(){
        this.readable=new ReadableStream({start(c){rx=c;}});
        this.writable=new WritableStream({write(bytes){
          const [,who,n,ch,op]=new TextDecoder().decode(bytes).trim().split(' ');
          commands.push(op);
          let code='-';
          if(op==='H'){
            if(owner)code='B';
            else {owner=who;seq=+n;code='+';}
          }else if(who===owner && +n===seq+1){
            if(op==='W' && !delivered)return;
            seq++;
            if(op==='W')return;
            if(op==='X')owner=null;
            code='+';
          }
          rx.enqueue(Buffer.from('@DB '+who+' '+n+' '+ch+' '+code+'\n'));
        }});
      },
      async close(){assert(!this.readable.locked && !this.writable.locked);}
    };
    const first=await openUsbDevice(uuid,port,60);
    const ctrl=await (await first.gatt.getPrimaryService('info')).getCharacteristic('ctrl');
    await assert.rejects(ctrl.writeValue(Buffer.concat([Buffer.of(0x70),Buffer.from('{"cmd":"wall.set"}')])),/USB_TIMEOUT/);
    await first.gatt.disconnect();
    const next=await openUsbDevice(uuid,port,60);
    assert.notEqual(first.id,next.id);
    assert.deepEqual(commands,delivered?['H','W','X','H']:['H','W','X','X','H']);
    await next.gatt.disconnect();
    assert.equal(owner,null);
  }
});

test('USB handles a dropped first hello after macOS port open without repeating consent',async()=>{
  let rx;
  const ops=[];
  const port={async open(){},async close(){},
    readable:new ReadableStream({start(s){rx=s;}}),
    writable:new WritableStream({write(bytes){
      const [,sid,n,ch,verb]=new TextDecoder().decode(bytes).trim().split(' ');
      ops.push(verb);
      if(ops.length===1)return;
      rx.enqueue(Buffer.from('@DB '+sid+' '+n+' '+ch+' '+(verb==='P'?'-':'+')+'\n'));
    }})};
  const dev=await openUsbDevice(uuid,port,50);
  await (await (await dev.gatt.getPrimaryService('info')).getCharacteristic('ctrl')).writeValue(Uint8Array.of(0x41));
  await dev.gatt.disconnect();
  assert.deepEqual(ops,['H','P','H','W','X']);
});

test('USB firmware requires consent, a supported model and a live capability',async()=>{
  const {usbFirmwareAvailable,transferUsb}=await import('../js/wifi-transport.js');
  const settings={hardwareId:'esp32-s3-touch-amoled-1-8-portrait'};
  for(const mode of ['before','after','unplug']){
    const port=fake(mode);
    const device=await openUsbDevice(uuid,port);
    const client={device,server:device.gatt,consentOk:true};
    const status={usbOta:1};
    try {
      assert.ok(usbFirmwareAvailable(client,settings,status));
      assert.ok(!usbFirmwareAvailable(client,settings,{}));
      assert.ok(!usbFirmwareAvailable({...client,consentOk:false},settings,status));
      assert.ok(!usbFirmwareAvailable(client,{hardwareId:'unknown'},status));
      await assert.rejects(device.gatt.firmwareBlock(new Uint8Array(513)), RangeError);
      const sizes=[];
      const packet={channel:1,header:new Uint8Array(4),bytes:new Uint8Array(508*6+31)};
      const work=transferUsb(device.gatt,packet,n=>sizes.push(n),()=>{});
      if(mode==='unplug'){
        await assert.rejects(work);
        assert.equal(port.lines.filter(([,op])=>op==='U').length,1);
        assert.deepEqual(sizes,[]);
      } else {
        await work;
        assert.equal(port.lines.filter(([,op])=>op==='U').length,8);
        assert.equal(sizes.at(-1),100);
      }
    } finally {await device.gatt.disconnect();}
  }
});
