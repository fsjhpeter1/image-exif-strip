import test from 'node:test'; import assert from 'node:assert/strict';
import {listJpegSegments,stripJpegMetadata} from '../src/index.js';
// Minimal JPEG: SOI, APP0, APP1(EXIF), COM, SOS + scan bytes, EOI inside scan
const seg=(m,payload)=>[0xFF,m,0,payload.length+2,...payload];
const jpeg=new Uint8Array([0xFF,0xD8,...seg(0xE0,[1,2,3,4]),...seg(0xE1,[69,120,105,102,0,0,9,9]),...seg(0xFE,[104,105]),0xFF,0xDA,0,8,1,2,3,4,5,6,0xFF,0xD9]);
test('lists segments',()=>{assert.deepEqual(listJpegSegments(jpeg).map(s=>s.name),['APP0','APP1','COM','SOS']);});
test('strips EXIF and comments, keeps image data',()=>{const out=stripJpegMetadata(jpeg);assert.deepEqual(listJpegSegments(out).map(s=>s.name),['APP0','SOS']);assert.ok(out.length<jpeg.length);});
test('rejects non-JPEG',()=>assert.throws(()=>listJpegSegments(new Uint8Array([1,2,3,4]))));
