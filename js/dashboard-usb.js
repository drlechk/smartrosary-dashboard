// The same consent, settings, history and file clients run on either transport.
// Keep one request outstanding, including during recovery. Never replay a mutation.
import { dbg } from './debug-log.js';
const hex = data => Array.from(new Uint8Array(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength),
  v => v.toString(16).padStart(2, '0')).join('');

// A timed-out port can still own the firmware session for 45 seconds.
// Keep only this tab's session number, scoped to the exact Web Serial port.
const abandoned = new WeakMap();

export async function openUsbDevice(uuid, port = null, timeout = 6000) {
  port ??= await navigator.serial.requestPort();
  await port.open({ baudRate: 115200, bufferSize: 32768 });
  let input, reader, writer;
  try {
    input = port.readable;
    reader = input.getReader();
    writer = port.writable.getWriter();
  } catch (error) {
    // A native USB device can vanish between open and stream acquisition.
    reader?.releaseLock();
    await port.close().catch(() => {});
    throw error;
  }
  let session = crypto.getRandomValues(new Uint32Array(1))[0] % 999999999 + 1;
  if (session === abandoned.get(port)?.session) session = session % 999999999 + 1;
  const device = Object.assign(new EventTarget(), {
    name: 'Smart Rosary USB', transport: 'usb', id: 'usb-' + session
  });
  const channels = new Map(), services = new Map();
  let opened = false;
  let pending, heartbeat, stopping, closing, sequence = 0, queue = Promise.resolve();
  const lost = () => new DOMException('USB disconnected', 'NetworkError');
  const leave = () => void device.gatt.disconnect();
  const unplug = () => void shutdown();
  function shutdown(error = lost()) {
    if (stopping) return stopping;
    clearInterval(heartbeat);
    if (opened) abandoned.set(port,{session,sequence,at:performance.now()});
    dbg('usb','close',{ reason:error.name, channel:pending?.id, seq:pending?.seq });
    globalThis.removeEventListener?.('pagehide', leave);
    port.removeEventListener?.('disconnect', unplug);
    device.gatt.connected = false;
    pending?.finish(error);
    stopping = (async () => {
      // A stalled native write must not hold the connection UI forever.
      const bounded = async work => {
        let timer;
        try {
          await Promise.race([work,new Promise(resolve=>{ timer=setTimeout(resolve,1500); })]);
        } catch { /* Removed while closing. */ } finally { clearTimeout(timer); }
      };
      try {
        await bounded(Promise.allSettled([reader.cancel(), writer.abort()]));
        reader.releaseLock();
        writer.releaseLock();
        await bounded(port.close());
      } finally {
        device.dispatchEvent(new Event('gattserverdisconnected'));
      }
    })();
    return stopping;
  }
  function frame(line) {
    const m = /^@DB (\d+) (\d+) (\d+) ([+NB-])(?: ((?:[0-9a-f]{2}){0,512}))?\r?$/.exec(line);
    if (!m || +m[1] !== (pending?.owner ?? session)) return;
    const [, , seq, id, type, raw = ''] = m;
    const value = new DataView(Uint8Array.from(raw.match(/../g) || [], x => parseInt(x, 16)).buffer);
    if (type === 'N' && +seq === 0) {
      if (+m[1] !== session) return;
      if (+id === 2 && raw === '01') pending?.ready?.();
      const ch = channels.get(+id);
      if (ch?.subscribed) {
        ch.value = value;
        ch.dispatchEvent(new Event('characteristicvaluechanged'));
      }
    } else if (type !== 'N' && pending?.seq === +seq && pending.id === +id) {
      pending.finish(type === '+' ? null : new Error(type === 'B' ? 'USB_BUSY' : 'USB_REFUSED'), value);
    }
  }
  async function pump() {
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      let batch;
      try {
        batch = await reader.read();
      } catch (error) {
        // After a non-fatal serial error, Web Serial can supply a new stream.
        // Do not splice a partial line from the old stream into the new one.
        const next = port.readable;
        if (stopping || !next || next === input) throw error;
        const replacement = next.getReader();
        reader.releaseLock();
        input = next;
        reader = replacement;
        buffer = '';
        decoder.decode();
        dbg('usb','stream-replaced',{ reason:error.name });
        continue;
      }
      const { value, done } = batch;
      if (done) return;
      const lines = (buffer + decoder.decode(value, {stream:true})).split('\n');
      buffer = lines.pop();
      if (buffer.length > 1100) buffer = '';
      for (const line of lines) if (line.length <= 1100 && line.startsWith('@DB ')) frame(line);
    }
  }
  const encoder = new TextEncoder();
  function writeFrame(seq, id, op, data, owner=session) {
    writer.write(encoder.encode('@DB ' + owner + ' ' + seq + ' ' + id + ' ' + op +
      (data ? ' ' + data : '') + '\n')).catch(shutdown);
  }

  // Channel 12 multiplexes reads and edits. Only the exact four-byte
  // (slot 0..31, byte offset) selector is safe to repeat on the same session.
  function intentionQuery(id, op, data) {
    return id === 12 && op === 'W' && /^[01][0-9a-f]00[0-9a-f]{4}$/.test(data);
  }

  // History navigation and JSON queries use the write channel. Their
  // responses may be buffered on macOS too. Never replay a cursor advance.
  const historyName = hex(encoder.encode('history.bin'));
  const commands = new Set(['device.status.get','sd.get','media.get','wall.get',
    'sd.pictures','sd.voices','sd.tones']);
  function refreshRead(id,op,data) {
    if (op !== 'W') return false;
    if (id === 19) return data === '1001002f';
    if (id === 23) return ['70','710b'+historyName,'720000','728000','73'].includes(data);
    if (id !== 14 || !data?.startsWith('70')) return false;
    try {
      const raw = Uint8Array.from(data.slice(2).match(/../g), v=>parseInt(v,16));
      const args = JSON.parse(new TextDecoder().decode(raw));
      if (args.cmd==='ui.get') return Object.keys(args).length===2 &&
        ['settings.display.brightness','settings.wallpaper.brightness'].includes(args.id);
      return commands.has(args.cmd) && Object.keys(args).every(k=>k==='cmd' ||
        (k==='page' && Number.isInteger(args.page) && args.page>=0));
    } catch { return false; }
  }

  function exchange(seq, id, op, data, limit, owner=session) {
    return new Promise((resolve, reject) => {
      if (!device.gatt.connected) return reject(lost());
      const timer = setTimeout(() => pending.finish(new Error('USB_TIMEOUT')), limit);
      // A response ending on a full USB packet (e.g. 768 bytes) may stay
      // buffered until the next exchange. Keep waiting for the original
      // channel. A same-sequence ping can neither acknowledge its data nor
      // advance past it, even when the firmware refuses the duplicate.
      const flush = id && (op === 'R' || poll(id, op, data) || intentionQuery(id, op, data) || refreshRead(id,op,data))
        ? setTimeout(() => writeFrame(seq, 0, 'P'), 250)
        : undefined;
      // A receipt (+) only confirms parsing. Wait for a separate flash
      // READY in either order, keeping this queue slot until both arrive.
      let receipt = false, ready = op !== 'U';
      pending = { owner, id, seq, ready() {
        ready = true;
        if (receipt) this.finish(null);
      }, finish(err, value) {
        receipt = true;
        if (!err && !ready) return;
        clearTimeout(flush);
        clearTimeout(timer);
        pending = null;
        if (err) reject(err); else resolve(value);
      }};
      writeFrame(seq, id, op, data, owner);
    });
  }

  // The device accepts exactly the next sequence. Fill a missing slot with
  // a harmless ping. A refusal may mean that only the response was lost,
  // so require a successful ping at the next sequence in that case.
  async function resync(seq) {
    const probe = n => exchange(n, 0, 'P', undefined, Math.min(timeout, 2000));
    try {
      await probe(seq);
    } catch (error) {
      if (error.message !== 'USB_REFUSED') throw error;
      await probe(++sequence);
    }
  }

  // Background queries use the write channel too. Match only the exact
  // read-only packets and let the next normal poll refresh their results.
  const snapshot = '70' + hex(encoder.encode(JSON.stringify({cmd:'state.get'})));
  function poll(id, op, data) {
    return op === 'W' && ((id === 15 && data === '04') || (id === 14 && data === snapshot));
  }

  async function request(id, op, data) {
    const seq = ++sequence;
    const slow = op === 'U' || id === 5 || (id === 14 && data?.startsWith('7102'));
    const limit = op === 'X' ? 600 : op === 'H' ? Math.min(timeout, 2000) : slow ? Math.max(timeout, 45000) : timeout;
    try {
      return await exchange(seq, id, op, data, limit);
    } catch (error) {
      if (error.message !== 'USB_TIMEOUT') throw error;
      dbg('usb','timeout',{ seq, channel:id, op });
      if (op === 'H') {
        // USB CDC can miss the first frame just after opening. A positive
        // next ping proves the hello was received. Only an explicit refusal
        // permits one fresh hello on this port, before requesting consent.
        try {
          await exchange(++sequence, 0, 'P', undefined, Math.min(timeout, 1500));
          return;
        } catch (probe) {
          if (probe.message === 'USB_REFUSED') {
            try { return await exchange(++sequence, 0, 'H', undefined, timeout); }
            catch (retry) { if (retry.message !== 'USB_TIMEOUT') throw retry; }
          }
          abandoned.set(port,{session,sequence,at:performance.now()});
          await shutdown(error);
          throw error;
        }
      }
      const snapshotRead = (op === 'R' && [2,8,9,10,11,12,13].includes(id))
        || intentionQuery(id, op, data);
      // A file read may advance a cursor. End ambiguous transfers and
      // mutations exactly as before, without replay or automatic consent.
      if (op !== 'P' && !snapshotRead && !poll(id,op,data) && !refreshRead(id,op,data)) {
        shutdown(error);
        throw error;
      }
      try {
        await resync(seq);
        dbg('usb','resumed',{ seq, channel:id, op });
        if (op === 'P') return;
        if (snapshotRead) return await exchange(++sequence, id, op, data, limit);
      } catch (failure) {
        shutdown(failure);
        throw failure;
      }
      throw error;
    }
  }

  function send(id, op, data) {
    const task = queue.then(() => {
      if (closing && op !== 'X') throw lost();
      return request(id, op, data);
    });
    queue = task.catch(() => {});
    return task;
  }
  device.gatt = {
    device, connected:true,
    async firmwareBlock(bytes) {
      if (!(bytes instanceof Uint8Array) || bytes.length < 4 || bytes.length > 512)
        throw new RangeError('USB firmware block');
      await send(1, 'U', hex(bytes));
    },
    async connect() {
      if (!this.connected) throw lost();
      return this;
    },
    disconnect() {
      if (!this.connected) return shutdown();
      clearInterval(heartbeat);
      return closing ??= send(0,'X').then(()=>{opened=false;}).catch(() => {}).then(() => shutdown());
    },
    async getPrimaryService(id) {
      if (!services.has(id)) throw new Error('Unsupported service');
      return services.get(id);
    }
  };
  function register(id, definitions) {
    const rows = new Map();
    const service = {uuid:id, device, async getCharacteristic(uuid) {
      if (!rows.has(uuid)) throw new Error('Unsupported USB channel');
      return rows.get(uuid);
    }};
    services.set(id, service);
    for (const [channel, uuid] of definitions) {
      if (!uuid) continue;
      const write = async bytes => {
        if (!bytes?.byteLength || bytes.byteLength > 512) throw new RangeError('USB frame length');
        await send(channel,'W',hex(bytes));
      };
      const ch = Object.assign(new EventTarget(), {
        uuid, service, properties: {read:true, notify:true, indicate:true, write:true, writeWithoutResponse:true},
        async readValue() { return this.value = await send(channel,'R'); },
        async startNotifications(){ this.subscribed=true; return this; },
        async stopNotifications(){ this.subscribed=false; return this; },
        writeValue:write, writeValueWithResponse:write, writeValueWithoutResponse:write
      });
      rows.set(uuid,ch);
      channels.set(channel,ch);
    }
  }
  register(uuid.OTA_SVC, [[2,uuid.STATUS],[3,uuid.INTENTIONS_BIN],[5,uuid.AUDIO],[6,uuid.TOUCH_CHAR],[7,uuid.KEYS_CHAR],
    [8,uuid.INFO_STATS],[9,uuid.INFO_SETTINGS],[10,uuid.INFO_PARTS],[11,uuid.INFO_INTENTIONS],
    [12,uuid.INFO_INTENT_ENTRY],[13,uuid.INFO_UI],[14,uuid.INFO_CTRL],[15,uuid.APP_PAIRING]]);
  for (const [base, svc] of [[19,uuid.FS_SVC],[23,uuid.FS_HIST_SVC]]) {
    register(svc, [1,2,3,4].map(i => [base+i-1,svc.slice(0,-1)+i]));
  }
  port.addEventListener?.('disconnect', unplug);
  pump().then(() => shutdown(),shutdown);
  try {
    const prior = abandoned.get(port);
    if (prior && performance.now()-prior.at < 45000) {
      // Only close our own abandoned session. The last request may or
      // may not have reached it. Never reuse consent or replay the request.
      for (const n of [prior.sequence+1,prior.sequence]) {
        try {
          await exchange(n,0,'X',undefined,Math.min(timeout,600),prior.session);
          break;
        } catch (error) { if (error.message !== 'USB_REFUSED') break; }
      }
    }
    // An explicit busy reply means no session was created. Let a brief
    // BLE snapshot finish without cycling the serial port or resetting DTR.
    const start = performance.now();
    for (const delay of [450, 900, 1800, 0]) {
      try {
        await send(0,'H');
        abandoned.delete(port);
        opened = true;
        break;
      } catch (error) {
        if (error.message !== 'USB_BUSY' || !delay ||
            performance.now() - start + delay >= timeout) throw error;
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    if (!device.gatt.connected) throw lost();
    heartbeat = setInterval(() => { if (!pending && !closing) send(0,'P').catch(error => { if (!closing) shutdown(error); }); },10000);
    globalThis.addEventListener?.('pagehide',leave);
    return device;
  } catch (e) {
    await shutdown(e);
    throw e;
  }
}
