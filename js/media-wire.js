// The firmware dispatches the same checked commands as File Manager on
// its UI loop. Split uploads before transmission. Never replay a mutation.
export function mediaWire(client, alive, changed) {
  const size=client.device.transport==='usb'?288:96;
  let serial=0, queue=Promise.resolve();
  function enqueue(action) {
    const task=queue.then(action);
    queue=task.catch(()=>{});
    return task;
  }
  async function json(cmd,args={}) {
    if(!alive())throw Error('Disconnected');
    const reply=await client.requestUiCommand(cmd,args);
    if (!alive() || !reply?.ok) throw Error(reply?.error || cmd);
    return reply;
  }
  async function command(token,command) {
    const args=token+' '+command;
    if(!Number.isSafeInteger(token)||token<0||token>0xffffffff||args.length>440||
       !/^[a-zA-Z0-9_ +=./-]+$/.test(args)) throw Error('invalid_command');
    const id=(serial=serial%2000000+1)*1000;
    let data='';
    for(let i=0;i<342;i++) {
      const page=id+i;
      const response=await json('media.file',i?{page}:{page,args});
      if(response.page!==page||typeof response.part!=='string'||!response.part.length||response.part.length>192)
        throw Error('invalid_page');
      data+=response.part;
      if(response.more===true)continue;
      const result=JSON.parse(data);
      if(result.usb!==0 || result.ok!==true)throw Error(result.error||'invalid_data');
      return result;
    }
    throw Error('too_large');
  }
  async function file(token,args) {
    const data=/^(flash )?data (\d+) ([A-Za-z0-9+/=]+)$/.exec(args);
    if (!data) {
      const reply=await command(token,args);
      if(/^(flash )?(save|delete|archive|archive-delete|restore|pack|tone|select)( |$)/.test(args)) changed();
      return reply;
    }
    const raw=atob(data[3]);
    let offset=Number(data[2]);
    for(let i=0;i<raw.length;i+=size) {
      const part=raw.slice(i,i+size);
      const ack=await command(token,(data[1]||'')+'data '+offset+' '+btoa(part));
      offset+=part.length;
      if(ack.offset!==offset)throw Error('offset');
    }
    return {ok:true,offset};
  }
  return {
    file:(token,args)=>enqueue(()=>file(token,args)),
    json:(cmd,args)=>enqueue(async()=>{
      if(!['sd.get','sd.backup','sd.select','sd.voices','sd.pictures'].includes(cmd))throw Error('unsupported');
      const result=await json(cmd,args);
      if(cmd==='sd.select')changed();
      return result;
    }),
    close:async()=>{},
  };
}
