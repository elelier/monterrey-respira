// Valida que el build publique robots.txt y sitemap.xml como archivos estáticos.
// Uso: npm run build && npm run check:static
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';

const SITE_URL = 'https://mtyrespira.elelier.com';
const distDir = resolve(process.argv[2] ?? 'dist');
const errors = [];

function read(file) {
  const path = resolve(distDir, file);
  if (!existsSync(path)) {
    errors.push(`Falta ${path}. ¿Corriste npm run build? ¿El archivo está en public/?`);
    return null;
  }
  return readFileSync(path, 'utf8');
}

const robots = read('robots.txt');
if (robots !== null) {
  if (/<html|<!doctype/i.test(robots)) errors.push('robots.txt contiene HTML.');
  if (!/^User-agent:\s*\*$/m.test(robots)) errors.push('robots.txt no declara "User-agent: *".');
  if (!robots.split('\n').includes(`Sitemap: ${SITE_URL}/sitemap.xml`)) {
    errors.push(`robots.txt no apunta a ${SITE_URL}/sitemap.xml en texto plano.`);
  }
}

const sitemap = read('sitemap.xml');
if (sitemap !== null) {
  const { DOMParser } = new JSDOM().window;
  const doc = new DOMParser().parseFromString(sitemap, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    errors.push('sitemap.xml no es XML válido.');
  } else {
    const root = doc.documentElement;
    if (root.localName !== 'urlset' || root.namespaceURI !== 'http://www.sitemaps.org/schemas/sitemap/0.9') {
      errors.push('sitemap.xml debe tener <urlset> con el namespace de sitemaps.org.');
    }
    const locs = [...doc.getElementsByTagName('loc')].map((n) => n.textContent.trim());
    if (locs.length === 0) errors.push('sitemap.xml no tiene ninguna <loc>.');
    for (const loc of locs) {
      if (!loc.startsWith(`${SITE_URL}/`)) errors.push(`URL fuera del dominio canónico: ${loc}`);
    }
    if (!locs.includes(`${SITE_URL}/`)) errors.push('sitemap.xml no incluye la portada.');
  }
}

if (errors.length > 0) {
  console.error('check-static-seo: falló');
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`check-static-seo: OK (${distDir}/robots.txt y sitemap.xml)`);
