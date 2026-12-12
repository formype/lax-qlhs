import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import JSZip from 'jszip';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const otaDir = path.join(distDir, 'ota');

if (!fs.existsSync(distDir) || !fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('Missing dist/index.html. Run "vite build" before packaging OTA bundle.');
  process.exit(1);
}

const readAppVersion = () => {
  try {
    const configPath = path.join(rootDir, 'src', 'config.js');
    if (fs.existsSync(configPath)) {
      const content = fs.readFileSync(configPath, 'utf8');
      const match = content.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
      if (match?.[1]) return match[1].trim();
    }
  } catch {
    // fallback below
  }
  const pkgPath = path.join(rootDir, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  return pkg.version || '1.0.0';
};

const addDirToZip = (zipFolder, dirPath) => {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (fullPath === otaDir) continue;
    if (entry.isDirectory()) {
      addDirToZip(zipFolder.folder(entry.name), fullPath);
    } else if (entry.isFile()) {
      zipFolder.file(entry.name, fs.readFileSync(fullPath));
    }
  }
};

const main = async () => {
  const version = readAppVersion();
  const zip = new JSZip();
  addDirToZip(zip, distDir);

  const zipBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });

  const sha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex');
  const shortHash = sha256.slice(0, 8);
  const buildId = `${version}-${shortHash}`;

  fs.mkdirSync(otaDir, { recursive: true });
  const zipOutPath = path.join(otaDir, 'bundle.zip');
  fs.writeFileSync(zipOutPath, zipBuffer);

  const manifest = {
    version,
    buildId,
    sha256,
    bundleUrl: '/ota/bundle.zip',
    sizeBytes: zipBuffer.length,
    builtAt: new Date().toISOString()
  };

  fs.writeFileSync(path.join(otaDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(
    `[build-ota] Packaged dist/ota/bundle.zip (${(zipBuffer.length / (1024 * 1024)).toFixed(2)} MB) • buildId=${buildId}`
  );
};

main().catch((err) => {
  console.error('[build-ota] Failed:', err);
  process.exit(1);
});
