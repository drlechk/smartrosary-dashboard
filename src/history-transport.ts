// bleota_hist.cpp grants one credit for BEGIN and for each accepted DATA packet.
// BEGIN truncates the file. A lost notification must never cause a replay.
type Progress = (bytes: number, total: number) => void;
type Reply = number | Uint8Array;
type Pending = { expected: number; resolve: (value: Reply) => void; reject: (error: Error) => void };
const DATA = -1;
const SIZE_ERROR = 'Device reported an incorrect history size.';

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

export class HistoryTransport {
  private pending?: Pending;
  private closed = false;

  constructor(private write: (packet: Uint8Array) => Promise<void>, private timeout = 10000) {}

  close() {
    this.closed = true;
    this.pending?.reject(Error('Device disconnected.'));
  }

  status(view: DataView) {
    const wait = this.pending;
    if (!wait || view.byteLength < 5) return;
    const code = view.getUint8(0);
    if (code === wait.expected) wait.resolve(view.getUint32(1, true));
    else if (code === 0xc3 || code >= 0xe0 || code === 0xd1) wait.reject(Error('Transfer failed'));
  }

  data(view: DataView) {
    if (this.pending?.expected === DATA && view.byteLength)
      this.pending.resolve(new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice());
  }

  private async request(packet: Uint8Array, expected: number) {
    if (this.closed) throw Error('Device disconnected.');
    if (this.pending) throw Error('Another transfer is in progress.');
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const ack = new Promise<Reply>((resolve, reject) => {
        this.pending = {expected, resolve, reject};
      });
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error('History transfer timed out.')), this.timeout);
      });
      const [reply] = await Promise.race([Promise.all([ack, this.write(packet)]), timeout]);
      return reply;
    } finally {
      clearTimeout(timer);
      this.pending = undefined;
    }
  }

  async confirm(packet: Uint8Array) {
    return await this.request(packet, 0) as number;
  }

  async read(maximum: number, bluefy: boolean, progress: Progress) {
    const name = new TextEncoder().encode('history.bin');
    const size = await this.request(Uint8Array.of(0x71, name.length, ...name), 0xd0) as number;
    try {
      if (size > maximum || size % 5) throw Error(SIZE_ERROR);
      const bytes = new Uint8Array(size);
      const next = Uint8Array.of(0x72, bluefy ? 128 : 0, 0);
      progress(0, size);
      for (let offset = 0; offset < size;) {
        const chunk = await this.request(next, DATA) as Uint8Array;
        if (offset + chunk.length > size) throw Error(SIZE_ERROR);
        bytes.set(chunk, offset);
        offset += chunk.length;
        progress(offset, size);
      }
      return bytes;
    } finally {
      if (!this.closed) await this.request(Uint8Array.of(0x73), 0xd2);
    }
  }

  async restore(bytes: Uint8Array, maximum: number, packetSize: number, progress: Progress) {
    if (!bytes.length || bytes.length % 5) throw Error('Expected complete five-byte history records.');
    if (bytes.length > maximum) throw Error('History file is too large.');
    const chunk = Math.min(160, packetSize - 5);
    if (!Number.isInteger(chunk) || chunk <= 0) throw Error('BLE packet size too small.');
    const begin = Uint8Array.of(0x77, 0, 0, 0, 0);
    new DataView(begin.buffer).setUint32(1, bytes.length, true);
    await this.request(begin, 1);
    for (let offset = 0; offset < bytes.length;) {
      const block = bytes.subarray(offset, offset + chunk);
      const packet = new Uint8Array(block.length + 5);
      packet[0] = 0x78;
      packet.set(block, 1);
      new DataView(packet.buffer).setUint32(1 + block.length, crc32(block), true);
      await this.request(packet, 1);
      offset += block.length;
      progress(offset, bytes.length);
    }
    const stored = await this.confirm(Uint8Array.of(0x79));
    if (stored !== bytes.length) throw Error(SIZE_ERROR);
  }
}
