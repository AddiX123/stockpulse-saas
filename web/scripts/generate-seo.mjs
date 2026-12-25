import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const baseUrl = (process.env.SITE_URL ?? 'https://stockpulse.app').replace(/\/$/, '');
const lastmod = new Date().toISOString().slice(0, 10);

const routes = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/pricing', changefreq: 'weekly', priority: '0.9' },
  { path: '/login', changefreq: 'monthly', priority: '0.4' },
  { path: '/signup', changefreq: 'monthly', priority: '0.5' },
];

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes
  .map(
    (route) => `  <url>
    <loc>${baseUrl}${route.path}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>
  </url>`,
  )
  .join('\n')}
</urlset>
`;

const robots = `User-agent: *
Allow: /
Disallow: /dashboard
Disallow: /products
Disallow: /suppliers
Disallow: /api

Sitemap: ${baseUrl}/sitemap.xml
`;

await mkdir('public', { recursive: true });
await writeFile(path.join('public', 'sitemap.xml'), sitemap);
await writeFile(path.join('public', 'robots.txt'), robots);

console.log(`Generated sitemap.xml (${routes.length} URLs) and robots.txt for ${baseUrl}`);
