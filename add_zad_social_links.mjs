import fs from 'node:fs';
import path from 'node:path';

const filename = process.argv[2] || 'index.html';
const filePath = path.resolve(filename);
if (!fs.existsSync(filePath)) {
  console.error(`File not found: ${filePath}`);
  process.exit(1);
}
const original = fs.readFileSync(filePath, 'utf8');
const target = `<a href="https://youtube.com/channel/UC5dMzTXCU61UrYrrc9ol8UA" class="social-icon" target="_blank">`;
const instagram = `    <a href="https://www.instagram.com/zadelmarefa/" class="social-icon" target="_blank" rel="noopener noreferrer" aria-label="إنستجرام زاد المعرفة" title="إنستجرام زاد المعرفة">\n        <i class="fab fa-instagram" aria-hidden="true"></i>\n    </a>`;
const tiktok = `    <a href="https://www.tiktok.com/@zadelmarefa" class="social-icon" target="_blank" rel="noopener noreferrer" aria-label="تيك توك زاد المعرفة" title="تيك توك زاد المعرفة">\n        <i class="fab fa-tiktok" aria-hidden="true"></i>\n    </a>`;
if (!original.includes(target)) {
  console.error('Could not find the verified YouTube social link in index.html. No changes made.');
  process.exit(2);
}
let next = original;
const add = [
  !next.includes('https://www.instagram.com/zadelmarefa/') ? instagram : '',
  !next.includes('https://www.tiktok.com/@zadelmarefa') ? tiktok : '',
].filter(Boolean).join('\n');
if (add) {
  const section = /(<a href="https:\/\/youtube\.com\/channel\/UC5dMzTXCU61UrYrrc9ol8UA" class="social-icon" target="_blank">\s*<i class="fab fa-youtube"><\/i>\s*<\/a>)/;
  if (!section.test(next)) {
    console.error('The YouTube footer markup has changed. No changes made.');
    process.exit(3);
  }
  next = next.replace(section, `$1\n${add}`);
  const backup = `${filePath}.backup-before-social-links`;
  fs.copyFileSync(filePath, backup);
  fs.writeFileSync(filePath, next, 'utf8');
  console.log(`Updated ${filePath}`);
  console.log(`Backup: ${backup}`);
} else {
  console.log('Both social links already present. No changes needed.');
}
if (!next.includes('https://www.instagram.com/zadelmarefa/') || !next.includes('https://www.tiktok.com/@zadelmarefa')) {
  throw new Error('Validation failed.');
}
console.log('Verified Instagram and TikTok links.');
