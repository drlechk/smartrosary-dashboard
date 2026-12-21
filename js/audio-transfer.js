// Matched to the Installer's tone-transfer.js protocol. Use the existing approved session.
import { checked } from './sd-package.js';
import { UUID } from './ble.js';
  function crc32(bytes) {
    let v = -1;
    for (const byte of bytes) {
      v ^= byte;
      for (let b=0;b<8;b++) v = (v >>> 1) ^ ((v & 1) ? 0xedb88320 : 0);
    }
    return ~v >>> 0;
  }
export async function prepare(list, load) {
    if (!list.length || list.length > 3 || new Set(list.map(t => t.id)).size !== list.length)
      throw Error('toneInvalid');
    const begin = Uint8Array.of(0x71,0,list.length,...new Array(9*list.length).fill(0));
    const view = new DataView(begin.buffer);
    const files = [];
    for (const [i,t] of list.entries()) {
      if (!Number.isInteger(t.id) || t.id<0 || t.id>=32 ||
          t.path !== 'audio/themes/tone'+String(t.id).padStart(2,'0')+'.bin') throw Error('toneInvalid');
      const bytes = await load(t.path);
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      if (bytes.length<=16 || bytes.length>72016 ||
          new TextDecoder().decode(bytes.slice(0,4))!=='SRT1' ||
          Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')!==t.sha256) throw Error('toneInvalid');
      begin[3+9*i]=t.id;
      view.setUint32(4+9*i,bytes.length,true);
      view.setUint32(8+9*i,crc32(bytes),true);
      files.push(bytes);
    }
    return {begin,files};
  }

  // Subscribe before writing. Serial can deliver the notification before the write resolves.
  function exchange(link,payload,check,timeout) {
    return new Promise((resolve,reject) => {
      let done=false, acknowledged=false, written=false;
      function finish(error) {
        if (done || (!error && !(acknowledged && written))) return;
        done=true;
        clearTimeout(timer);
        link.status.removeEventListener('characteristicvaluechanged',event);
        link.device.removeEventListener('gattserverdisconnected',lost);
        if (error) reject(error); else resolve();
      }
      const lost=()=>finish(Error('toneFailed'));
      const timer=setTimeout(()=>finish(Error(payload[0]===0x41?'errorConsent':'toneFailed')),timeout);
      function event(e) {
        try {
          if (check(e.target.value)) { acknowledged=true; finish(); }
        } catch (error) { finish(error); }
      }
      link.status.addEventListener('characteristicvaluechanged',event);
      link.device.addEventListener('gattserverdisconnected',lost);
      Promise.resolve().then(()=>link.ctrl.writeValueWithResponse(payload))
        .then(()=>{ written=true; finish(); },lost);
    });
  }
export async function transmit(link,prepared,progress) {
    function send(p,expected) {
      return exchange(link,p,v=>{
        if (v.byteLength!==7 || v.getUint8(0)!==0x71 || v.getUint8(1)!==p[1]) return false;
        const code=v.getUint8(2);
        if (code) throw Error(({1:'toneVersion',3:'toneInvalid',4:'toneFull'})[code] || 'toneFailed');
        if (v.getUint32(3,true)!==expected) throw Error('toneFailed');
        return true;
      },p[1]===2?45000:8000);
    }
    const total=prepared.files.reduce((sum,b)=>sum+b.length,0);
    const chunk=link.device.transport==='usb'?480:160;
    await send(prepared.begin,0);
    let offset=0;
    for (const bytes of prepared.files) {
      for (let i=0;i<bytes.length;i+=chunk) {
        const part=bytes.subarray(i,i+chunk);
        const packet=new Uint8Array(6+part.length);
        packet[0]=0x71;packet[1]=1;
        new DataView(packet.buffer).setUint32(2,offset,true);
        packet.set(part,6);
        offset+=part.length;
        await send(packet,offset);
        progress(Math.floor(99*offset/total));
      }
    }
    await send(Uint8Array.of(0x71,2),total);
    progress(100);
  }
export const installer = 'https://drlechk.github.io/smartrosary-web-installer/';

export async function voiceBytes(entry, load) {
  if (!/^audio\/(omnivoice|chatterbox)\/[a-z0-9_-]+\/audio-rosary\.bin$/.test(entry.path) ||
      entry.size !== 0x134000) throw Error('voiceInvalid');
  const bytes = await load(entry.path);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  if (bytes.length !== entry.size ||
    Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('') !== entry.sha256)
    throw Error('voiceInvalid');
  return bytes;
}

export async function sendVoice(client, bytes, progress) {
  if (bytes.length !== 0x134000) throw Error('voiceInvalid');
  const device = client.device;
  const ctrl = await client.service.getCharacteristic(UUID.AUDIO);
  const link = {device,ctrl,status:client.statusChar};
  const ready = v => v.byteLength===1 && v.getUint8(0)===1;
  await exchange(link,new TextEncoder().encode('audio-rosary.bin'),ready,10000);
  const size = device.transport==='usb' ? 480 : 320;
  for(let offset=0;offset<bytes.length;offset+=size) {
    const part=bytes.subarray(offset,offset+size);
    await exchange(link,checked(part),ready,offset===0?45000:10000);
    progress(Math.floor((offset+part.length)*100/bytes.length));
  }
}
