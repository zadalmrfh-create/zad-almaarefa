import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const cssPath = path.join(root, 'style.css');
const htmlPath = path.join(root, 'index.html');
if (!fs.existsSync(cssPath) || !fs.existsSync(htmlPath)) {
  console.error('Run this file in the zad-almaarefa folder containing index.html and style.css');
  process.exit(1);
}
const marker = '/* Zad header one-row desktop correction 20261204 */';
let css = fs.readFileSync(cssPath, 'utf8');
if (css.includes(marker)) {
  console.log('Already applied. No change.');
  process.exit(0);
}
if (!css.includes('#navbar.zad-readable-nav') || !css.includes('flex-wrap: wrap !important')) {
  console.error('Unexpected style.css version. Nothing changed.');
  process.exit(1);
}
const patch = `

${marker}
/* The earlier 1025-1280px rule forces the whole navigation into two rows.
   The JS-generated More menu already keeps secondary links compact. */
@media (min-width: 1025px) and (max-width: 1280px) {
  #navbar.zad-readable-nav .nav-inner {
    flex-wrap: nowrap !important;
    justify-content: space-between !important;
    gap: 6px !important;
    padding: 8px 12px !important;
  }
  #navbar.zad-readable-nav .nav-inner .nav-links {
    order: 0 !important;
    flex: 1 1 0 !important;
    min-width: 0 !important;
    justify-content: center !important;
  }
  #navbar.zad-readable-nav .nav-inner > .logo {
    margin-inline-end: 0 !important;
    flex: 0 0 auto !important;
  }
  #navbar.zad-readable-nav .nav-inner .nav-links > a.nav-link,
  #navbar.zad-readable-nav .zad-nav-more-trigger {
    font-size: 11px !important;
    padding-inline: 5px !important;
  }
}
`;
fs.writeFileSync(cssPath, css + patch, 'utf8');
console.log('Applied header one-row fix to style.css. Upload style.css to GitHub.');
