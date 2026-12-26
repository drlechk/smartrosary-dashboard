// The approved BLE connection remains the lifetime of a dashboard session.
// Keep stable EventTargets so the same editors and existing FS subscriptions
// follow the switch to the encrypted socket.
export function routedServer(server,uuid) {
  const ids=new Map([[uuid.STATUS,2],[uuid.INTENTIONS_BIN,3],[uuid.AUDIO,5],
    [uuid.TOUCH_CHAR,6],[uuid.KEYS_CHAR,7],[uuid.INFO_STATS,8],[uuid.INFO_SETTINGS,9],
    [uuid.INFO_PARTS,10],[uuid.INFO_INTENTIONS,11],[uuid.INFO_INTENT_ENTRY,12],
    [uuid.INFO_UI,13],[uuid.INFO_CTRL,14],[uuid.APP_PAIRING,15]]);
  for(const [base,svc] of [[19,uuid.FS_SVC],[23,uuid.FS_HIST_SVC]])
    for(let i=1;i<=4;i++) ids.set(svc.slice(0,-1)+i,base+i-1);
  const channels=new Map();
  let wifi;
  function notify(id,value) {
    const ch=channels.get(id);
    if(!ch?.subscribed) return;
    ch.value=value;
    ch.dispatchEvent(new Event('characteristicvaluechanged'));
  }
  return {
    device:server.device,
    get connected(){return server.connected;},
    disconnect(){server.disconnect();},
    get wifi(){return wifi;},
    async manage(socket,secret) {
      if(wifi || !server.connected) throw Error('session');
      const session=await managementSession(socket,secret,notify,()=>server.disconnect());
      if(!server.connected){session.close();throw Error('session');}
      wifi=session;
      server.device.addEventListener('gattserverdisconnected',session.close,{once:true});
    },
    async getPrimaryService(name) {
      const service=await server.getPrimaryService(name);
      return {uuid:name,device:server.device,async getCharacteristic(key) {
        const id=ids.get(key);
        if(id && channels.has(id))return channels.get(id);
        const native=await service.getCharacteristic(key);
        if(!id) return native; // BLE hotspot control
        const write=method=>async bytes=>{
          if(!wifi) return native[method](bytes);
          const data=new Uint8Array(bytes.buffer??bytes,bytes.byteOffset??0,bytes.byteLength);
          if(!data.length || data.length>512) throw RangeError('Wi-Fi frame');
          await wifi.request(2,id,data);
        };
        const ch=Object.assign(new EventTarget(),{
          uuid:key,service:this,properties:native.properties,
          async readValue(){return this.value=wifi?await wifi.request(1,id):await native.readValue();},
          async startNotifications(){await native.startNotifications();this.subscribed=true;return this;},
          async stopNotifications(){this.subscribed=false;await native.stopNotifications();return this;},
          writeValue:write('writeValue'),writeValueWithResponse:write('writeValueWithResponse'),
          writeValueWithoutResponse:write('writeValueWithoutResponse')
        });
        native.addEventListener('characteristicvaluechanged',()=>{if(!wifi)notify(id,native.value);});
        channels.set(id,ch);
        return ch;
      }};
    }
  };
}

// A single outstanding command, with device events interleaved between replies.
// Broken sessions terminate instead of replaying writes on another transport.
export async function managementSession(socket,secret,notify,disconnect) {
  socket.binaryType='arraybuffer';
  const key=await crypto.subtle.importKey('raw',secret.slice(0,32),'AES-GCM',false,['encrypt','decrypt']);
  let sent=0,received=0,pending,heartbeat,closed=false,online=false;
  let input=Promise.resolve(),output=Promise.resolve();
  function params(direction,count) {
    if(count>=0xffffffff) throw Error('session');
    const iv=new Uint8Array(12);
    iv[0]=direction;
    new DataView(iv.buffer).setUint32(8,count,true);
    return {name:'AES-GCM',iv};
  }
  function close() {
    if(closed)return;
    closed=true;
    clearInterval(heartbeat);
    pending?.finish(null);
    socket.close();
    if(online)disconnect();
  }
  socket.onerror=socket.onclose=close;
  socket.onmessage=({data})=>{
    input=input.then(async()=>{
      if(closed)return;
      const bytes=new Uint8Array(await crypto.subtle.decrypt(params(1,received++),key,data));
      if(closed)return;
      if(online && bytes[0]===3 && bytes.length>=2 && bytes.length<=514)
        return notify(bytes[1],new DataView(bytes.slice(2).buffer));
      if(!pending || bytes.length<pending.prefix.length || !pending.prefix.every((b,i)=>bytes[i]===b))
        return close();
      const rest=bytes.slice(pending.prefix.length);
      if(rest.length>512 || (rest.length && (!online || bytes[0]!==1))) return close();
      pending.finish(new DataView(rest.buffer));
    }).catch(close);
  };
  function exchange(bytes,prefix) {
    return new Promise((resolve,reject)=>{
      if(closed)return reject(Error('Wi-Fi'));
      const timer=setTimeout(close,online?55000:15000);
      pending={prefix,finish(value){
        clearTimeout(timer);
        pending=null;
        if(value)resolve(value);else reject(Error('Wi-Fi'));
      }};
      const send=async()=>{
        const data=await crypto.subtle.encrypt(params(0,sent++),key,bytes);
        if(!closed)socket.send(data);
      };
      if(socket.readyState===0)socket.onopen=()=>send().catch(close);
      else if(socket.readyState===1)send().catch(close);
      else close();
    });
  }
  const proof=secret.slice(32);
  await exchange(proof,proof);
  if(closed)throw Error('Wi-Fi');
  online=true;
  function request(op,id,data=new Uint8Array()) {
    const bytes=new Uint8Array(2+data.length);
    bytes.set([op,id]);bytes.set(data,2);
    const task=output.then(()=>exchange(bytes,bytes.slice(0,op===5?7:2)));
    output=task.catch(close);
    return task;
  }
  heartbeat=setInterval(()=>{if(!pending)request(0,0).catch(close);},15000);
  let sequence=0;
  async function upload(channel,data) {
    const packet=new Uint8Array(5+data.length);
    packet[0]=channel;
    new DataView(packet.buffer).setUint32(1,sequence++,true);
    packet.set(data,5);
    await request(5,0,packet);
  }
  return {request,upload,close};
}
