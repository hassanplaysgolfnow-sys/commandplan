export interface ZipEntryInput {
  name: string;
  content: string;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeUint16LE(view: DataView, offset: number, val: number) {
  view.setUint16(offset, val & 0xffff, true);
}

function writeUint32LE(view: DataView, offset: number, val: number) {
  view.setUint32(offset, val >>> 0, true);
}

/**
 * Creates a valid uncompressed (STORE) ZIP archive Blob in pure TypeScript
 * without external dependencies.
 */
export function buildZipBlob(entries: ZipEntryInput[]): Blob {
  const encoder = new TextEncoder();
  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const checksum = crc32(dataBytes);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lView = new DataView(localHeader.buffer);
    writeUint32LE(lView, 0, 0x04034b50); // Local file header signature
    writeUint16LE(lView, 4, 20); // Version needed to extract
    writeUint16LE(lView, 6, 0x0800); // UTF-8 flag
    writeUint16LE(lView, 8, 0); // Compression method: 0 (STORE)
    writeUint16LE(lView, 10, dosTime);
    writeUint16LE(lView, 12, dosDate);
    writeUint32LE(lView, 14, checksum);
    writeUint32LE(lView, 18, dataBytes.length);
    writeUint32LE(lView, 22, dataBytes.length);
    writeUint16LE(lView, 26, nameBytes.length);
    writeUint16LE(lView, 28, 0); // Extra field length
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cView = new DataView(centralHeader.buffer);
    writeUint32LE(cView, 0, 0x02014b50); // Central directory signature
    writeUint16LE(cView, 4, 20); // Version made by
    writeUint16LE(cView, 6, 20); // Version needed
    writeUint16LE(cView, 8, 0x0800); // UTF-8 flag
    writeUint16LE(cView, 10, 0); // Compression method: STORE
    writeUint16LE(cView, 12, dosTime);
    writeUint16LE(cView, 14, dosDate);
    writeUint32LE(cView, 16, checksum);
    writeUint32LE(cView, 20, dataBytes.length);
    writeUint32LE(cView, 24, dataBytes.length);
    writeUint16LE(cView, 28, nameBytes.length);
    writeUint16LE(cView, 30, 0); // Extra field len
    writeUint16LE(cView, 32, 0); // File comment len
    writeUint16LE(cView, 34, 0); // Disk number start
    writeUint16LE(cView, 36, 0); // Internal attrs
    writeUint32LE(cView, 38, 0); // External attrs
    writeUint32LE(cView, 42, offset); // Relative offset of local header
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const chunk of centralChunks) centralSize += chunk.length;

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const eView = new DataView(eocd.buffer);
  writeUint32LE(eView, 0, 0x06054b50); // EOCD signature
  writeUint16LE(eView, 4, 0); // Disk number
  writeUint16LE(eView, 6, 0); // Start disk
  writeUint16LE(eView, 8, entries.length);
  writeUint16LE(eView, 10, entries.length);
  writeUint32LE(eView, 12, centralSize);
  writeUint32LE(eView, 16, offset);
  writeUint16LE(eView, 20, 0); // Comment length

  const parts: BlobPart[] = [...localChunks, ...centralChunks, eocd].map(
    (u8) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer
  );

  return new Blob(parts, { type: "application/zip" });
}
