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
