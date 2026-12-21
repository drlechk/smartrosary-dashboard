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

import {availablePacks} from '../js/sd-media.js';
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
