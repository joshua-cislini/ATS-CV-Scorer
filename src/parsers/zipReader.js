// @ts-check

/**
 * Pure client-side ZIP archive reader using DataView and native DecompressionStream.
 * Zero external dependencies; designed for reading OOXML (.docx) packages locally.
 */

const EOCD_SIGNATURE = 0x06054b50;
const CD_SIGNATURE = 0x02014b50;
const LFH_SIGNATURE = 0x04034b50;
const textDecoder = new TextDecoder('utf-8');

/**
 * Decompresses raw DEFLATE bytes using the Web Streams API.
 * @param {Uint8Array} compressed
 * @returns {Promise<Uint8Array>}
 */
async function inflateRaw(compressed) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support native DecompressionStream required for DOCX parsing.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const writePromise = writer.write(/** @type {BufferSource} */ (compressed)).then(() => writer.close());
  const reader = ds.readable.getReader();
  /** @type {Uint8Array[]} */
  const chunks = [];
  let totalLength = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        totalLength += value.byteLength;
      }
    }
    await writePromise;
  } catch (err) {
    throw new Error(`Failed to decompress ZIP entry (${err instanceof Error ? err.message : String(err)}).`);
  }

  const out = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Reads all file entries from a ZIP ArrayBuffer into a Map<entryPath, Uint8Array>.
 * @param {ArrayBuffer} arrayBuffer
 * @returns {Promise<Map<string, Uint8Array>>}
 */
export async function readZipEntries(arrayBuffer) {
  if (!(arrayBuffer instanceof ArrayBuffer) || arrayBuffer.byteLength < 22) {
    throw new Error('File is too small or not a valid ZIP/DOCX archive.');
  }

  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);

  // Scan backwards for End of Central Directory (max comment size 65535 + 22 bytes)
  const minOffset = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === EOCD_SIGNATURE) {
      const commentLen = view.getUint16(i + 20, true);
      if (i + 22 + commentLen === bytes.length) {
        eocdOffset = i;
        break;
      }
    }
  }

  if (eocdOffset === -1) {
    throw new Error('Invalid DOCX archive: End of Central Directory record not found.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  if (totalEntries === 0xffff || cdOffset === 0xffffffff || cdSize === 0xffffffff) {
    throw new Error('ZIP64 archives are not supported for DOCX resume files.');
  }
  if (cdOffset + cdSize > bytes.length) {
    throw new Error('Corrupt DOCX archive: Central Directory extends past end of file.');
  }

  /** @type {Map<string, Uint8Array>} */
  const entries = new Map();
  let ptr = cdOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== CD_SIGNATURE) {
      throw new Error('Corrupt DOCX archive: invalid Central Directory entry.');
    }

    const flags = view.getUint16(ptr + 8, true);
    const method = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const fileNameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const fileNameBytes = bytes.subarray(ptr + 46, ptr + 46 + fileNameLen);
    const fileName = textDecoder.decode(fileNameBytes);
    ptr += 46 + fileNameLen + extraLen + commentLen;

    // Skip directories
    if (fileName.endsWith('/')) {
      continue;
    }

    if ((flags & 0x0001) !== 0) {
      throw new Error('This DOCX file appears to be password-protected/encrypted and cannot be parsed.');
    }

    if (localHeaderOffset + 30 > bytes.length || view.getUint32(localHeaderOffset, true) !== LFH_SIGNATURE) {
      throw new Error(`Corrupt DOCX archive: invalid local header for "${fileName}".`);
    }

    const lfhNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lfhExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
    const dataEnd = dataStart + compressedSize;

    if (dataEnd > bytes.length) {
      throw new Error(`Corrupt DOCX archive: entry "${fileName}" extends past end of file.`);
    }

    const compressedSlice = bytes.subarray(dataStart, dataEnd);
    if (method === 0) {
      entries.set(fileName, new Uint8Array(compressedSlice));
    } else if (method === 8) {
      const inflated = await inflateRaw(compressedSlice);
      entries.set(fileName, inflated);
    } else {
      throw new Error(`Unsupported ZIP compression method (${method}) for "${fileName}".`);
    }
  }

  return entries;
}
