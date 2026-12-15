import { cpSync, mkdirSync, writeFileSync } from 'node:fs';

const entries = [
  'index.html', 'resources.html', 'cases.html', 'showcase.html', 'wind.html', 'shoal.html',
  'app.js', 'home.js', 'cases.js', 'showcase.js', 'public',
];

mkdirSync('_site', { recursive: true });
for (const name of entries) {
  cpSync(new URL('../' + name, import.meta.url), '_site/' + name, { recursive: true });
}
writeFileSync('_site/.nojekyll', '');
