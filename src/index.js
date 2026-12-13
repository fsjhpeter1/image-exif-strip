/**
 * List JPEG segments. Input: Uint8Array/Buffer of a JPEG file.
 * @returns {Array<{marker:number,name:string,offset:number,length:number}>}
 */
export function listJpegSegments(bytes){
  if(!bytes||bytes.length<4||bytes[0]!==0xFF||bytes[1]!==0xD8) throw new TypeError('not a JPEG (missing SOI)');
  const names={0xD8:'SOI',0xD9:'EOI',0xDA:'SOS',0xE0:'APP0',0xE1:'APP1',0xE2:'APP2',0xDB:'DQT',0xC0:'SOF0',0xC2:'SOF2',0xC4:'DHT',0xDD:'DRI',0xFE:'COM'};
  const out=[];let i=2;
  while(i+3<bytes.length){
    if(bytes[i]!==0xFF) throw new SyntaxError('invalid JPEG segment at offset '+i);
    const marker=bytes[i+1];
    if(marker===0xDA){out.push({marker,name:'SOS',offset:i,length:bytes.length-i});break;}
    const length=(bytes[i+2]<<8)+bytes[i+3];
    out.push({marker,name:names[marker]||('FF'+marker.toString(16).toUpperCase()),offset:i,length:length+2});
    i+=length+2;
  }
  return out;
}
/**
 * Remove EXIF (APP1) and comment (COM) segments from a JPEG without
 * re-encoding the image data. Returns a new Uint8Array.
 */
export function stripJpegMetadata(bytes){
  const segments=listJpegSegments(bytes);
  const drop=new Set([0xE1,0xFE]);
  const parts=[bytes.subarray(0,2)];
  for(const s of segments){
    if(drop.has(s.marker)) continue;
    parts.push(bytes.subarray(s.offset,s.offset+s.length));
  }
  const total=parts.reduce((a,p)=>a+p.length,0);
  const out=new Uint8Array(total);let o=0;
  for(const p of parts){out.set(p,o);o+=p.length;}
  return out;
}
