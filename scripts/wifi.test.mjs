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
