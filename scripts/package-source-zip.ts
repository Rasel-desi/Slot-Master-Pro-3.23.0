import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import JSZip from 'jszip';
import {IVAC_MISSIONS, PAYMENT_PROVIDERS, VISA_CATEGORIES} from '../src/data/ivacCatalog.ts';
import {BUILD_APP_VERSION, formatBrandTitle} from '../src/utils/appVersion.ts';
import {
  getExtensionBackgroundJs,
  getExtensionContentJs,
  getExtensionReadmeMd,
} from '../src/utils/bundleExporter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_ZIP_PATH = path.join(ROOT_DIR, 'Slot-Master-Pro-Source-Code.zip');

const DEFAULT_RELAY_ORIGIN =
  process.env.APP_URL?.replace(/\/+$/, '') ||
  'https://ais-pre-2dbncrn7wj7ufgxnr5pyhz-984495279464.asia-southeast1.run.app';

const ROOT_FILES = [
  'index.html',
  'vite.config.ts',
  'tsconfig.json',
  'package.json',
  'bun.lock',
  'eslint.config.mjs',
  'server.ts',
  'metadata.json',
  'firebase-applet-config.json',
  'firebase-blueprint.json',
  'firestore.rules',
  '.env.example',
  '.gitignore',
  'security_spec.md',
];

const EXCLUDED_DIRS = new Set(['node_modules', '.git', '.aistudio', 'dist', 'dist-ext', 'aistudio']);

function isSensitiveOrExcludedFile(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.zip') || lower.endsWith('.map')) return true;
  if (lower === '.env' || (lower.startsWith('.env.') && lower !== '.env.example')) return true;
  if (lower.endsWith('.pem') || lower.endsWith('.key')) return true;
  return false;
}

function addDirectoryRecursive(zip: JSZip, absDir: string, zipPrefix: string) {
  if (!fs.existsSync(absDir)) return;
  const entries = fs
    .readdirSync(absDir, {withFileTypes: true})
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      addDirectoryRecursive(zip, path.join(absDir, entry.name), `${zipPrefix}/${entry.name}`);
    } else if (entry.isFile()) {
      if (isSensitiveOrExcludedFile(entry.name)) continue;
      const fullPath = path.join(absDir, entry.name);
      const relZipPath = `${zipPrefix}/${entry.name}`.replace(/^\/+/, '');
      zip.file(relZipPath, fs.readFileSync(fullPath));
    }
  }
}

async function createSourceZip() {
  const zip = new JSZip();
  const brandName = formatBrandTitle(BUILD_APP_VERSION);
  const generatedAt = new Date().toISOString();

  // 1. Add all root project files needed to build and run the extension & server
  for (const relFile of ROOT_FILES) {
    const absPath = path.join(ROOT_DIR, relFile);
    if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      zip.file(relFile, fs.readFileSync(absPath));
    }
  }

  // 2. Add complete source directories
  addDirectoryRecursive(zip, path.join(ROOT_DIR, 'src'), 'src');
  addDirectoryRecursive(zip, path.join(ROOT_DIR, 'scripts'), 'scripts');
  addDirectoryRecursive(zip, path.join(ROOT_DIR, 'public'), 'public');

  // 3. Add readable MV3 extension runtime files generated directly from current source
  const runtimeDir = 'extension-runtime';
  const manifestPath = path.join(ROOT_DIR, 'dist-ext', 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    zip.file(`${runtimeDir}/manifest.json`, fs.readFileSync(manifestPath));
  }
  const bootPath = path.join(ROOT_DIR, 'dist-ext', 'ext-boot.js');
  if (fs.existsSync(bootPath)) {
    zip.file(`${runtimeDir}/ext-boot.js`, fs.readFileSync(bootPath));
  }
  zip.file(`${runtimeDir}/background.js`, getExtensionBackgroundJs(DEFAULT_RELAY_ORIGIN));
  zip.file(`${runtimeDir}/content.js`, getExtensionContentJs());
  zip.file(`${runtimeDir}/README.md`, getExtensionReadmeMd());

  for (const sz of [16, 48, 128]) {
    const iconPath = path.join(ROOT_DIR, 'public', `icon-${sz}.png`);
    if (fs.existsSync(iconPath)) {
      zip.file(`${runtimeDir}/icons/icon-${sz}.png`, fs.readFileSync(iconPath));
    }
  }

  zip.file(`${runtimeDir}/presets/profiles.json`, '[]\n');
  zip.file(`${runtimeDir}/presets/prefs.json`, '{}\n');
  zip.file(
    `${runtimeDir}/presets/catalog.json`,
    JSON.stringify(
      {
        missions: IVAC_MISSIONS,
        visaCategories: VISA_CATEGORIES,
        paymentProviders: PAYMENT_PROVIDERS,
      },
      null,
      2
    ) + '\n'
  );
  zip.file(
    `${runtimeDir}/presets/bridge.json`,
    JSON.stringify(
      {
        relayBaseUrl: DEFAULT_RELAY_ORIGIN,
        appVersion: BUILD_APP_VERSION,
        generatedAt,
        pollIntervalMs: 2000,
      },
      null,
      2
    ) + '\n'
  );

  // 4. Add a clear build & structure README
  const readme = `# ${brandName} — Complete Extension Source Code

Generated: ${generatedAt}

## Folder Structure
- \`src/\` — Complete React + TypeScript UI, components, hooks, utilities, and styles
  - \`src/utils/bundleExporter.ts\` — Generates MV3 \`background.js\`, \`content.js\`, and \`README.md\`
  - \`src/utils/extRuntime.ts\` — Chrome Extension runtime bridge
  - \`src/utils/extUpdater.ts\` — In-extension zero-login updater logic
- \`scripts/\` — Extension build and packaging scripts (\`package-extension.ts\`, \`package-source-zip.ts\`)
- \`public/\` — Icons, PWA assets, \`pdfjs-wasm/\`, and \`pdfjs-iccs/\`
- \`extension-runtime/\` — Ready-to-inspect unminified MV3 files (\`manifest.json\`, \`background.js\`, \`content.js\`, \`ext-boot.js\`, \`icons/\`, \`presets/\`)
- \`server.ts\` — Express backend server for OTP relay and extension packaging

## Build Instructions
1. Install dependencies:
   \`\`\`bash
   npm install
   \`\`\`
2. Configure environment variables (copy \`.env.example\` to \`.env\` and fill in your values if running the backend server).
3. Build the Chrome/Brave/Edge MV3 extension:
   \`\`\`bash
   npm run build:ext
   \`\`\`
   Output: \`dist-ext/\` folder and \`Slot-Master-Pro-Extension.zip\`.
4. Load in browser:
   - Open \`chrome://extensions\` (or \`brave://extensions\`)
   - Enable **Developer mode**
   - Click **Load unpacked** and select \`dist-ext/\`

## Excluded Files (for cleanliness & safety)
- \`node_modules/\`, \`.git/\`, \`dist/\`, \`dist-ext/\`, existing \`.zip\` files, and local secret \`.env\` files.
`;
  zip.file('SOURCE_README.md', readme);

  const zipBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: {level: 6},
  });
  fs.writeFileSync(OUTPUT_ZIP_PATH, zipBuffer);

  const fileCount = Object.keys(zip.files).filter((k) => !zip.files[k].dir).length;
  console.log(
    `[source-zip] Created ${path.basename(OUTPUT_ZIP_PATH)} (${fileCount} files, ${(
      zipBuffer.length /
      (1024 * 1024)
    ).toFixed(2)} MB)`
  );
}

createSourceZip().catch((err) => {
  console.error('[source-zip] Failed:', err);
  process.exit(1);
});
