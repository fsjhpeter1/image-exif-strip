const JPEG_NAMES = { 0xD8: 'SOI', 0xD9: 'EOI', 0xDA: 'SOS', 0xDB: 'DQT', 0xC0: 'SOF0', 0xC1: 'SOF1', 0xC2: 'SOF2', 0xC4: 'DHT', 0xDD: 'DRI', 0xFE: 'COM' };
for (let n = 0; n < 16; n++) JPEG_NAMES[0xE0 + n] = 'APP' + n;

function concat(parts) {
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/**
 * List JPEG segments. Input: Uint8Array/Buffer of a JPEG file.
 * @returns {Array<{marker:number,name:string,offset:number,length:number}>}
 */
export function listJpegSegments(bytes) {
  if (!bytes || bytes.length < 4 || bytes[0] !== 0xFF || bytes[1] !== 0xD8) {
    throw new TypeError('not a JPEG (missing SOI)');
  }
  const out = [];
  let i = 2;
  while (i + 3 < bytes.length) {
    if (bytes[i] !== 0xFF) throw new SyntaxError('invalid JPEG segment at offset ' + i);
    const marker = bytes[i + 1];
    if (marker === 0xDA) { out.push({ marker, name: 'SOS', offset: i, length: bytes.length - i }); break; }
    if (marker === 0xD9) { out.push({ marker, name: 'EOI', offset: i, length: 2 }); break; }
    const length = (bytes[i + 2] << 8) + bytes[i + 3];
    if (length < 2 || i + length + 2 > bytes.length) {
      throw new SyntaxError('invalid JPEG segment length at offset ' + i);
    }
    out.push({ marker, name: JPEG_NAMES[marker] || ('FF' + marker.toString(16).toUpperCase()),
      offset: i, length: length + 2 });
    i += length + 2;
  }
  return out;
}

/**
 * List JPEG APPn segments (APP0–APP15) with their identifier string,
 * e.g. APP0 "JFIF", APP1 "Exif" / XMP namespace, APP2 ICC profile.
 */
export function listJpegAppSegments(bytes) {
  return listJpegSegments(bytes)
    .filter((s) => s.marker >= 0xE0 && s.marker <= 0xEF)
    .map((s) => {
      const payload = bytes.subarray(s.offset + 4, s.offset + s.length);
      let identifier = '';
      for (const b of payload) {
        if (b === 0) break;
        if (b < 0x20 || b > 0x7E) { identifier = ''; break; }
        identifier += String.fromCharCode(b);
        if (identifier.length >= 64) break;
      }
      const kind = identifier.startsWith('Exif') ? 'EXIF'
        : identifier.includes('xmp') || identifier.includes('adobe') ? 'XMP'
        : identifier.startsWith('JFIF') ? 'JFIF'
        : identifier.startsWith('ICC_PROFILE') ? 'ICC'
        : identifier ? 'other' : 'unknown';
      return { ...s, identifier: identifier || null, kind };
    });
}

/**
 * Remove EXIF (APP1) and comment (COM) segments from a JPEG without
 * re-encoding. Options: { dropMarkers: number[] } to override.
 * Returns a new Uint8Array.
 */
export function stripJpegMetadata(bytes, options = {}) {
  return stripJpegMetadataWithReport(bytes, options).data;
}

/** Like stripJpegMetadata, but also reports what was removed. */
export function stripJpegMetadataWithReport(bytes, options = {}) {
  const segments = listJpegSegments(bytes);
  const drop = new Set(options.dropMarkers || [0xE1, 0xFE]);
  const parts = [bytes.subarray(0, 2)];
  const removed = [];
  for (const s of segments) {
    if (drop.has(s.marker)) { removed.push({ name: s.name, marker: s.marker, bytes: s.length }); continue; }
    parts.push(bytes.subarray(s.offset, s.offset + s.length));
  }
  const data = concat(parts);
  return { data, format: 'jpeg', removed,
    removedBytes: removed.reduce((a, r) => a + r.bytes, 0),
    originalBytes: bytes.length, outputBytes: data.length };
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
export const PNG_METADATA_CHUNKS = Object.freeze(['tEXt', 'iTXt', 'zTXt', 'eXIf']);

/** List PNG chunks: [{ type, offset, length (whole chunk), dataLength }]. */
export function listPngChunks(bytes) {
  if (!bytes || bytes.length < 8 || PNG_SIGNATURE.some((b, i) => bytes[i] !== b)) {
    throw new TypeError('not a PNG (missing signature)');
  }
  const out = [];
  let i = 8;
  while (i + 8 <= bytes.length) {
    const dataLength = ((bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3]) >>> 0;
    const type = String.fromCharCode(bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]);
    const length = 12 + dataLength; // length field + type + data + CRC
    if (i + length > bytes.length) throw new SyntaxError('truncated PNG chunk ' + type + ' at offset ' + i);
    out.push({ type, offset: i, length, dataLength });
    i += length;
    if (type === 'IEND') break;
  }
  return out;
}

/**
 * Remove PNG text/EXIF chunks (tEXt, iTXt, zTXt, eXIf) without
 * re-encoding. Options: { dropChunks: string[] } to override.
 * Returns a new Uint8Array.
 */
export function stripPngMetadata(bytes, options = {}) {
  return stripPngMetadataWithReport(bytes, options).data;
}

/** Like stripPngMetadata, but also reports what was removed. */
export function stripPngMetadataWithReport(bytes, options = {}) {
  const chunks = listPngChunks(bytes);
  const drop = new Set(options.dropChunks || PNG_METADATA_CHUNKS);
  const parts = [bytes.subarray(0, 8)];
  const removed = [];
  for (const c of chunks) {
    if (drop.has(c.type)) { removed.push({ name: c.type, bytes: c.length }); continue; }
    parts.push(bytes.subarray(c.offset, c.offset + c.length));
  }
  const data = concat(parts);
  return { data, format: 'png', removed,
    removedBytes: removed.reduce((a, r) => a + r.bytes, 0),
    originalBytes: bytes.length, outputBytes: data.length };
}

/**
 * Auto-detect JPEG/PNG and strip metadata.
 * @returns {{data:Uint8Array,format:string,removed:object[],removedBytes:number,originalBytes:number,outputBytes:number}}
 */
export function stripImageMetadata(bytes, options = {}) {
  if (bytes && bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xD8) {
    return stripJpegMetadataWithReport(bytes, options);
  }
  if (bytes && bytes.length >= 8 && PNG_SIGNATURE.every((b, i) => bytes[i] === b)) {
    return stripPngMetadataWithReport(bytes, options);
  }
  throw new TypeError('unsupported image format (expected JPEG or PNG)');
}
