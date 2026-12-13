import test from 'node:test'; import assert from 'node:assert/strict';
import {listJpegSegments,stripJpegMetadata} from '../src/index.js';
// Minimal JPEG: SOI, APP0, APP1(EXIF), COM, SOS + scan bytes, EOI inside scan
const seg=(m,payload)=>[0xFF,m,0,payload.length+2,...payload];
const jpeg=new Uint8Array([0xFF,0xD8,...seg(0xE0,[1,2,3,4]),...seg(0xE1,[69,120,105,102,0,0,9,9]),...seg(0xFE,[104,105]),0xFF,0xDA,0,8,1,2,3,4,5,6,0xFF,0xD9]);
test('lists segments',()=>{assert.deepEqual(listJpegSegments(jpeg).map(s=>s.name),['APP0','APP1','COM','SOS']);});
test('strips EXIF and comments, keeps image data',()=>{const out=stripJpegMetadata(jpeg);assert.deepEqual(listJpegSegments(out).map(s=>s.name),['APP0','SOS']);assert.ok(out.length<jpeg.length);});
test('rejects non-JPEG',()=>assert.throws(()=>listJpegSegments(new Uint8Array([1,2,3,4]))));

import { listJpegAppSegments, listPngChunks, stripPngMetadata, stripImageMetadata, stripJpegMetadataWithReport } from '../src/index.js';

const chunk = (type, data = []) => {
  const len = data.length;
  return [len >>> 24 & 255, len >>> 16 & 255, len >>> 8 & 255, len & 255,
    ...[...type].map((c) => c.charCodeAt(0)), ...data, 0, 0, 0, 0]; // dummy CRC (not validated)
};
const png = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
  ...chunk('IHDR', new Array(13).fill(0)),
  ...chunk('tEXt', [...'GPS=secret'].map((c) => c.charCodeAt(0))),
  ...chunk('eXIf', [1, 2, 3]),
  ...chunk('zTXt', [4, 5]),
  ...chunk('iTXt', [6]),
  ...chunk('IDAT', [7, 8, 9]),
  ...chunk('IEND')]);

test('lists PNG chunks and strips text/EXIF chunks', () => {
  assert.deepEqual(listPngChunks(png).map((c) => c.type),
    ['IHDR', 'tEXt', 'eXIf', 'zTXt', 'iTXt', 'IDAT', 'IEND']);
  const out = stripPngMetadata(png);
  assert.deepEqual(listPngChunks(out).map((c) => c.type), ['IHDR', 'IDAT', 'IEND']);
});

test('stripImageMetadata auto-detects and reports removed bytes', () => {
  const r = stripImageMetadata(png);
  assert.equal(r.format, 'png');
  assert.equal(r.removed.length, 4);
  assert.equal(r.removedBytes, r.originalBytes - r.outputBytes);
  assert.ok(r.removedBytes > 0);
  const j = stripImageMetadata(jpeg);
  assert.equal(j.format, 'jpeg');
  assert.deepEqual(j.removed.map((x) => x.name), ['APP1', 'COM']);
  assert.throws(() => stripImageMetadata(new Uint8Array([1, 2, 3])), TypeError);
});

test('JPEG APPn list includes identifier and kind', () => {
  const apps = listJpegAppSegments(jpeg);
  assert.deepEqual(apps.map((a) => a.name), ['APP0', 'APP1']);
  assert.equal(apps[1].identifier, 'Exif');
  assert.equal(apps[1].kind, 'EXIF');
  const report = stripJpegMetadataWithReport(jpeg);
  assert.equal(report.removedBytes, report.originalBytes - report.outputBytes);
});

test('rejects non-PNG and truncated PNG', () => {
  assert.throws(() => listPngChunks(jpeg), TypeError);
  assert.throws(() => listPngChunks(png.subarray(0, 20)), SyntaxError);
});
