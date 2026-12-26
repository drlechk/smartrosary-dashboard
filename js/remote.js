import { $ } from './utils.js';

export const LV = { LEFT:2, RIGHT:1, TOP:8, BOTTOM:4 };
export const CMD_CENTER = 16;

const REMOTE_HARDWARE_PROFILES = {
  'esp32-s3-touch-amoled-1-75': { viewW: 466, viewH: 466, sourceW: 320, sourceH: 320, round: true },
  'esp32-s3-touch-amoled-1-8-portrait': { viewW: 368, viewH: 448, sourceW: 320, sourceH: 320, round: false },
  'esp32-s3-touch-amoled-1-8-landscape': { viewW: 448, viewH: 368, sourceW: 320, sourceH: 320, round: false },
};

function remoteProfileForHardware(hwId) {
  return REMOTE_HARDWARE_PROFILES[hwId] || { viewW: 320, viewH: 320, sourceW: 320, sourceH: 320, round: true };
}

export function initRemote({ getTouchChar, getKeysChar, i18nL }) {
  const canvasRC = $('lvgl_canvas');
  const btnUp = $('btnUp'), btnDown = $('btnDown'), btnLeft = $('btnLeft'), btnRight = $('btnRight'), btnCenter = $('btnCenter');
  const rcStatus = $('rcStatus');
  let remoteProfile = remoteProfileForHardware('');

  const setDpadEnabled = (en) => [btnUp, btnDown, btnLeft, btnRight, btnCenter].forEach(b => b.disabled = !en);
  const setRemoteMuted = (muted) => canvasRC.closest('.card')?.classList.toggle('remote-muted', muted);

  setDpadEnabled(false);
  setRemoteMuted(true);
  rcStatus.textContent = i18nL.rcInactive;

  function sendTouch(x, y, down) {
    const tc = getTouchChar();
    if (!tc) return;
    const buf = new ArrayBuffer(5);
    const v = new DataView(buf);
    v.setUint16(0, x, false);
    v.setUint16(2, y, false);
    v.setUint8(4, down ? 1 : 0);
    tc.writeValueWithoutResponse(buf).catch(async () => { try { await tc.writeValue(buf); } catch(_){} });
  }

  function sendKey(byte) {
    const kc = getKeysChar();
    if (!kc) return;
    const buf = new Uint8Array([byte & 0xFF]);
    kc.writeValueWithoutResponse(buf).catch(async () => { try { await kc.writeValue(buf); } catch(_){} });
  }

  function canvasXY(e) {
    const r  = canvasRC.getBoundingClientRect();
    const sx = remoteProfile.sourceW / r.width;
    const sy = remoteProfile.sourceH / r.height;
    const x  = Math.round((e.clientX - r.left) * sx);
    const y  = Math.round((e.clientY - r.top)  * sy);
    return { x, y };
  }
  function clampTouch(x, y) {
    const W = remoteProfile.sourceW, H = remoteProfile.sourceH;
    if (!remoteProfile.round) {
      return {
        x: Math.max(0, Math.min(W - 1, Math.round(x))),
        y: Math.max(0, Math.min(H - 1, Math.round(y))),
      };
    }
    const cx = W/2, cy = H/2;
    const dx = x - cx, dy = y - cy;
    const r  = Math.min(W, H)/2;
    const d2 = dx*dx + dy*dy;
    if (d2 <= r*r) return { x: Math.round(x), y: Math.round(y) };
    const d = Math.sqrt(d2) || 1;
    const k = r/d;
    return { x: Math.round(cx + dx*k), y: Math.round(cy + dy*k) };
  }

  let rcIsDown = false;
  canvasRC.addEventListener('pointermove', (e) => {
    const {x, y} = canvasXY(e);
    const p = clampTouch(x, y);
    const down = e.pointerType === 'mouse' ? !!e.buttons : rcIsDown;
    sendTouch(p.x, p.y, down);
    e.preventDefault();
  }, { passive:false });

  canvasRC.addEventListener('pointerdown', (e) => {
    rcIsDown = true; canvasRC.setPointerCapture(e.pointerId);
    const {x, y} = canvasXY(e);
    const p = clampTouch(x, y);
    sendTouch(p.x, p.y, true);
    e.preventDefault();
  }, { passive:false });

  function rcEndPointer(e){
    rcIsDown = false;
    const {x, y} = canvasXY(e);
    const p = clampTouch(x, y);
    sendTouch(p.x, p.y, false);
    e.preventDefault();
  }
  ['pointerup','pointercancel','pointerleave'].forEach(evt => canvasRC.addEventListener(evt, rcEndPointer, { passive:false }));
  canvasRC.addEventListener('contextmenu', (e) => e.preventDefault());

  btnUp    .addEventListener('pointerdown', e => { sendKey(LV.TOP);    e.preventDefault(); });
  btnDown  .addEventListener('pointerdown', e => { sendKey(LV.BOTTOM); e.preventDefault(); });
  btnLeft  .addEventListener('pointerdown', e => { sendKey(LV.LEFT);   e.preventDefault(); });
  btnRight .addEventListener('pointerdown', e => { sendKey(LV.RIGHT);  e.preventDefault(); });
  btnCenter.addEventListener('pointerdown', e => { sendKey(CMD_CENTER); e.preventDefault(); });

  window.addEventListener('keydown', (e) => {
    // Leave disclosure keys, text editing and list navigation to the editor.
    if (e.repeat || e.target.closest?.('details.card')) return;
    if (e.key === 'Enter' || e.key === ' ') { sendKey(CMD_CENTER); e.preventDefault(); }
    if (e.key === 'ArrowUp')    { sendKey(LV.TOP);    e.preventDefault(); }
    if (e.key === 'ArrowDown')  { sendKey(LV.BOTTOM); e.preventDefault(); }
    if (e.key === 'ArrowLeft')  { sendKey(LV.LEFT);   e.preventDefault(); }
    if (e.key === 'ArrowRight') { sendKey(LV.RIGHT);  e.preventDefault(); }
  });

  // API to update UI when connected
  function onRemoteAvailability({ touch, keys }) {
    setDpadEnabled(!!keys);
    setRemoteMuted(!touch && !keys);
    rcStatus.textContent = (keys
      ? (i18nL.rcReadyTouchKeys || 'Remote ready (touch + keys).')
      : (touch
          ? (i18nL.rcReadyTouchOnly || 'Remote ready (touch only).')
          : (i18nL.rcInactive || 'Touch + D-pad will activate after connecting.')));
  }

  function setHardwareId(hwId) {
    remoteProfile = remoteProfileForHardware(hwId);
    canvasRC.width = remoteProfile.sourceW;
    canvasRC.height = remoteProfile.sourceH;
    canvasRC.style.aspectRatio = `${remoteProfile.viewW} / ${remoteProfile.viewH}`;
    canvasRC.style.borderRadius = remoteProfile.round ? '50%' : '18px';
    canvasRC.style.clipPath = remoteProfile.round ? 'circle(50% at 50% 50%)' : 'none';
    canvasRC.setAttribute('aria-label', remoteProfile.round ? 'Round touch surface' : 'Rectangular touch surface');
    const shell = canvasRC.closest('.canvas-shell');
    if (shell) shell.style.borderRadius = remoteProfile.round ? '50%' : '22px';
  }

  setHardwareId('');

  // The assistant sends exactly one reviewed gesture on the same logical
  // surface as the pointer handlers. Never replay a failed transmission.
  async function command({key,x,y,endX=x,endY=y},allowed) {
    const channel=key?getKeysChar():getTouchChar();
    if (!channel || !allowed() || rcIsDown) return {status:'unavailable'};
    const write=bytes=>channel.properties?.writeWithoutResponse===false ?
      channel.writeValue(bytes) : channel.writeValueWithoutResponse(bytes);
    const point=(x,y,down)=>{
      const p=clampTouch(x,y);
      const bytes=new DataView(new ArrayBuffer(5));
      bytes.setUint16(0,Math.min(319,p.x));
      bytes.setUint16(2,Math.min(319,p.y));
      bytes.setUint8(4,Number(down));
      return write(bytes.buffer);
    };
    try {
      if (key) await write(Uint8Array.of({up:LV.TOP,down:LV.BOTTOM,left:LV.LEFT,right:LV.RIGHT,center:CMD_CENTER}[key]));
      else {
        const steps=x===endX && y===endY ? 0 : 8;
        let px=x, py=y;
        try {
          for (let i=0;i<=steps;i++) {
            if (!allowed() || channel!==getTouchChar()) return {status:'interrupted'};
            px=x+(endX-x)*i/(steps||1);
            py=y+(endY-y)*i/(steps||1);
            await point(px,py,true);
            await new Promise(resolve=>setTimeout(resolve,steps?30:70));
          }
        } finally {
          // Finish a started gesture even if revoked, only on the original channel.
          if (getTouchChar()===channel) await point(px,py,false);
        }
      }
      return {status:'sent_unverified'};
    } catch {return {status:'interrupted_do_not_retry'};}
  }
  return { onRemoteAvailability, setHardwareId, command };
}
