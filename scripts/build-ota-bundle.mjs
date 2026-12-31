import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const pkgPath = path.join(rootDir, 'package.json');

if (!fs.existsSync(distDir) || !fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('dist/index.html not found. Run `npm run build` first.');
  process.exit(1);
}

let version = '0.0.0';
try {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
  if (typeof pkg?.version === 'string' && pkg.version.trim()) {
    version = pkg.version.trim();
  }
} catch {
  // Keep default
}

const outDir = path.join(rootDir, 'ota-dist');
fs.mkdirSync(outDir, { recursive: true });
const outZipPath = path.join(outDir, `zabilo-ota-bundle-v${version}.zip`);
const outMetaPath = path.join(outDir, `zabilo-ota-manifest-v${version}.json`);

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, acc);
    } else if (entry.isFile()) {
      const rel = path.relative(distDir, full).split(path.sep).join('/');
      // Skip source maps, hidden files, and dev/chat attachment screenshots inside OTA bundle
      if (
        rel.endsWith('.map') ||
        rel.startsWith('.') ||
        rel.includes('/.') ||
        rel.startsWith('assets/aistudio/')
      ) {
        continue;
      }
      acc.push({ full, rel });
    }
  }
  return acc;
}

const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const files = walk(distDir).sort((a, b) => a.rel.localeCompare(b.rel));
const localParts = [];
const centralParts = [];
let offset = 0;

for (const file of files) {
  const nameBuf = Buffer.from(file.rel, 'utf8');
  const raw = fs.readFileSync(file.full);
  const crc = crc32(raw);
  const deflated = zlib.deflateRawSync(raw, { level: 9 });
  const useDeflate = deflated.length < raw.length;
  const payload = useDeflate ? deflated : raw;
  const method = useDeflate ? 8 : 0;

  const lh = Buffer.alloc(30);
  lh.writeUInt32LE(0x04034b50, 0);
  lh.writeUInt16LE(20, 4);
  lh.writeUInt16LE(0x0800, 6);
  lh.writeUInt16LE(method, 8);
  lh.writeUInt16LE(0, 10);
  lh.writeUInt16LE(0x5641, 12);
  lh.writeUInt32LE(crc, 14);
  lh.writeUInt32LE(payload.length, 18);
  lh.writeUInt32LE(raw.length, 22);
  lh.writeUInt16LE(nameBuf.length, 26);
  lh.writeUInt16LE(0, 28);
  localParts.push(lh, nameBuf, payload);

  const ch = Buffer.alloc(46);
  ch.writeUInt32LE(0x02014b50, 0);
  ch.writeUInt16LE(20, 4);
  ch.writeUInt16LE(20, 6);
  ch.writeUInt16LE(0x0800, 8);
  ch.writeUInt16LE(method, 10);
  ch.writeUInt16LE(0, 12);
  ch.writeUInt16LE(0x5641, 14);
  ch.writeUInt32LE(crc, 16);
  ch.writeUInt32LE(payload.length, 20);
  ch.writeUInt32LE(raw.length, 24);
  ch.writeUInt16LE(nameBuf.length, 28);
  ch.writeUInt16LE(0, 30);
  ch.writeUInt16LE(0, 32);
  ch.writeUInt16LE(0, 34);
  ch.writeUInt16LE(0, 36);
  ch.writeUInt32LE(0, 38);
  ch.writeUInt32LE(offset, 42);
  centralParts.push(ch, nameBuf);

  offset += lh.length + nameBuf.length + payload.length;
}

const cdBuf = Buffer.concat(centralParts);
const eocd = Buffer.alloc(22);
eocd.writeUInt32LE(0x06054b50, 0);
eocd.writeUInt16LE(0, 4);
eocd.writeUInt16LE(0, 6);
eocd.writeUInt16LE(files.length, 8);
eocd.writeUInt16LE(files.length, 10);
eocd.writeUInt32LE(cdBuf.length, 12);
eocd.writeUInt32LE(offset, 16);
eocd.writeUInt16LE(0, 20);

const zipBuf = Buffer.concat([...localParts, cdBuf, eocd]);
fs.writeFileSync(outZipPath, zipBuf);

const sha256 = crypto.createHash('sha256').update(zipBuf).digest('hex');
const meta = {
  version,
  fileName: path.basename(outZipPath),
  sizeBytes: zipBuf.length,
  entries: files.length,
  sha256,
  createdAt: new Date().toISOString(),
};
fs.writeFileSync(outMetaPath, JSON.stringify(meta, null, 2) + '\n', 'utf-8');

console.log(`OTA bundle built: ${path.relative(rootDir, outZipPath)}`);
console.log(`Entries: ${files.length} | Size: ${(zipBuf.length / 1024).toFixed(1)} KB`);
console.log(`SHA-256: ${sha256}`);
