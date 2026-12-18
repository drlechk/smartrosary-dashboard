// Device format shared with storage/SdFormat.h. The dashboard never writes
// to the internal audio or wallpaper partitions when preparing a card.
const audio = 'https://drlechk.github.io/smartrosary-audio/';
const installer = 'https://drlechk.github.io/smartrosary-web-installer/';
const clipIds = '010 020 021 030 031 032 040 050 060 070 071 080 090 100 110 120 130 m11 m12 m13 m14 m21 m22 m23 m24 m31 m32 m33 m34 m41 m42 m43 m44 m51 m52 m53 m54 mT1 mT2 mT3 mT4 mT5'.split(' ');
const utf8 = new TextEncoder();
const table = Uint32Array.from({ length: 256 }, (_, x) => {
  for (let i=0;i<8;i++) x = (x>>>1) ^ ((x&1) ? 0xedb88320 : 0);
  return x;
});
export function checked(data) {
  let crc = -1;
  for (const x of data) crc = table[(crc^x)&255] ^ (crc>>>8);
  const bytes = new Uint8Array(data.length+4);
  bytes.set(data);
  new DataView(bytes.buffer).setUint32(data.length,~crc,true);
  return bytes;
}
export function slug(value) {
  if (!/^[a-z0-9_-]{1,32}$/.test(value)) throw Error('Invalid media identifier');
  return value;
}

async function get(url, json=false) {
  const response = await fetch(url,{signal:AbortSignal.timeout(30000)});
  if (!response.ok) throw Error('HTTP '+response.status);
  return json ? response.json() : new Uint8Array(await response.arrayBuffer());
}
export async function catalog() {
  const [speech, sounds] = await Promise.all([get(audio+'audio-data.json',true),get(installer+'audio/manifest.json',true)]);
  return {
    voices:speech.languages.flatMap(l=>l.variants),
    themes:sounds.themes
  };
}

// The audio repository uses 24 kHz MPEG-2 Layer III. Count frames rather
// than estimating from file length, including variable bitrate recordings.
export function duration(data) {
  let pos=0, frames=0;
  if (data[0]===73 && data[1]===68 && data[2]===51)
    pos = 10 + data.slice(6,10).reduce((n,b)=>n*128+(b&127),0);
  const rates=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160,0];
  while (pos+4<=data.length) {
    const b=data[pos+2], rate=rates[b>>>4];
    if (data[pos]!==255 || (data[pos+1]&254)!==242 || (b&12)!==4 || !rate) {
      pos++;
      continue;
    }
    const size = rate*3 + ((b>>1)&1);
    if(pos+size>data.length) throw Error('Short MP3 frame');
    frames++;
    pos+=size;
  }
  if (!frames || frames>25000) throw Error('Unsupported MP3');
  return frames*24;
}

export async function packVoice(voice, read=get, progress=()=>{}) {
  const chunks=[];
  let size=4;
  for (let start=0; start<clipIds.length; start+=4) {
    const batch = await Promise.all(clipIds.slice(start,start+4).map(async id=>{
      const clip = voice.clips.find(item=>item.id===id);
      if (!clip || !/^(chatterbox|omnivoice)\/[a-z-]+\/[a-zA-Z0-9]+\.mp3$/.test(clip.file) ||
          !clip.file.endsWith('/'+id+'.mp3')) throw Error('Missing clip '+id);
      const bytes=await read(audio+clip.file);
      if (bytes.length!==clip.bytes) throw Error('Unexpected clip size');
      const header=new Uint8Array(12);
      header.set(utf8.encode(id));
      const view = new DataView(header.buffer);
      view.setUint32(4,bytes.length,true);
      view.setUint32(8,duration(bytes),true);
      return [header,bytes];
    }));
    for (const chunk of batch.flat()) { chunks.push(chunk); size+=chunk.length; }
    progress(chunks.length/2,clipIds.length);
  }
  if(size>1536*1024) throw Error('Voice too large');
  const data = new Uint8Array(size);
  data.set(utf8.encode('SRV1'));
  let offset=4;
  for(const chunk of chunks) { data.set(chunk,offset); offset+=chunk.length; }
  return checked(data);
}

export async function packTheme(theme, read=get) {
  const file=String(theme.id).padStart(2,'0');
  if (!/^\d{2}$/.test(file) || theme.path!=='audio/themes/tone'+file+'.bin') throw Error('Invalid theme');
  const bytes=await read(installer+theme.path);
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  const hex=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
  if (hex!==theme.sha256) throw Error('Theme checksum');
  return checked(bytes);
}

export function pixels(rgba,w,h) {
  if (![368,448].includes(w) || w+h!==816 || rgba.length!==w*h*4) throw Error('Wallpaper dimensions');
  const bytes = new Uint8Array(4+w*h*2);
  const view = new DataView(bytes.buffer);
  view.setUint32(0,4 | (w<<10) | (h<<21),true);
  for(let i=0; i<rgba.length; i+=4) {
    view.setUint16(4+i/2, ((rgba[i]>>3)<<11) | ((rgba[i+1]>>2)<<5) | (rgba[i+2]>>3));
  }
  return checked(bytes);
}
async function packImage(item,width) {
  const bitmap=await createImageBitmap(new Blob([await get(item.fullUrl)]));
  try {
    const canvas=document.createElement('canvas');
    const height=816-width;
    if(bitmap.width!==width || bitmap.height!==height) throw Error('Wrong device size');
    canvas.width=width;
    canvas.height=height;
    const context=canvas.getContext('2d');
    context.drawImage(bitmap,0,0);
    return pixels(context.getImageData(0,0,width,height).data,width,height);
  } finally { bitmap.close(); }
}

export async function archive({voices,themes,pictures,width},progress) {
  const zip = new window.JSZip();
  const folder=zip.folder('Rosary');
  folder.file('SR1.TXT','SmartRosary SD 1');
  let done=0;
  const total=voices.length+themes.length+pictures.length;
  for (const voice of voices) {
    folder.file(slug(voice.id)+'.srv',await packVoice(voice,undefined,(n,count)=>progress((done+n/count)/total)));
    done++;
  }
  for(const theme of themes) {
    folder.file(String(theme.id).padStart(2,'0')+'.srt',await packTheme(theme));
    progress(++done/total);
  }
  for(const item of pictures) {
    folder.file(slug(item.id)+(width===368?'.srp':'.srl'),await packImage(item,width));
    progress(++done/total);
  }
  return zip.generateAsync({type:'blob'});
}
