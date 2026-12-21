// The same consent, settings, history and file clients run on either transport.
// Keep one request outstanding. An ambiguous timeout ends the session rather
// than repeating a potentially destructive command.
const hex = data => Array.from(new Uint8Array(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength),
  v => v.toString(16).padStart(2, '0')).join('');

export async function openUsbDevice(uuid, port = null, timeout = 6000) {
  port ??= await navigator.serial.requestPort();
  await port.open({ baudRate: 115200, bufferSize: 32768 });
  const reader = port.readable.getReader();
  const writer = port.writable.getWriter();
  const session = crypto.getRandomValues(new Uint32Array(1))[0] % 999999999 + 1;
  const device = Object.assign(new EventTarget(), {
    name: 'Smart Rosary USB', transport: 'usb', id: 'usb-' + session
  });
  const channels = new Map(), services = new Map();
  let pending, heartbeat, stopping, sequence = 0, queue = Promise.resolve();
  const lost = () => new DOMException('USB disconnected', 'NetworkError');
  const leave = () => void device.gatt.disconnect();
  function shutdown(error = lost()) {
    if (stopping) return stopping;
    clearInterval(heartbeat);
    globalThis.removeEventListener?.('pagehide', leave);
    device.gatt.connected = false;
    pending?.finish(error);
    stopping = (async () => {
      await reader.cancel().catch(() => {});
      await writer.abort().catch(() => {});
      reader.releaseLock();
      writer.releaseLock();
      await port.close().catch(() => {});
      device.dispatchEvent(new Event('gattserverdisconnected'));
    })();
    return stopping;
  }
  function frame(line) {
    const m = /^@DB (\d+) (\d+) (\d+) ([+NB-])(?: ((?:[0-9a-f]{2}){0,512}))?\r?$/.exec(line);
    if (!m || +m[1] !== session) return;
    const [, , seq, id, type, raw = ''] = m;
    const value = new DataView(Uint8Array.from(raw.match(/../g) || [], x => parseInt(x, 16)).buffer);
    if (type === 'N' && +seq === 0) {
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
      const { value, done } = await reader.read();
      if (done) return;
      const lines = (buffer + decoder.decode(value, {stream:true})).split('\n');
      buffer = lines.pop();
      if (buffer.length > 1100) buffer = '';
      for (const line of lines) if (line.length <= 1100 && line.startsWith('@DB ')) frame(line);
    }
  }
  const encoder = new TextEncoder();
  function send(id, op, data) {
    const task = queue.then(() => new Promise((resolve, reject) => {
      if (!device.gatt.connected) return reject(lost());
      const seq = ++sequence;
      const timer = setTimeout(() => shutdown(new Error('USB_TIMEOUT')), op === 'X' ? 600 : id === 5 || (id === 14 && data?.startsWith('7102')) ? Math.max(timeout,45000) : timeout);
      pending = { id, seq, finish(err, value) {
        clearTimeout(timer);
        pending = null;
        if (err) reject(err); else resolve(value);
      }};
      writer.write(encoder.encode('@DB ' + session + ' ' + seq + ' ' + id + ' ' + op +
        (data ? ' ' + data : '') + '\n')).catch(shutdown);
    }));
    queue = task.catch(() => {});
    return task;
  }
  device.gatt = {
    device, connected:true,
    async connect() {
      if (!this.connected) throw lost();
      return this;
    },
    async disconnect() {
      if (this.connected) await send(0,'X').catch(() => {});
      return shutdown();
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
  pump().then(() => shutdown(),shutdown);
  try {
    await send(0,'H');
    heartbeat = setInterval(() => { if (!pending) send(0,'P').catch(shutdown); },10000);
    globalThis.addEventListener?.('pagehide',leave);
    return device;
  } catch (e) {
    await shutdown(e);
    throw e;
  }
}
