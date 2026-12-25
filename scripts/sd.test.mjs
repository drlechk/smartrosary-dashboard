import test from 'node:test';
import assert from 'node:assert/strict';
import {checked,slug,duration,packVoice,packTheme,pixels} from '../js/sd-package.js';
import {listIds} from '../js/sd-media.js';

test('card files use CRC32 little-endian and bounded IDs',()=>{
  assert.deepEqual([...checked(new TextEncoder().encode('123456789')).slice(-4)],[38,57,244,203]);
  for(const name of ['../foo','a/b','a.b','', 'a'.repeat(33)])assert.throws(()=>slug(name));
  assert.equal(slug('pl-seraphina-omnivoice'),'pl-seraphina-omnivoice');
});
test('incomplete media never enter the package',async()=>{
  await assert.rejects(packVoice({clips:[]}));
  await assert.rejects(packTheme({id:0,path:'audio/themes/tone00.bin',sha256:'bad'},async()=>new Uint8Array(8)));
  const frame=new Uint8Array(96);
  frame.set([255,243,68,0]);
  assert.equal(duration(frame),24);
  assert.throws(()=>duration(frame.slice(0,95)));
  assert.throws(()=>duration(new Uint8Array(125)));
});
test('portrait and landscape encode LVGL header, RGB565 and CRC',()=>{
  for (const w of [368,448]) {
    const h=816-w;
    const rgba=new Uint8Array(w*h*4);
    rgba[0]=255;
    const image=pixels(rgba,w,h);
    assert.equal(image.length,8+w*h*2);
    assert.equal(new DataView(image.buffer).getUint32(0,true),4|(w<<10)|(h<<21));
    assert.deepEqual([...image.slice(4,6)],[248,0]);
  }
});
test('paged SD lists reject stale pages and never loop on incomplete replies',async()=>{
  const read=async(cmd,{page})=>({ok:true,page,ids:Array.from({length:page===1?2:10},(_,i)=>'id-'+(page*10+i))});
  assert.equal((await listIds(read,'voices',12)).at(-1),'id-11');
  await assert.rejects(listIds(read,'pictures',641));
  await assert.rejects(listIds(async()=>({ok:true,page:1,ids:['ok']}),'voices',1));
  await assert.rejects(listIds(async()=>({ok:true,page:0,ids:[]}),'pictures',10));
});

import {cardFiles, browserLabels} from '../js/sd-browser.js';
test('the card browser shows only active SD themes and respects the selected device files',()=>{
  const files=cardFiles({tones:5,soundMask:15,soundTheme:2,picture:'fatima',voice:''},
    {picture:['fatima','custom'],voice:['pl-anna']},'de',(_,id)=>id,[{id:'fatima',fullUrl:'/example.webp'}]);
  assert.deepEqual(files.map(f=>f.id),['fatima','custom','pl-anna',0,2]);
  assert.deepEqual(files.filter(f=>f.current).map(f=>f.id),['fatima',2]);
  assert.equal(files[0].image,'/example.webp');
  assert.equal(files[1].image,undefined);
  for(const lang of ['de','en','fr','pl','es','pt']) assert.equal(browserLabels(lang).length,8);
});

import {activeMysteryPack, availablePacks, mysteryPictures} from '../js/sd-media.js';
import {compareVersions} from '../js/firmware-update.js';
test('only active, complete sets on a supported SD card can be assigned',()=>{
  const ready={ready:1,card:5,width:368,pack:0};
  const items=['joy','lum','sor','glo'].flatMap(id=>[1,2,3,4,5].map(i=>id+i));
  assert.deepEqual(availablePacks(ready,items),['painted']);
  assert.deepEqual(availablePacks({...ready,width:448},items.map(id=>id+'-graphic')),['graphic']);
  assert.deepEqual(availablePacks(ready,items.slice(1)),[]);
  for(const field of [{ready:0},{card:undefined},{width:466},{error:1},{limited:1},{pack:undefined}]){
    assert.equal(availablePacks({...ready,...field},items),null);
  }
  for(const [a,b] of [['2.0','2.01'],['2.09','2.10'],['2.99','3.00']])
    assert.equal(compareVersions(a,b),-1);
});

import {canManageFiles} from '../js/sd-media.js';
test('the internal file service does not depend on a mounted card',()=>{
  assert.equal(canManageFiles({ready:0,flashToken:0}),true);
  assert.equal(canManageFiles({ready:1,usbFiles:1}),true);
  for(const entry of [{ready:0,usbFiles:1},{flashToken:-1},{flashToken:null},{}])
    assert.equal(canManageFiles(entry),false);
});

import {mediaWire} from '../js/media-wire.js';
import {prepare,voiceBytes} from '../js/audio-transfer.js';
import {audioFirmware} from '../js/media-browser.js';

test('2.06 media capability and exact audio file validation',async()=>{
  for(const [v,ok] of [['v2.05',false],['v2.06',true],['v2.10',true],['unknown',false]])assert.equal(audioFirmware(v),ok);
  await assert.rejects(prepare([],()=>{}));
  await assert.rejects(prepare([{id:0,path:'audio/themes/tone00.bin'}],async()=>new Uint8Array(33)));
  await assert.rejects(voiceBytes({path:'audio/omnivoice/de-florian/audio-rosary.bin',size:0x134000},async()=>new Uint8Array(4)));
});
test('read long media replies without repeating writes and stop on stale pages',async()=>{
  const body=JSON.stringify({usb:0,ok:true,ids:['a'.repeat(240)]});
  let alive=true,changes=0;
  const seen=[];
  const wire=mediaWire({device:{},async requestUiCommand(cmd,{page,args}){
    seen.push(args);
    const i=page%1000;
    return {ok:true,page,part:body.slice(i*192,i*192+192),more:i===0};
  }},()=>alive,()=>changes++);
  assert.equal((await wire.file(7,'flash delete 6162')).ids[0].length,240);
  assert.deepEqual(seen,['7 flash delete 6162',undefined]);assert.equal(changes,1);
  alive=false;await assert.rejects(wire.file(7,'flash list'));
  await assert.rejects(wire.json('settings.snapshot'));
  const bad=mediaWire({device:{},async requestUiCommand(){return {ok:true,page:2,part:'{}'};}},()=>true,()=>{});
  await assert.rejects(bad.file(1,'flash list'),/invalid_page/);
});
test('transfer splits SD writes and checks every acknowledged offset',async()=>{
  for(const transport of ['usb','bluetooth']){
    let size=0;
    const host={device:{transport},async requestUiCommand(cmd,{page,args}){
      const parts=args.split(' ');
      assert.equal(Number(parts[2]),size);
      const n=atob(parts[3]).length;
      assert(n<=(transport==='usb'?288:96));size+=n;
      return {ok:true,page,part:JSON.stringify({usb:0,ok:true,offset:size})};
    }};
    const wire=mediaWire(host,()=>true,()=>{});
    assert.equal((await wire.file(56,'data 0 '+btoa('b'.repeat(2304)))).offset,2304);
  }
});

test('SD ZIPs include all four openings without mixing styles or exporting a partial set',()=>{
  const catalog=['joy','lum','sor','glo'].flatMap(prefix=>
    [0,1,2,3,4,5].flatMap(n=>['','-graphic'].map(suffix=>({
      id:prefix+n+suffix,fullUrl:prefix+n+suffix+'.png'
    }))));
  for (const style of ['painted','graphic']) {
    const result=mysteryPictures(catalog,style);
    assert.equal(result.length,24);
    assert.equal(result[0].id,style==='graphic'?'joy0-graphic':'joy0');
    assert.equal(result[23].id,style==='graphic'?'glo5-graphic':'glo5');
    assert.throws(()=>mysteryPictures(catalog.slice(2),style));
  }
  assert.throws(()=>mysteryPictures(catalog,'off'));
});

test('prayer previews follow the active SD style and actual files, including optional openings',()=>{
  const ready={ready:1,card:5,width:368,pack:1,packIntro:1};
  const items=['joy','lum','sor','glo'].flatMap(id=>[0,1,2,3,4,5].map(i=>id+i));
  const both=[...items,...items.map(id=>id+'-graphic')];
  for(const pack of [1,2]){
    const {files}=activeMysteryPack({...ready,pack},both);
    assert.equal(Object.keys(files).length,24);
    items.forEach((id,i)=>assert.equal(files[(1+Math.floor(i/6))+'-'+i%6],
      'sd:'+id+(pack===2?'-graphic':'')));
  }
  for(const field of [{ready:0},{card:undefined},{width:466},{error:1},{limited:1},{pack:0},{pack:3}]){
    assert.equal(activeMysteryPack({...ready,...field},both),null);
  }
  assert.equal(activeMysteryPack(ready,[]),null);
  assert.equal(activeMysteryPack({...ready,pack:2},items),null);
  assert.equal(activeMysteryPack(ready,items.slice(1)).files['1-0'],undefined);
  assert.equal(activeMysteryPack(ready,items.slice(2)).files['1-1'],undefined);
  assert.equal(Object.keys(activeMysteryPack({...ready,packIntro:undefined},items).files).length,20);
});
