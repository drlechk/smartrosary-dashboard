const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toUint8(value) {
  if (!value) return new Uint8Array();
  if (value.buffer) {
    return new Uint8Array(
      value.buffer,
      value.byteOffset || 0,
      value.byteLength || 0,
    );
  }
  return new Uint8Array(value);
}

function parseEntry(value) {
  const text = decoder.decode(toUint8(value)).replace(/\u0000/g, '').trim();
  if (!text) return {};
  return JSON.parse(text);
}

function requestPacket(index, offset) {
  return Uint8Array.of(
    index & 0xff,
    (index >> 8) & 0xff,
    offset & 0xff,
    (offset >> 8) & 0xff,
  );
}

export async function readFullIntentionEntry({
  index,
  writeRequest,
  waitReady,
  readValue,
  pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  timeoutMs = 1800,
}) {
  let offset = 0;
  let firstPage = null;
  let description = '';

  while (true) {
    await writeRequest(requestPacket(index, offset));
    await waitReady();

    const deadline = Date.now() + timeoutMs;
    let page = null;
    while (true) {
      const candidate = parseEntry(await readValue());
      if (candidate.requireConsent === true || candidate.present === false) {
        return candidate;
      }

      const returnedIndex = Number(candidate.index);
      const returnedOffset = candidate.desc_offset == null
        ? 0
        : Number(candidate.desc_offset);
      if (candidate.present === true
        && returnedIndex === index
        && returnedOffset === offset) {
        page = candidate;
        break;
      }

      if (Date.now() >= deadline) {
        throw new Error(`Timed out reading intention ${index + 1} at byte ${offset}.`);
      }
      await pause(30);
    }

    firstPage ||= page;
    const chunk = String(page.desc ?? '');
    description += chunk;
    const nextOffset = offset + encoder.encode(chunk).length;
    const total = Math.max(0, Number(page.desc_total) || 0);

    if (!total || nextOffset >= total) {
      return {
        ...firstPage,
        ...page,
        title: String(firstPage.title ?? page.title ?? ''),
        desc: description,
      };
    }
    if (!chunk || nextOffset <= offset || nextOffset > 0xffff) {
      throw new Error(`Incomplete intention ${index + 1} description at byte ${offset}.`);
    }
    offset = nextOffset;
  }
}
