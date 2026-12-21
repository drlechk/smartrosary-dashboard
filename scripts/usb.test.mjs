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
      const notify=id==='14'?'@DB '+session+' 0 2 N a1\n':'';
      const reply=mode==='busy'?'B':(verb==='R'?'+ 0a01':'+');
      for(const chunk of ['log\n@DB 0 1 0 B\n'+notify+'@D','B '+session+' '+seq+' '+id+' '+reply+'\r\n']){
        source.enqueue(new TextEncoder().encode(chunk));
      }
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
    assert.deepEqual(port.lines,[[0,'H']]);
    assert.ok(port.closed);
  }
});
