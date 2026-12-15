// One FS operation per connection. Status is [code, aux32LE], not five codes.
const READY = 0x13, ARM = 0x80, RELEASE = 1, CANCEL = 0x40;
const REQUEST = 0x02, VERIFIED = 0x81, FRAME = 0x92;
const PREFIX = 7, OVERHEAD = PREFIX + 4;
let nextSession = 0;
const MAX_READ = 244; // Firmware cap, excluding the tag.
const WRITE_SIZE = 160; // Same conservative size as Companion's acknowledged writes.

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

export function wallpaperTransfer(write, failure, timeout = 10000) {
  const session = nextSession = (nextSession % 65535) + 1;
  let addressed = false, requested = -1;
  let error, wake, image, received = 0, granted = 0, ended = false;
  let uploading = false, credit = false, finalSent = false, confirmed = false;

  function fail(reason) {
    error ??= new Error(reason || failure);
    wake?.();
  }

  // Notifications can arrive before the write promise resolves. Keep the
  // state independent of the waiter and never replay an ambiguous write.
  async function waitFor(ready, ms = timeout, retryable = false) {
    if (!error && !ready()) {
      await new Promise(resolve => {
        const timer = setTimeout(() => {
          if (!retryable) return fail();
          wake = null;
          resolve();
        }, ms);
        wake = () => {
          if (!error && !ready()) return;
          clearTimeout(timer);
          wake = null;
          resolve();
        };
      });
    }
    if (error) throw error;
  }

  async function send(packet) {
    if (error) throw error;
    let done = false;
    Promise.resolve().then(() => write(packet)).then(() => {
      done = true;
      wake?.();
    }, err => fail(err.message));
    await waitFor(() => done);
  }

  // A lost GATT write must not hold the controls indefinitely, including
  // during best-effort cleanup of an interrupted transfer.
  async function cleanup(packet) {
    let timer;
    try {
      await Promise.race([write(packet), new Promise(resolve => {
        timer = setTimeout(resolve, Math.min(1000, timeout));
      })]);
    } catch { /* disconnected */ }
    finally { clearTimeout(timer); }
  }

  function header(view) {
    if (uploading || image || error) return;
    if (view.byteLength !== 10 && view.byteLength !== 12) return fail();
    const format = view.getUint8(5);
    if (format === VERIFIED && view.byteLength === 12) {
      if (view.getUint16(10, true) !== session) return; // delayed INFO
      addressed = true;
    } else if (format !== 1 || view.byteLength !== 10) return fail();
    const w = view.getUint16(1, true), h = view.getUint16(3, true);
    const size = view.getUint32(6, true);
    const offset = size - w * h * 2;
    if (!w || !h || w > 466 || h > 466 || (offset !== 0 && offset !== 4)) return fail();
    image = { w, h, offset, bytes: new Uint8Array(size) };
    wake?.();
  }

  function data(view) {
    if (uploading || !image || error || !view.byteLength) return;
    const tag = view.getUint8(0);
    if (addressed) {
      // Ignore stale frames and leave the outstanding request pending on
      // corruption. Never put unverified pixels into the preview or export.
      const count = view.byteLength - OVERHEAD;
      if ((tag & 0xfe) !== FRAME || count <= 0 || count % 2 || view.byteLength > 245 ||
          requested !== received || view.getUint16(1, true) !== session ||
          view.getUint32(3, true) !== requested || received + count > image.bytes.length ||
          Boolean(tag & 1) !== (received + count === image.bytes.length)) return;
      const frame = new Uint8Array(view.buffer, view.byteOffset, PREFIX + count);
      if (crc32(frame) !== view.getUint32(frame.length, true)) return;
      image.bytes.set(frame.subarray(PREFIX), received);
      received += count;
      wake?.();
      return;
    }
    if ((tag & 0xfe) !== 0x90) return;
    const count = view.byteLength - 1;
    if (!count || count % 2 || received + count > granted || received + count > image.bytes.length) return fail();
    image.bytes.set(new Uint8Array(view.buffer, view.byteOffset + 1, count), received);
    received += count;
    // v1.73 marks every filesystem block as last. Only the exact byte count
    // and a final tag together can complete a read.
    ended = tag === 0x91;
    wake?.();
  }

  function status(code, message) {
    if (code >= 0x80) return fail(message);
    if (!uploading) return; // READ_READY also emits OK, including mid-read.
    if (code === 1) credit = true;
    if (code === 0 && finalSent) confirmed = true;
    wake?.();
  }

  async function readBlock() {
    const packet = Uint8Array.of(READY, REQUEST, session & 255, session >> 8, 0, 0, 0, 0);
    requested = received;
    new DataView(packet.buffer).setUint32(4, requested, true);
    for (let attempt = 0; attempt < 4; attempt++) {
      await send(packet);
      await waitFor(() => received > requested, Math.min(timeout, 1500), true);
      if (received > requested) return;
    }
    throw new Error(failure);
  }

  async function read(name, progress) {
    const file = new TextEncoder().encode(name);
    try {
      // Legacy firmware ignores the two bytes after the zero credit and
      // replies with its 10-byte header. Only opt in after the session echo.
      await send(Uint8Array.of(READY, ARM, 0, 0, session & 255, session >> 8));
      await send(Uint8Array.of(0x11, file.length, ...file));
      await waitFor(() => image);
      const size = image.bytes.length;
      progress(image, 0);
      while (received < size) {
        if (addressed) {
          await readBlock();
          progress(image, received);
          continue;
        }
        const before = received;
        const next = Math.min(size, received + MAX_READ);
        const extra = next - granted;
        if (extra > 0) {
          granted = next;
          await send(Uint8Array.of(READY, RELEASE, extra & 255, extra >> 8));
        }
        await waitFor(() => received > before);
        if (received === size && !ended) throw new Error(failure);
        progress(image, received);
      }
      return image;
    } finally {
      // Reset the gate on v1.73 as well as on failed or cancelled reads.
      await cleanup(Uint8Array.of(READY, CANCEL));
    }
  }

  async function upload(bytes, name, w, h, progress) {
    try {
      await writeImage(bytes, name, w, h, progress);
    } catch (err) {
      // WRITE_DONE lets firmware discard a partial file. Do not retry a
      // possibly delivered final block or treat cleanup as confirmation.
      if (!finalSent) await cleanup(Uint8Array.of(0x22));
      throw err;
    }
  }

  async function writeImage(bytes, name, w, h, progress) {
    const file = new TextEncoder().encode(name);
    const begin = new Uint8Array(10 + file.length);
    const header = new DataView(begin.buffer);
    begin.set([0x20, file.length]);
    header.setUint16(2, w, true);
    header.setUint16(4, h, true);
    header.setUint32(6, bytes.length, true);
    begin.set(file, 10);
    uploading = true;
    await send(begin);
    for (let off = 0; off < bytes.length;) {
      await waitFor(() => credit, timeout * 3);
      credit = false;
      const slice = bytes.subarray(off, off + WRITE_SIZE);
      const packet = new Uint8Array(slice.length + 5);
      packet[0] = 0x21;
      packet.set(slice, 1);
      new DataView(packet.buffer).setUint32(slice.length + 1, crc32(slice), true);
      off += slice.length;
      finalSent = off === bytes.length;
      await send(packet);
      if (!finalSent) progress(off);
    }
    // The device commits automatically at the declared length and reboots.
    // The last credit precedes the flash commit and is not confirmation.
    await waitFor(() => confirmed, timeout * 3);
    progress(bytes.length);
  }

  return { read, upload, header, data, status, fail };
}
