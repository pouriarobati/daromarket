/**
 * Deterministic, transparent category/subcategory illustrations for Daromarket.
 *
 * Usage after pnpm install:
 *   node scripts/media/generate-taxonomy-artwork.mjs --out .local/taxonomy-art
 * In a detached Windows worktree use DARO_IMAGE_DEPENDENCY_ROOT to point to
 * an installed checkout; assets are still written under the chosen --out.
 *
 * No account credentials or production systems are accessed by this script.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const deps = process.env.DARO_IMAGE_DEPENDENCY_ROOT || repo;
const admin = createRequire(path.join(deps, 'apps/admin/package.json'));
const api = createRequire(path.join(deps, 'apps/api/package.json'));
const React = admin('react');
const { renderToStaticMarkup } = admin('react-dom/server');
const lucide = admin('lucide-react');
const sharp = api('sharp');

// Keep a distinct, recognizable silhouette per item; avoid product-packaging imagery.
export const artwork = [
  ['مکمل بدنسازی', 'Dumbbell', 'bodybuilding'],
  ['بهداشتی', 'Bath', 'hygiene'],
  ['آرایشی', 'Paintbrush', 'beauty'],
  ['مادر و کودک', 'Baby', 'mother-baby'],
  ['تجهیزات پزشکی', 'Stethoscope', 'medical-equipment'],
  ['مکمل ها', 'Pill', 'supplements'],
  ['مکمل های ورزشی', 'BicepsFlexed', 'sport-supplements'],
  ['مکمل های عمومی', 'HeartPulse', 'general-supplements'],
  ['مکمل های بانوان', 'Venus', 'womens-supplements'],
  ['مکمل های آقایان', 'Mars', 'mens-supplements'],
  ['مکمل های سالمندان', 'Accessibility', 'elderly-supplements'],
  ['مکمل های کودکان', 'ToyBrick', 'childrens-supplements'],
  ['مکمل های رژیمی و غذایی', 'Scale', 'dietary-supplements'],
  ['محصولات جنسی', 'HeartHandshake', 'sexual-health'],
  ['مراقبت از پوست و مو', 'Sparkles', 'skin-hair-care'],
  ['مراقبت از مو', 'Scissors', 'hair-care'],
  ['آمینو اسیدها', 'Atom', 'amino-acids'],
  ['مکمل کاهش وزن ورزشی', 'Flame', 'sport-weight-loss'],
  ['پروتئین (Protein)', 'Egg', 'protein'],
  ['کراتین (Creatine)', 'Zap', 'creatine'],
  ['افزایش حجم و وزن', 'TrendingUp', 'weight-gain'],
  ['پروتئین وی (Whey Protein)', 'Milk', 'whey-protein'],
  ['گینر (Gainer)', 'GlassWater', 'gainer'],
  ['ال کارنیتین (L-Carnitine)', 'Activity', 'l-carnitine'],
  ['بی سی ای ای (BCAA)', 'Network', 'bcaa'],
];

const accents = [
  ['#E4F4EB', '#126D50'],
  ['#E4F6F5', '#16766E'],
  ['#F2E9F5', '#83548E'],
  ['#FBECE9', '#AF6555'],
  ['#E8EFFA', '#4C6C99'],
  ['#EFF1FC', '#5E649B'],
];
const options = process.argv.slice(2);
const outIndex = options.indexOf('--out');
if (outIndex < 0 || !options[outIndex + 1]) {
  throw new Error('Supply an explicit --out directory.');
}
const out = path.resolve(options[outIndex + 1]);
await fs.mkdir(out, { recursive: true });

const manifest = [];
for (const [index, [name, iconName, slug]] of artwork.entries()) {
  const Icon = lucide[iconName];
  if (typeof Icon !== 'object' && typeof Icon !== 'function')
    throw new Error('Missing Lucide icon: ' + iconName);
  const inner = renderToStaticMarkup(React.createElement(Icon))
    .replace(/^.*?<svg[^>]*>/s, '')
    .replace(/<\/svg>.*$/s, '');
  const [tint, stroke] = accents[index % accents.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <circle cx="256" cy="261" r="178" fill="${tint}" opacity=".88"/>
    <circle cx="386" cy="131" r="20" fill="${stroke}" opacity=".13"/>
    <circle cx="126" cy="387" r="11" fill="${stroke}" opacity=".22"/>
    <path d="M127 161C149 130 178 106 215 95" fill="none" stroke="${stroke}" opacity=".16" stroke-width="8" stroke-linecap="round"/>
    <g transform="translate(118 123) scale(11.5)" stroke="${stroke}" stroke-width="1.65" fill="none" stroke-linecap="round" stroke-linejoin="round">${inner}</g>
  </svg>`;
  const filename = slug + '.webp';
  await sharp(Buffer.from(svg))
    .webp({ lossless: true, effort: 6 })
    .toFile(path.join(out, filename));
  manifest.push({ name, iconName, slug, filename, contentType: 'image/webp' });
}
await fs.writeFile(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Generated ${manifest.length} transparent, 512px illustrations in ${out}`);
