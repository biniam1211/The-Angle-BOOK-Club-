// Renders the app icon set from one SVG source. Run: npm run icons
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';

const mark = (bg: string, fg: string, pad: number) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${bg}"/>
  <g transform="translate(256 262) scale(${(512 - pad * 2) / 512}) translate(-256 -262)">
    <!-- An open book seen at an angle: two pages meeting at the spine -->
    <path d="M256 150 L256 380" stroke="${fg}" stroke-width="22" stroke-linecap="round"/>
    <path d="M256 150 C 210 128, 150 124, 112 136 L112 362 C 150 350, 210 354, 256 380" fill="none" stroke="${fg}" stroke-width="22" stroke-linejoin="round"/>
    <path d="M256 150 L400 112 L400 340 L256 380" fill="${fg}" fill-opacity="0.92" stroke="${fg}" stroke-width="22" stroke-linejoin="round"/>
  </g>
</svg>`;

mkdirSync('public/icons', { recursive: true });
const oxblood = '#8C2F39';
const paper = '#F7F3EC';

writeFileSync('public/icons/mark.svg', mark('none', oxblood, 40).replace('<rect width="512" height="512" fill="none"/>', ''));
writeFileSync('public/favicon.svg', mark(oxblood, paper, 70).replace('<rect width="512" height="512"', '<rect width="512" height="512" rx="112"'));

const jobs: [string, number, number][] = [
  ['icon-192.png', 192, 70],
  ['icon-512.png', 512, 70],
  ['maskable-512.png', 512, 130],
  ['apple-touch-icon.png', 180, 80],
];
for (const [name, size, pad] of jobs) {
  await sharp(Buffer.from(mark(oxblood, paper, pad))).resize(size, size).png().toFile(`public/icons/${name}`);
}
console.log('icons written');
