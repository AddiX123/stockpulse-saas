import { copyFile } from 'node:fs/promises';
import path from 'node:path';

const dist = path.resolve(process.argv[2] ?? 'dist');
await copyFile(path.join(dist, 'index.html'), path.join(dist, '404.html'));
console.log(`Wrote ${path.join(dist, '404.html')} for SPA routing.`);
