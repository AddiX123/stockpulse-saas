import { copyFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const dist = path.resolve(process.argv[2] ?? 'dist');
await copyFile(path.join(dist, 'index.html'), path.join(dist, '404.html'));

const apiBase = process.env.VITE_API_BASE ?? '';
const staticPreview = apiBase.length === 0;
await writeFile(
  path.join(dist, 'config.js'),
  `// Runtime configuration for static hosts.\nwindow.__STOCKPULSE_CONFIG__ = ${JSON.stringify({ apiBase, staticPreview })};\n`,
);
console.log(`Wrote ${path.join(dist, 'config.js')} (staticPreview: ${staticPreview}).`);
