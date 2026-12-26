import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extensionDir = path.join(root, "extension");
const distDir = path.join(root, "dist");
const manifest = JSON.parse(fs.readFileSync(path.join(extensionDir, "manifest.json"), "utf8"));
const version = manifest.version;

fs.mkdirSync(distDir, { recursive: true });

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  };
}

function collectFiles(dir, relativeBase = "", options = {}) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const relative = relativeBase ? `${relativeBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (options.skipDirs && options.skipDirs.has(entry.name)) continue;
      files.push(...collectFiles(path.join(dir, entry.name), relative, options));
      continue;
    }
    if (!entry.isFile()) continue;
    if (options.skipFiles && options.skipFiles(relative)) continue;
    files.push({ absolute: path.join(dir, entry.name), relative: relative.replace(/\\/g, "/") });
  }
  return files;
}

function createZip(files, outputPath) {
  const timestamp = dosDateTime(new Date());
  const localParts = [];
  const centralParts = [];
  let localOffset = 0;

  for (const file of files) {
    const raw = fs.readFileSync(file.absolute);
    const compressed = zlib.deflateRawSync(raw, { level: 9 });
    const name = Buffer.from(file.relative, "utf8");
    const checksum = crc32(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(timestamp.time, 10);
    local.writeUInt16LE(timestamp.date, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(timestamp.time, 12);
    central.writeUInt16LE(timestamp.date, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(localOffset, 42);
    centralParts.push(central, name);

    localOffset += local.length + name.length + compressed.length;
  }

  const centralSize = centralParts.reduce((total, part) => total + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(localOffset, 16);
  end.writeUInt16LE(0, 20);

  fs.writeFileSync(outputPath, Buffer.concat([...localParts, ...centralParts, end]));
  const digest = crypto.createHash("sha256").update(fs.readFileSync(outputPath)).digest("hex");
  return { size: fs.statSync(outputPath).size, sha256: digest, entries: files.length };
}

const extensionFiles = collectFiles(extensionDir);
for (const required of ["manifest.json", "background.js", "popup/popup.html", "help.html"]) {
  if (!extensionFiles.some((file) => file.relative === required)) {
    throw new Error(`扩展包缺少必要文件：${required}`);
  }
}

const extensionZipPath = path.join(distDir, `EtsAudioDesk-v${version}.zip`);
const extensionResult = createZip(extensionFiles, extensionZipPath);

const skipDirs = new Set([
  ".git",
  ".browsers",
  ".npm-cache",
  ".test-profile",
  ".test-profile-probe",
  ".test-downloads",
  "node_modules",
  "dist"
]);
const sourceFiles = collectFiles(root, "", {
  skipDirs,
  skipFiles: (relative) =>
    /^tests\/screenshots\/e2e-failure-/.test(relative) ||
    relative === "package-lock.json" ||
    /\.log$/.test(relative)
});
const sourceZipPath = path.join(distDir, `EtsAudioDesk-source-v${version}.zip`);
const sourceResult = createZip(sourceFiles, sourceZipPath);

console.log(`扩展包：${path.relative(root, extensionZipPath)}`);
console.log(`  文件数 ${extensionResult.entries} · ${(extensionResult.size / 1024).toFixed(1)} KB`);
console.log(`  SHA-256 ${extensionResult.sha256}`);
console.log(`源码包：${path.relative(root, sourceZipPath)}`);
console.log(`  文件数 ${sourceResult.entries} · ${(sourceResult.size / 1024).toFixed(1)} KB`);
console.log(`  SHA-256 ${sourceResult.sha256}`);
