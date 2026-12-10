import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const RELEASE_DIR = path.join(ROOT_DIR, 'release');
const APP_ID = 'toyflicksoccer.kaios';
const OUTPUT_ZIP = path.join(RELEASE_DIR, 'toy-flick-soccer.zip');

// CRC32 table for standard ZIP entries
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(entries) {
  // entries: Array<{ name: string, data: Buffer, compress?: boolean }>
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const rawData = entry.data;
    const crc = crc32(rawData);
    const shouldCompress = entry.compress !== false && rawData.length > 0;
    const compressedData = shouldCompress ? zlib.deflateRawSync(rawData, { level: 9 }) : rawData;
    const method = shouldCompress ? 8 : 0;

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressedData.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, compressedData);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressedData.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + compressedData.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

function collectFiles(dir, baseDir, out = []) {
  const items = fs.readdirSync(dir, { withFileTypes: true });
  for (const item of items) {
    const fullPath = path.join(dir, item.name);
    const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');

    // Exclude any AI Studio folder/files from shipped KaiOS app
    if (
      item.name.toLowerCase() === 'aistudio' ||
      relPath.split('/').some((seg) => seg.toLowerCase() === 'aistudio')
    ) {
      continue;
    }

    if (item.isDirectory()) {
      collectFiles(fullPath, baseDir, out);
    } else if (item.isFile()) {
      out.push({
        name: relPath,
        data: fs.readFileSync(fullPath),
      });
    }
  }
  return out;
}

if (!fs.existsSync(DIST_DIR)) {
  console.error('dist/ directory not found. Run vite build first.');
  process.exit(1);
}

const appFiles = collectFiles(DIST_DIR, DIST_DIR);
const requiredAssets = ['sprites/trophy.png', 'sprites/toy_ball.png', 'manifest.webapp', 'index.html'];
for (const req of requiredAssets) {
  if (!appFiles.some((f) => f.name === req)) {
    console.error(`Missing required KaiOS asset in dist/: ${req}`);
    process.exit(1);
  }
}
const applicationZip = buildZipBuffer(appFiles);

const metadataJson = Buffer.from(
  JSON.stringify({
    version: 1,
    manifestURL: `app://${APP_ID}/manifest.webapp`,
  }) + '\n',
  'utf8'
);

const updateWebapp = Buffer.alloc(0);

const omniSdPackage = buildZipBuffer([
  { name: 'application.zip', data: applicationZip, compress: false },
  { name: 'update.webapp', data: updateWebapp, compress: false },
  { name: 'metadata.json', data: metadataJson, compress: true },
]);

fs.mkdirSync(RELEASE_DIR, { recursive: true });
fs.writeFileSync(OUTPUT_ZIP, omniSdPackage);

console.log(
  `Packaged OmniSD KaiOS release -> ${path.relative(ROOT_DIR, OUTPUT_ZIP)} (${(
    omniSdPackage.length / 1024
  ).toFixed(1)} KB, ${appFiles.length} app files)`
);
