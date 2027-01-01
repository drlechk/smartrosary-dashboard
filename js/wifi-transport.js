import {checked} from './sd-package.js';
import {compareVersions} from './firmware-update.js';

export const models = new Set(['esp32-01','esp32-s3-touch-amoled-1-75',
  'esp32-s3-touch-amoled-1-8-portrait','esp32-s3-touch-amoled-1-8-landscape']);
export const languages = {de:'Deutsch',en:'English',es:'Español',fr:'Français',
  it:'Italiano',la:'Latina',pl:'Polski',pt:'Português'};

export function available(client, settings, status) {
  return client.consentOk && client.device?.gatt?.connected && client.device.transport!=='usb' &&
    status?.wifiApp===1 && status.wifiOta===1 && models.has(settings?.hardwareId);
}

export function usbFirmwareAvailable(client,settings,status) {
  return client.consentOk && client.device?.transport==='usb' && !!client.device.gatt?.connected &&
    client.server===client.device.gatt && typeof client.server.firmwareBlock==='function' &&
    status?.usbOta===1 && models.has(settings?.hardwareId);
}

export async function transferUsb(server,packet,progress,valid) {
  if(packet.channel!==1) throw Error('Not firmware');
  await transfer(async (id,bytes)=>{
    for(let i=0;i<bytes.length;i+=512) {
      valid();
      await server.firmwareBlock(bytes.subarray(i,i+512));
    }
  },packet,progress);
}

export async function prepareUpdate(settings, language, load, unzip) {
  const hardware=settings.hardwareId;
  if (!models.has(hardware)) throw Error('hardware');
  if (language) {
    if (!Object.hasOwn(languages,language)) throw Error('language');
    const name='nvs-lang-'+language+'.bin';
    const bytes=await load('lang/'+name);
    if(bytes.length!==20480 || ![0xfc,0xfe].includes(bytes[0])) throw Error('NVS');
    return {channel:4,header:new TextEncoder().encode(name),bytes,label:languages[language]};
  }
  const {version}=JSON.parse(new TextDecoder().decode(await load('manifest.json')));
  if (!/^v\d+\.\d+(?:\.\d+)?$/.test(version) ||
      ![0,1].includes(compareVersions(version,settings.fwVersion))) throw Error('version');
  const archive=await unzip(await load('firmware/SmartRosary-'+version+'-OTA.zip'));
  const path=hardware+'/firmware.bin';
  const sums=await archive.file('SHA256SUMS.txt').async('string');
  const bytes=await archive.file(path).async('uint8array');
  const chip=hardware==='esp32-01'?0:9; // esp_image_header_t.chip_id, ESP32 / ESP32-S3
  if (bytes.length<131072 || bytes.length>(chip?0x3f0000:0x2f0000) ||
      bytes[0]!==0xe9 || bytes[12]!==chip || bytes[13]!==0) throw Error('image');
  const hash=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
  if (!sums.split(/\r?\n/).includes(hash+'  '+path)) throw Error('checksum');
  const header=new Uint8Array(4);
  new DataView(header.buffer).setUint32(0,bytes.length,true);
  return {channel:1,header,bytes,label:'Firmware '+settings.fwVersion+' → '+version};
}

export const hex = bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');

// Exactly one outstanding frame. A lost final reply is ambiguous, never retry it.
export async function authenticate(socket, secret, encrypted=false) {
  socket.binaryType='arraybuffer';
  function exchange(bytes,expected,timeout) {
    return new Promise((resolve,reject)=>{
      function finish(ok) {
        clearTimeout(timer);
        socket.onopen=socket.onmessage=socket.onerror=socket.onclose=null;
        if(ok) resolve(ok);
        else { socket.close(); reject(Error('Wi-Fi')); }
      }
      const timer=setTimeout(()=>finish(false),timeout);
      socket.onerror=socket.onclose=()=>finish(false);
      socket.onmessage=event=>{
        const reply=new Uint8Array(event.data);
        finish(expected ? reply.length===expected.length && expected.every((b,i)=>reply[i]===b) : reply);
      };
      const send=()=>{try { socket.send(bytes); } catch { finish(false); }};
      if (socket.readyState===0) socket.onopen=send;
      else if (socket.readyState===1) send();
      else finish(false);
    });
  }
  // Mode 3 encrypts both directions, including proof and ACK. The key is
  // unique to one BLE start. Never reuse a counter after any failed exchange.
  let key, counter=0;
  if(encrypted) key=await crypto.subtle.importKey('raw',secret.slice(0,32),'AES-GCM',false,['encrypt','decrypt']);
  async function request(bytes,expected,timeout) {
    if(!key) return exchange(bytes,expected,timeout);
    const iv=new Uint8Array(12);
    new DataView(iv.buffer).setUint32(8,counter++,true);
    const algorithm={name:'AES-GCM',iv};
    const outgoing=await crypto.subtle.encrypt(algorithm,key,bytes);
    const response=await exchange(outgoing,null,timeout);
    iv[0]=1;
    const reply=new Uint8Array(await crypto.subtle.decrypt(algorithm,key,response));
    if(reply.length!==expected.length || !expected.every((b,i)=>reply[i]===b)) throw Error('Wi-Fi');
  }
  await request(secret.slice(encrypted?32:16,encrypted?48:32),secret.slice(32),15000);
  let sequence=0, busy=false;
  return async (channel,payload)=>{
    if (busy) throw Error('Busy');
    busy=true;
    const frame=new Uint8Array(5+payload.length);
    frame[0]=channel;
    new DataView(frame.buffer).setUint32(1,sequence++,true);
    frame.set(payload,5);
    await request(frame,frame.subarray(0,5),55000);
    busy=false;
  };
}

export async function transfer(send,{channel,header,bytes},progress) {
  await send(channel,header);
  for(let offset=0;offset<bytes.length;) {
    // Batch only complete CRC packets. Isolate the final write and its boot-slot ACK.
    const count=Math.max(1,Math.min(4,Math.floor((bytes.length-offset-1)/508)));
    const block=new Uint8Array(Math.min(count*508,bytes.length-offset)+count*4);
    for(let i=0;i<count;i++) {
      const part=bytes.subarray(offset,offset+508);
      block.set(checked(part),i*512);
      offset+=part.length;
    }
    await send(channel,block);
    progress(Math.floor(100*offset/bytes.length));
  }
}

// BLE control states from AppWifi.cpp. A write acknowledgement alone does not
// imply that the firmware accepted new credentials (e.g. during shutdown).
export function dashboardHotspot(control,valid,{mode,shared},delay=ms=>new Promise(r=>setTimeout(r,ms))) {
  if(![2,3,4].includes(mode)) throw RangeError('hotspot mode');
  // Match the device, including the open 2.19 network and older WPA2 updates.
  const prefix=mode===2?'rosary-app-':shared?'rosary-':'rosary-update-';
  const OFF=0, STARTING=1, READY=2, BUSY=3, FAILED=4, CLOSING=6;
  let owned=false, suffix;
  async function read() {
    valid();
    const data=await control.readValue();
    valid();
    if(data.byteLength!==3) throw Error('hotspot');
    const id=data.getUint16(1);
    if(suffix!==undefined && suffix!==id) throw Error('session');
    suffix=id;
    return data.getUint8(0);
  }
  async function stop() {
    if(!owned) return;
    valid();
    await control.writeValueWithResponse(Uint8Array.of(0));
    owned=false;
  }
  async function start(secret) {
    await stop();
    let state=await read();
    for(let i=0;state===CLOSING && i<35;i++) {
      await delay(200);
      state=await read();
    }
    if(![OFF,BUSY,FAILED].includes(state)) throw Error('hotspot');
    valid();
    await control.writeValueWithResponse(Uint8Array.of(mode,...secret));
    owned=true;
    for(let i=0;i<35;i++) {
      await delay(200);
      state=await read();
      if(state===READY) return prefix+suffix.toString(16).padStart(4,'0');
      if(state!==STARTING && state!==OFF) break;
    }
    throw Error('hotspot');
  }
  async function ready() {
    const state=await read();
    if(state!==READY) owned=false;
    return state===READY;
  }
  return {start,ready,stop};
}
