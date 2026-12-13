# image-exif-strip

Parse JPEG segments and strip EXIF (APP1) and comment (COM) metadata
**without re-encoding** — the compressed image data is copied byte for byte,
so quality is unchanged. Useful before sharing photos that may contain GPS
location in EXIF.

## Usage

```js
import { readFileSync, writeFileSync } from 'node:fs';
import { stripJpegMetadata, listJpegSegments } from 'image-exif-strip';

const bytes = readFileSync('photo.jpg');
console.log(listJpegSegments(bytes));
writeFileSync('photo-clean.jpg', stripJpegMetadata(bytes));
```

## Test

```bash
npm test
```

## License

MIT

## More features (v0.2.0)

PNG support and removal reporting, still without re-encoding:

```js
import {
  listPngChunks, stripPngMetadata,   // removes tEXt / iTXt / zTXt / eXIf
  listJpegAppSegments,               // APP0–APP15 with identifier + kind (EXIF/XMP/JFIF/ICC)
  stripImageMetadata,                // auto-detect JPEG or PNG
} from 'image-exif-strip';

const report = stripImageMetadata(bytes);
// { data, format: 'png' | 'jpeg', removed: [{ name, bytes }, …],
//   removedBytes, originalBytes, outputBytes }
writeFileSync('photo-clean.png', report.data);
console.log(`removed ${report.removedBytes} bytes`);
```

`stripJpegMetadataWithReport` / `stripPngMetadataWithReport` give the same
report for a known format; `stripJpegMetadata` / `stripPngMetadata` return
just the cleaned `Uint8Array`. Custom drop lists:
`stripPngMetadata(bytes, { dropChunks: ['tEXt', 'tIME'] })`,
`stripJpegMetadata(bytes, { dropMarkers: [0xE1, 0xFE, 0xED] })`.
