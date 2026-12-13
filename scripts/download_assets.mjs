#!/usr/bin/env node
/**
 * Juice Lab & Smoothie Express — Zero-Sign-In CC0 3D Asset Downloader
 * -------------------------------------------------------------------
 * Zero external npm dependencies (uses Node.js 18+ built-in fetch & fs/promises).
 *
 * Downloads:
 *   1. Poly Haven CC0 HDRIs (1K .hdr) via https://api.polyhaven.com/files/<slug>
 *   2. Poly Haven CC0 3D Models (1K .gltf + .bin + PBR textures)
 *   3. Kenney.nl CC0 Asset Packs (food-kit, car-kit, city-kit-roads, nature-kit)
 *      with automatic ZIP extraction (cross-platform: Windows, macOS, Linux).
 *   4. Writes assets/juice_lab/manifest.json with local paths, CDN URLs &
 *      direct links for Quaternius + Poly Pizza packs.
 *
 * Usage:
 *   node scripts/download_assets.mjs
 *   npm run download-assets
 *   node scripts/download_assets.mjs --force        # re-download existing files
 *   node scripts/download_assets.mjs --skip-extract # keep Kenney ZIPs only
 */

import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_ROOT = path.join(ROOT_DIR, 'assets', 'juice_lab');

const ARGS = new Set(process.argv.slice(2));
const FORCE = ARGS.has('--force');
const SKIP_EXTRACT = ARGS.has('--skip-extract');

const USER_AGENT =
  'JuiceLabAssetDownloader/1.0 (+https://github.com/waghmodedevidas121-cloud/hotbox-zero-brake-courier)';

// ── Verified Zero-Sign-In CC0 Catalog ────────────────────────────────────────
const POLYHAVEN_HDRIS = [
  { slug: 'citrus_orchard_puresky', res: '1k', role: 'orchard_daylight_sky' },
  { slug: 'kloofendal_48d_partly_cloudy_puresky', res: '1k', role: 'city_daylight_sky' },
  { slug: 'kloppenheim_02_puresky', res: '1k', role: 'golden_hour_sky' },
];

const POLYHAVEN_MODELS = [
  { slug: 'wooden_bowl_01', res: '1k', role: 'fruit_display_bowl' },
  { slug: 'wooden_picnic_table', res: '1k', role: 'outdoor_cafe_seating' },
  { slug: 'WoodenTable_01', res: '1k', role: 'prep_counter_table' },
  { slug: 'CoffeeTable_01', res: '1k', role: 'lounge_table' },
];

const KENNEY_PACKS = [
  {
    slug: 'food-kit',
    pageUrl: 'https://kenney.nl/assets/food-kit',
    role: 'fruits_drinks_cups_food_props',
    fallbackZip: null,
  },
  {
    slug: 'car-kit',
    pageUrl: 'https://kenney.nl/assets/car-kit',
    role: 'smoothie_van_and_traffic_vehicles',
    fallbackZip:
      'https://kenney.nl/media/pages/assets/car-kit/1a312ec241-1775131960/kenney_car-kit.zip',
  },
  {
    slug: 'city-kit-roads',
    pageUrl: 'https://kenney.nl/assets/city-kit-roads',
    role: 'modular_city_roads_intersections',
    fallbackZip: null,
  },
  {
    slug: 'nature-kit',
    pageUrl: 'https://kenney.nl/assets/nature-kit',
    role: 'orchard_trees_bushes_rocks',
    fallbackZip: null,
  },
];

const MANUAL_BONUS_PACKS = [
  {
    source: 'Quaternius (CC0)',
    name: 'Universal Animation Library (120+ Humanoid Animations)',
    url: 'https://quaternius.com/packs/universalanimationlibrary.html',
    note: 'Idle, walk, run, carry-box, serve, wave animations for player & hired staff',
  },
  {
    source: 'Quaternius (CC0)',
    name: 'Downtown City MegaKit (300+ Modular City Pieces)',
    url: 'https://quaternius.com/packs/downtowncitymegakit.html',
    note: 'Shopfronts, streetlights, benches, cafe props',
  },
  {
    source: 'Quaternius (CC0)',
    name: 'Quaternius Full Library (Universal Base Characters & Stylized Nature)',
    url: 'https://quaternius.com/',
    note: 'Zero sign-in direct downloads for rigged characters & stylized trees',
  },
  {
    source: 'Poly Pizza (Free GLB/GLTF)',
    name: 'Low-Poly Blender / Juicer Model',
    url: 'https://poly.pizza/m/8k0dRGrWOOd',
    note: 'Countertop blender prop',
  },
  {
    source: 'Poly Pizza (Free GLB/GLTF)',
    name: 'Smoothie & Juicer Search',
    url: 'https://poly.pizza/search/smoothie',
    note: 'Direct .glb downloads for smoothie cups & fruit blenders',
  },
  {
    source: 'Poly Pizza (Free GLB/GLTF)',
    name: 'Food & Drink Category',
    url: 'https://poly.pizza/explore/Food-and-Drink',
    note: 'Tropical fruits, cups, trays, counters',
  },
];

// ── Helpers ──────────────────────────────────────────────────────────────────
async function fetchWithRetry(url, retries = 3) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        redirect: 'follow',
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    }
  }
  throw lastErr;
}

async function downloadFile(url, destPath) {
  if (!FORCE && existsSync(destPath)) {
    const stat = await fs.stat(destPath);
    if (stat.size > 0) {
      return { skipped: true, bytes: stat.size };
    }
  }
  await fs.mkdir(path.dirname(destPath), { recursive: true });
  const res = await fetchWithRetry(url);
  const buffer = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(destPath, buffer);
  return { skipped: false, bytes: buffer.length };
}

function fmtSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

async function extractZip(zipPath, targetDir) {
  await fs.mkdir(targetDir, { recursive: true });
  // Try cross-platform `tar -xf` first (built-in on Windows 10/11, macOS, and modern Linux)
  try {
    await execFileAsync('tar', ['-xf', zipPath, '-C', targetDir]);
    return { extracted: true, tool: 'tar' };
  } catch {
    // Fallback to `unzip` on Linux/macOS
    try {
      await execFileAsync('unzip', ['-o', '-q', zipPath, '-d', targetDir]);
      return { extracted: true, tool: 'unzip' };
    } catch {
      // Fallback to PowerShell Expand-Archive on Windows
      if (process.platform === 'win32') {
        try {
          await execFileAsync('powershell', [
            '-NoProfile',
            '-Command',
            `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${targetDir.replace(/'/g, "''")}' -Force`,
          ]);
          return { extracted: true, tool: 'powershell' };
        } catch (err) {
          return { extracted: false, error: err.message };
        }
      }
      return { extracted: false, error: 'Neither tar nor unzip is available on PATH.' };
    }
  }
}

// ── 1. Poly Haven HDRIs ──────────────────────────────────────────────────────
async function downloadPolyHavenHdris(manifest) {
  console.log('\n[1/3] Downloading Poly Haven CC0 HDRIs (Zero Sign-In)...');
  for (const item of POLYHAVEN_HDRIS) {
    try {
      const apiUrl = `https://api.polyhaven.com/files/${item.slug}`;
      const data = await (await fetchWithRetry(apiUrl)).json();
      const hdrNode = data?.hdri?.[item.res]?.hdr;
      if (!hdrNode?.url) {
        throw new Error(`No ${item.res} HDR entry found in Poly Haven API`);
      }

      const fileName = `${item.slug}_${item.res}.hdr`;
      const destPath = path.join(OUT_ROOT, 'polyhaven', 'hdri', fileName);
      const res = await downloadFile(hdrNode.url, destPath);
      const relPath = path.relative(ROOT_DIR, destPath).replace(/\\/g, '/');

      manifest.polyhaven.hdri.push({
        slug: item.slug,
        role: item.role,
        resolution: item.res,
        localPath: relPath,
        cdnUrl: hdrNode.url,
        bytes: res.bytes,
        license: 'CC0',
      });
      console.log(
        `  ✓ ${fileName} (${fmtSize(res.bytes)})${res.skipped ? ' [cached]' : ''}`
      );
    } catch (err) {
      console.error(`  ✗ HDRI ${item.slug}: ${err.message}`);
      manifest.errors.push({ source: 'polyhaven_hdri', slug: item.slug, error: err.message });
    }
  }
}

// ── 2. Poly Haven 3D Models (GLTF + Textures) ────────────────────────────────
async function downloadPolyHavenModels(manifest) {
  console.log('\n[2/3] Downloading Poly Haven CC0 3D Models (GLTF + PBR Textures)...');
  for (const item of POLYHAVEN_MODELS) {
    try {
      const apiUrl = `https://api.polyhaven.com/files/${item.slug}`;
      const data = await (await fetchWithRetry(apiUrl)).json();
      const gltfNode = data?.gltf?.[item.res]?.gltf;
      if (!gltfNode?.url) {
        throw new Error(`No ${item.res} glTF entry found in Poly Haven API`);
      }

      const modelDir = path.join(OUT_ROOT, 'polyhaven', 'models', item.slug);
      const gltfFilename = path.basename(new URL(gltfNode.url).pathname);
      const gltfDest = path.join(modelDir, gltfFilename);

      let totalBytes = 0;
      const mainRes = await downloadFile(gltfNode.url, gltfDest);
      totalBytes += mainRes.bytes;

      const includes = gltfNode.include || {};
      const includeEntries = Object.entries(includes);
      for (const [relFile, info] of includeEntries) {
        if (!info?.url) continue;
        const incDest = path.join(modelDir, relFile);
        const incRes = await downloadFile(info.url, incDest);
        totalBytes += incRes.bytes;
      }

      const relGltfPath = path.relative(ROOT_DIR, gltfDest).replace(/\\/g, '/');
      manifest.polyhaven.models.push({
        slug: item.slug,
        role: item.role,
        resolution: item.res,
        localPath: relGltfPath,
        cdnUrl: gltfNode.url,
        includedFiles: includeEntries.length,
        totalBytes,
        license: 'CC0',
      });
      console.log(
        `  ✓ ${item.slug} (${includeEntries.length + 1} files, ${fmtSize(totalBytes)})`
      );
    } catch (err) {
      console.error(`  ✗ Model ${item.slug}: ${err.message}`);
      manifest.errors.push({ source: 'polyhaven_model', slug: item.slug, error: err.message });
    }
  }
}

// ── 3. Kenney.nl CC0 Asset Packs ─────────────────────────────────────────────
async function resolveKenneyZipUrl(pack) {
  try {
    const html = await (await fetchWithRetry(pack.pageUrl)).text();
    const match = html.match(/https:\/\/kenney\.nl\/media\/pages\/assets\/[^"'\s]+\.zip/i);
    if (match) return match[0];
  } catch (err) {
    if (pack.fallbackZip) return pack.fallbackZip;
    throw err;
  }
  if (pack.fallbackZip) return pack.fallbackZip;
  throw new Error(`Could not locate direct .zip link on ${pack.pageUrl}`);
}

async function downloadKenneyPacks(manifest) {
  console.log('\n[3/3] Downloading Kenney.nl CC0 Asset Packs (Zero Sign-In)...');
  for (const pack of KENNEY_PACKS) {
    try {
      const zipUrl = await resolveKenneyZipUrl(pack);
      const zipDest = path.join(OUT_ROOT, 'kenney', `${pack.slug}.zip`);
      const res = await downloadFile(zipUrl, zipDest);

      const extractDir = path.join(OUT_ROOT, 'kenney', pack.slug);
      let extractInfo = { extracted: false, skipped: SKIP_EXTRACT };
      if (!SKIP_EXTRACT) {
        extractInfo = await extractZip(zipDest, extractDir);
      }

      const relZip = path.relative(ROOT_DIR, zipDest).replace(/\\/g, '/');
      const relDir = path.relative(ROOT_DIR, extractDir).replace(/\\/g, '/');

      manifest.kenney.push({
        slug: pack.slug,
        role: pack.role,
        pageUrl: pack.pageUrl,
        zipUrl,
        localZip: relZip,
        extractedDir: extractInfo.extracted ? relDir : null,
        bytes: res.bytes,
        license: 'CC0',
      });

      const extractTag = SKIP_EXTRACT
        ? ' [zip only]'
        : extractInfo.extracted
          ? ` [extracted via ${extractInfo.tool}]`
          : ` [extract skipped: ${extractInfo.error}]`;

      console.log(
        `  ✓ kenney_${pack.slug}.zip (${fmtSize(res.bytes)})${res.skipped ? ' [cached]' : ''}${extractTag}`
      );
    } catch (err) {
      console.error(`  ✗ Kenney ${pack.slug}: ${err.message}`);
      manifest.errors.push({ source: 'kenney', slug: pack.slug, error: err.message });
    }
  }
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log('==============================================================');
  console.log(' Juice Lab & Smoothie Express — Zero-Sign-In CC0 Asset Setup  ');
  console.log('==============================================================');
  await fs.mkdir(OUT_ROOT, { recursive: true });

  const manifest = {
    generatedAt: new Date().toISOString(),
    project: 'Juice Lab & Smoothie Express 3D',
    polyhaven: { hdri: [], models: [] },
    kenney: [],
    manualBonusPacks: MANUAL_BONUS_PACKS,
    errors: [],
  };

  await downloadPolyHavenHdris(manifest);
  await downloadPolyHavenModels(manifest);
  await downloadKenneyPacks(manifest);

  const manifestPath = path.join(OUT_ROOT, 'manifest.json');
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

  console.log('\n==============================================================');
  console.log(` Manifest saved -> ${path.relative(ROOT_DIR, manifestPath).replace(/\\/g, '/')}`);
  console.log(
    ` Summary: ${manifest.polyhaven.hdri.length} HDRIs | ${manifest.polyhaven.models.length} Poly Haven 3D Models | ${manifest.kenney.length} Kenney Packs | ${manifest.errors.length} Errors`
  );
  if (manifest.errors.length > 0) {
    console.log(' Re-run `npm run download-assets` to retry any failed items.');
  }
  console.log('==============================================================\n');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
