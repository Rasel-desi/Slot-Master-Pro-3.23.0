import crypto from 'crypto';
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
const DIST_EXT_DIR = path.join(ROOT_DIR, 'dist-ext');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const OUTPUT_ZIP_PATH = path.join(ROOT_DIR, 'Slot-Master-Pro-Extension.zip');

const DEFAULT_RELAY_ORIGIN =
  process.env.APP_URL?.replace(/\/+$/, '') ||
  'https://ais-pre-2dbncrn7wj7ufgxnr5pyhz-984495279464.asia-southeast1.run.app';
// Point directly to the public zero-login origin so in-extension updates never require Web Portal sign-in
const DEFAULT_UPDATE_ORIGIN = DEFAULT_RELAY_ORIGIN;

const PORTAL_MATCHES = [
  'https://appointment.ivacbd.com/*',
  'https://payment.ivacbd.com/*',
  'https://bka.sh/*',
  'https://*.bka.sh/*',
  'https://bkash.com/*',
  'https://*.bkash.com/*',
  'https://mynagad.com/*',
  'https://*.mynagad.com/*',
  'https://nagad.com.bd/*',
  'https://*.nagad.com.bd/*',
  'https://sslcommerz.com/*',
  'https://*.sslcommerz.com/*',
  'https://shurjopay.com/*',
  'https://*.shurjopay.com/*',
  'https://shurjopay.com.bd/*',
  'https://*.shurjopay.com.bd/*',
  'https://aamarpay.com/*',
  'https://*.aamarpay.com/*',
  'https://portwallet.com/*',
  'https://*.portwallet.com/*',
  'https://upaybd.com/*',
  'https://*.upaybd.com/*',
  'https://dutchbanglabank.com/*',
  'https://*.dutchbanglabank.com/*',
];

function addDirectoryToZip(zip: JSZip, currentDir: string, baseDir: string) {
  const entries = fs.readdirSync(currentDir, {withFileTypes: true});
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    const relPath = path.relative(baseDir, fullPath).split(path.sep).join('/');
    if (entry.isDirectory()) {
      addDirectoryToZip(zip, fullPath, baseDir);
    } else if (entry.isFile()) {
      zip.file(relPath, fs.readFileSync(fullPath));
    }
  }
}

async function packageExtension() {
  const indexHtmlPath = path.join(DIST_EXT_DIR, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error(
      `Missing ${indexHtmlPath}. Run "BUILD_TARGET=extension vite build" before packaging.`
    );
  }

  // Remove any workspace screenshot folder if copied from public/assets/aistudio
  const aistudioAssetsDir = path.join(DIST_EXT_DIR, 'assets', 'aistudio');
  if (fs.existsSync(aistudioAssetsDir)) {
    fs.rmSync(aistudioAssetsDir, {recursive: true, force: true});
  }

  const builtAt = new Date().toISOString();
  const shortHash = crypto
    .createHash('sha1')
    .update(`${BUILD_APP_VERSION}|${builtAt}`)
    .digest('hex')
    .slice(0, 8);
  const buildRev = 1000 + (parseInt(shortHash.slice(0, 4), 16) % 59000);
  const manifestVersion = `${BUILD_APP_VERSION}.${buildRev}`;
  const buildId = `${manifestVersion}-${shortHash.slice(0, 4)}`;
  const brandName = formatBrandTitle(BUILD_APP_VERSION);

  const hostPermissions = Array.from(
    new Set([
      ...PORTAL_MATCHES,
      'https://*.run.app/*',
      'https://api.telegram.org/*',
      'https://discord.com/*',
      'https://firestore.googleapis.com/*',
      'https://identitytoolkit.googleapis.com/*',
      'https://securetoken.googleapis.com/*',
      `${DEFAULT_RELAY_ORIGIN}/*`,
      `${DEFAULT_UPDATE_ORIGIN}/*`,
    ])
  );

  // 1. Write Chrome / Brave MV3 manifest.json inside dist-ext/
  const manifest = {
    manifest_version: 3,
    name: brandName,
    version: manifestVersion,
    version_name: buildId,
    author: 'মোঃ মনিরুজ্জামান রাসেল (017rasel@gmail.com | WhatsApp: 01740610375)',
    description: `${brandName} — Indian Visa appointment assistant, analytics dashboard, multi-profile webfile PDF uploader, encrypted payment vault, payment slip generator, and Android OTP bridge.`,
    permissions: [
      'storage',
      'unlimitedStorage',
      'alarms',
      'notifications',
      'downloads',
      'cookies',
      'tabs',
      'activeTab',
      'scripting',
      'sidePanel',
    ],
    host_permissions: hostPermissions,
    icons: {
      '16': 'icons/icon-16.png',
      '48': 'icons/icon-48.png',
      '128': 'icons/icon-128.png',
    },
    action: {
      default_title: brandName,
      default_icon: {
        '16': 'icons/icon-16.png',
        '48': 'icons/icon-48.png',
        '128': 'icons/icon-128.png',
      },
    },
    side_panel: {
      default_path: 'popup.html?mode=sidepanel',
    },
    options_page: 'popup.html?mode=tab',
    background: {
      service_worker: 'background.js',
    },
    content_scripts: [
      {
        matches: PORTAL_MATCHES,
        js: ['content.js'],
        run_at: 'document_idle',
        all_frames: true,
      },
    ],
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
    },
    web_accessible_resources: [
      {
        resources: ['assets/*', 'icons/*', 'presets/*', 'pdfjs-wasm/*', 'pdfjs-iccs/*'],
        matches: PORTAL_MATCHES,
      },
    ],
  };

  fs.writeFileSync(
    path.join(DIST_EXT_DIR, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf-8'
  );

  // 2. Write CSP-compliant popup.html & ext-boot.js
  const compiledHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
  const extPopupHtml = compiledHtml
    .replace(/<link[^>]+fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*/gi, '')
    .replace(
      '</head>',
      `    <script src="./ext-boot.js?v=${encodeURIComponent(buildId)}"></script>\n  </head>`
    );
  fs.writeFileSync(path.join(DIST_EXT_DIR, 'popup.html'), extPopupHtml, 'utf-8');

  const extBootJs =
    `window.__SLOT_MASTER_IS_EXT__ = true;\n` +
    `window.__SLOT_MASTER_API_BASE__ = ${JSON.stringify(DEFAULT_RELAY_ORIGIN)};\n` +
    `window.__SLOT_MASTER_UPDATE_ORIGIN__ = ${JSON.stringify(DEFAULT_UPDATE_ORIGIN)};\n` +
    `window.__SLOT_MASTER_BUILD_ID__ = ${JSON.stringify(buildId)};\n` +
    `window.__SLOT_MASTER_MANIFEST_VERSION__ = ${JSON.stringify(manifestVersion)};\n` +
    `window.__SLOT_MASTER_BUILT_AT__ = ${JSON.stringify(builtAt)};\n` +
    `(function(){try{document.documentElement.classList.add('ext-mode');var p=new URLSearchParams(location.search).get('mode');` +
    `if(p!=='window'&&p!=='tab'&&p!=='sidepanel'){document.documentElement.classList.add('ext-popup-mode');}` +
    `var raw=localStorage.getItem('ivac_pro_prefs_v1');` +
    `if(raw){var pr=JSON.parse(raw);if(pr&&pr.theme==='light'){document.documentElement.classList.remove('dark');}}` +
    `}catch(e){}})();\n`;
  fs.writeFileSync(path.join(DIST_EXT_DIR, 'ext-boot.js'), extBootJs, 'utf-8');

  // 3. Copy crisp PNG extension icons under dist-ext/icons/
  const iconsDir = path.join(DIST_EXT_DIR, 'icons');
  fs.mkdirSync(iconsDir, {recursive: true});
  for (const sz of [16, 48, 128]) {
    const srcIcon = path.join(PUBLIC_DIR, `icon-${sz}.png`);
    if (fs.existsSync(srcIcon)) {
      fs.copyFileSync(srcIcon, path.join(iconsDir, `icon-${sz}.png`));
    }
  }

  // 4. Write presets/
  const presetsDir = path.join(DIST_EXT_DIR, 'presets');
  fs.mkdirSync(presetsDir, {recursive: true});
  fs.writeFileSync(path.join(presetsDir, 'profiles.json'), '[]\n', 'utf-8');
  fs.writeFileSync(path.join(presetsDir, 'prefs.json'), '{}\n', 'utf-8');
  fs.writeFileSync(
    path.join(presetsDir, 'catalog.json'),
    JSON.stringify(
      {
        missions: IVAC_MISSIONS,
        visaCategories: VISA_CATEGORIES,
        paymentProviders: PAYMENT_PROVIDERS,
      },
      null,
      2
    ) + '\n',
    'utf-8'
  );
  fs.writeFileSync(
    path.join(presetsDir, 'bridge.json'),
    JSON.stringify(
      {
        relayBaseUrl: DEFAULT_RELAY_ORIGIN,
        buildId,
        builtAt,
        defaultPairingCode: '',
        pollIntervalMs: 2000,
        profilePairingCodes: {},
      },
      null,
      2
    ) + '\n',
    'utf-8'
  );

  // 5. Write MV3 service worker (background.js), content script (content.js), and README.md
  fs.writeFileSync(
    path.join(DIST_EXT_DIR, 'background.js'),
    getExtensionBackgroundJs(DEFAULT_RELAY_ORIGIN),
    'utf-8'
  );
  fs.writeFileSync(path.join(DIST_EXT_DIR, 'content.js'), getExtensionContentJs(), 'utf-8');
  fs.writeFileSync(path.join(DIST_EXT_DIR, 'README.md'), getExtensionReadmeMd(), 'utf-8');

  // 6. Verify required entry files exist
  const requiredFiles = [
    'manifest.json',
    'popup.html',
    'index.html',
    'ext-boot.js',
    'background.js',
    'content.js',
    'icons/icon-16.png',
    'icons/icon-48.png',
    'icons/icon-128.png',
  ];
  for (const rel of requiredFiles) {
    if (!fs.existsSync(path.join(DIST_EXT_DIR, rel))) {
      throw new Error(`Missing required extension file in dist-ext: ${rel}`);
    }
  }

  const entryScriptMatch = extPopupHtml.match(/src=["']\.\/(assets\/[^"']+\.js)["']/i);
  if (!entryScriptMatch || !fs.existsSync(path.join(DIST_EXT_DIR, entryScriptMatch[1]))) {
    throw new Error('Compiled entry JS asset referenced in popup.html was not found in dist-ext.');
  }

  // 7. Package complete dist-ext/ folder into Slot-Master-Pro-Extension.zip
  const zip = new JSZip();
  addDirectoryToZip(zip, DIST_EXT_DIR, DIST_EXT_DIR);
  const zipBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: {level: 6},
  });
  fs.writeFileSync(OUTPUT_ZIP_PATH, zipBuffer);

  const zipEntryCount = Object.keys(zip.files).filter((k) => !zip.files[k].dir).length;
  console.log(
    `[build:ext] Packaged ${brandName} (${buildId}) into dist-ext/ and Slot-Master-Pro-Extension.zip (${zipEntryCount} files, ${(zipBuffer.length / (1024 * 1024)).toFixed(2)} MB)`
  );
}

packageExtension().catch((err) => {
  console.error('[build:ext] Packaging failed:', err);
  process.exit(1);
});
