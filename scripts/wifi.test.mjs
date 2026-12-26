import test from 'node:test';
import assert from 'node:assert/strict';
import {available,authenticate,hex,models,prepareUpdate,transfer} from '../js/wifi-transport.js';
import {checked} from '../js/sd-package.js';

const settings={hardwareId:'esp32-01',fwVersion:'2.10'};
test('Wi-Fi OTA requires consent and capabilities, independently of SD',()=>{
  const client={device:{gatt:{connected:true}},consentOk:true};
  for(const sd of [0,1]) {
    const status={wifiOta:1,wifiApp:1,sd};
    for(const hardwareId of models) assert.ok(available(client,{hardwareId},status));
    for(const hardwareId of ['esp32-c3-01','unknown','esp32-s3-touch-amoled-1-8'])
      assert.ok(!available(client,{hardwareId},status));
    assert.ok(!available(client,settings,{wifiApp:1,sd}));
    assert.ok(!available({...client,consentOk:false},settings,status));
    assert.ok(!available({...client,device:{...client.device,transport:'usb'}},settings,status));
  }
});

test('release targets, checksum, version, NVS size and allowlist',async()=>{
  for(const hardwareId of models) {
    const image=new Uint8Array(131072);
    image[0]=0xe9;
    image[12]=hardwareId==='esp32-01'?0:9;
    const hash=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',image)));
    const path=hardwareId+'/firmware.bin';
    const unzip=()=>({file:key=>({async:()=>key===path?image:hash+'  '+path+'\n'})});
    const load=name=>name==='manifest.json'?new TextEncoder().encode('{"version":"v2.11"}'):null;
    const packet=await prepareUpdate({...settings,hardwareId},'',load,unzip);
    assert.deepEqual([...packet.header],[0,0,2,0]);
    image[5432]++;
    await assert.rejects(prepareUpdate({...settings,hardwareId},'',load,unzip),/checksum/);
    await assert.rejects(prepareUpdate({hardwareId,fwVersion:'2.12'},'',load,unzip),/version/);
  }
  await assert.rejects(prepareUpdate(settings,'../',()=>null),/language/);
  await assert.rejects(prepareUpdate(settings,'de',()=>new Uint8Array(5)),/NVS/);
  const bytes=new Uint8Array(20480);bytes[0]=0xfc;
  const pkg=await prepareUpdate(settings,'de',path=>{assert.equal(path,'lang/nvs-lang-de.bin');return bytes;});
  assert.equal(pkg.channel,4);
});

test('CRC batches isolate the last packet and stop on missing acknowledgement',async()=>{
  for(const n of [1,508,509,2032,2033,20480,0x134000]) {
    const bytes=Uint8Array.from({length:n},(_,i)=>i&255);
    let offset=0,frames=0;
    await transfer(async(channel,b)=>{
      assert.equal(channel,5);
      if(!frames++)return;
      assert.ok(b.length<=2048);
      for(let pos=0;pos<b.length;pos+=512) {
        const part=bytes.subarray(offset,offset+508);
        assert.deepEqual(b.slice(pos,pos+512),checked(part));
        offset+=part.length;
        if(offset===n)assert.ok(b.length<=512);
      }
    },{channel:5,bytes,header:new Uint8Array(16)},()=>{});
    assert.equal(offset,n);
  }
  let calls=0;
  await assert.rejects(transfer(async()=>{if(++calls===2) throw Error('lost');},
    {channel:1,bytes:new Uint8Array(6000)},()=>{}),/lost/);
  assert.equal(calls,2);
});

test('mutual proof and strict sequence, no replay after failure',async()=>{
  const secret=Uint8Array.from({length:48},(_,i)=>i);
  const socket={readyState:1,close(){this.closed=true;},send(bytes){
    if(bytes.length===16) {
      assert.deepEqual(bytes,secret.slice(16,32));
      this.onmessage({data:secret.slice(32)});
    } else this.onmessage({data:Uint8Array.of(bytes[0],0,0,0,0)});
  }};
  const send=await authenticate(socket,secret);
  await send(12,Uint8Array.of(0x80));
  await assert.rejects(send(12,Uint8Array.of(0x83)));
  assert.ok(socket.closed);
  await assert.rejects(authenticate({...socket,send(){this.onmessage({data:new Uint8Array(16)});}},secret));
});

import {prepareMedia} from '../js/media-browser.js';

test('tone download is visible before each file and verified before Wi-Fi selection',async()=>{
  const bytes=new Uint8Array(19);
  bytes.set(new TextEncoder().encode('SRT1'));
  bytes[4]=bytes[8]=bytes[12]=2;
  const sha256=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
  const tones=[0,1].map(id=>({id,path:'audio/themes/tone0'+id+'.bin',sha256}));
  for(const lang of ['en','de','es','fr','pt','pl']){
    const events=[];
    const data=await prepareMedia(false,tones,lang,path=>{events.push(path);return bytes;},msg=>events.push(msg));
    assert.match(events[0],/ … 1\/2$/);
    assert.equal(events[1],tones[0].path);
    assert.match(events[2],/ … 2\/2$/);
    assert.equal(events[3],tones[1].path);
    assert.equal(data.files.length,2);
  }
  await assert.rejects(prepareMedia(false,tones,'de',()=>new Uint8Array(19),()=>{}),/toneInvalid/);
});

import {dashboardHotspot} from '../js/wifi-transport.js';

test('wait for actual AP readiness, handle closing, expiry, retry and refusal without taking another session',async()=>{
  for(const [mode,shared,expected] of [
    [2,false,'rosary-app-000d'],[3,false,'rosary-update-000d'],[4,false,'rosary-update-000d'],
    [3,true,'rosary-000d'],[4,true,'rosary-000d']
  ]){
    const secret=crypto.getRandomValues(new Uint8Array(48));
    const states=[6,0,1,2,2,0,0,2,6,0,2];
    const writes=[];
    const h=dashboardHotspot({
      async readValue(){return new DataView(Uint8Array.of(states.shift(),0,13).buffer);},
      async writeValueWithResponse(b){writes.push(b[0]);}
    },()=>{},{mode,shared},async()=>{});
    assert.equal(await h.start(secret),expected);
    assert.ok(await h.ready());
    assert.ok(!await h.ready());
    await h.start(secret);
    await h.start(crypto.getRandomValues(secret));
    await h.stop();
    assert.deepEqual(writes,[mode,mode,0,mode,0]);
    for(const state of [1,2,5,6]){
      states.push(...Array(40).fill(state));
      await assert.rejects(h.start(secret),/hotspot/);
      states.length=0;
      await h.stop();
      assert.equal(writes.length,5);
    }
    for(const state of [3,4]){
      states.push(0,state);
      await assert.rejects(h.start(secret),/hotspot/);
      await h.stop();
    }
  }
});

test('open network uses fresh BLE key, authenticated frames and separate reply nonces',async()=>{
  const secret=crypto.getRandomValues(new Uint8Array(48));
  const key=await crypto.subtle.importKey('raw',secret.slice(0,32),'AES-GCM',false,['encrypt','decrypt']);
  let counter=0;
  const socket={readyState:1,close(){this.closed=true;},async send(packet){
    const iv=new Uint8Array(12);
    new DataView(iv.buffer).setUint32(8,counter++,true);
    const alg={name:'AES-GCM',iv};
    const bytes=new Uint8Array(await crypto.subtle.decrypt(alg,key,packet));
    if(counter===1)assert.deepEqual(bytes,secret.slice(32));
    else assert.deepEqual([...bytes],[1,counter-2,0,0,0,10,20]);
    iv[0]=1;
    const data=await crypto.subtle.encrypt(alg,key,counter===1?bytes:bytes.slice(0,5));
    if(counter===3)new Uint8Array(data)[0]^=1;
    this.onmessage({data});
  }};
  const send=await authenticate(socket,secret,true);
  await send(1,Uint8Array.of(10,20));
  await assert.rejects(send(1,Uint8Array.of(10,20)));
  await assert.rejects(send(1,Uint8Array.of(10,20)),/Busy/);
});

import {routedServer} from '../js/dashboard-wifi.js';
import {UUID} from '../js/ble.js';

test('approved dashboard routes every service, events, ACKs and disconnects without replay',async()=>{
  const device=new EventTarget();
  let disconnected=0,bleWrites=0,rx=0,tx=0;
  const native=Object.assign(new EventTarget(),{async startNotifications(){},async writeValue(){bleWrites++;}});
  const server=routedServer({connected:true,device,disconnect(){disconnected++;},
    async getPrimaryService(){return {async getCharacteristic(){return native;}};}},UUID);
  const svc=await server.getPrimaryService(UUID.OTA_SVC);
  const ctrl=await svc.getCharacteristic(UUID.INFO_CTRL);
  await ctrl.writeValue(Uint8Array.of(1));
  assert.equal(bleWrites,1);
  const secret=crypto.getRandomValues(new Uint8Array(48));
  const key=await crypto.subtle.importKey('raw',secret.slice(0,32),'AES-GCM',false,['encrypt','decrypt']);
  function params(direction,seq) {
    const iv=new Uint8Array(12);
    iv[0]=direction;
    new DataView(iv.buffer).setUint32(8,seq,true);
    return {name:'AES-GCM',iv};
  }
  const commands=[];
  const socket={readyState:1,close(){},async send(packet){
    const bytes=new Uint8Array(await crypto.subtle.decrypt(params(0,rx++),key,packet));
    const reply=async value=>this.onmessage({data:await crypto.subtle.encrypt(params(1,tx++),key,value)});
    if(rx===1) {assert.deepEqual(bytes,secret.slice(32));return reply(bytes);}
    const [op,id]=bytes;
    commands.push([...bytes]);
    if(op===2 && id===14)await reply(Uint8Array.of(3,13,42));
    if(op===5)return reply(bytes.slice(0,7));
    if(id===15)return this.onclose();
    await reply(op===1?Uint8Array.of(op,id,123):bytes.slice(0,2));
  }};
  await server.manage(socket,secret);
  const events=[];
  const ui=await svc.getCharacteristic(UUID.INFO_UI);
  await ui.startNotifications();
  ui.addEventListener('characteristicvaluechanged',e=>events.push(e.target.value.getUint8(0)));
  await ctrl.writeValueWithResponse(Uint8Array.of(0x70));
  assert.deepEqual(events,[42]);
  const reads=await Promise.all([UUID.INFO_SETTINGS,UUID.INFO_STATS,UUID.INFO_INTENTIONS,UUID.INFO_INTENT_ENTRY]
    .map(async name=>(await svc.getCharacteristic(name)).readValue()));
  assert.deepEqual(reads.map(v=>v.getUint8(0)),[123,123,123,123]);
  for(const name of [UUID.TOUCH_CHAR,UUID.KEYS_CHAR,UUID.AUDIO,UUID.FS_SVC.slice(0,-1)+'1',UUID.FS_HIST_SVC.slice(0,-1)+'3']){
    const service=await server.getPrimaryService(name.slice(0,-1)+'0');
    await (await service.getCharacteristic(name)).writeValueWithoutResponse(Uint8Array.of(1));
  }
  assert.deepEqual(commands.map(x=>x[1]),[14,9,8,11,12,6,7,5,19,25]);
  await server.wifi.upload(1,Uint8Array.of(4,3,2,1));
  assert.deepEqual(commands.at(-1),[5,0,1,0,0,0,0,4,3,2,1]);
  await assert.rejects((await svc.getCharacteristic(UUID.APP_PAIRING)).writeValue(Uint8Array.of(4)));
  await assert.rejects(ctrl.writeValue(Uint8Array.of(1)));
  assert.equal(disconnected,1);
  assert.equal(bleWrites,1);
});
