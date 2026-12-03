import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

// Run from the canonical project root. No network access or deployment.
const root = process.cwd();
const bookingJs = 'sections/booking/booking.js';
const registerJs = 'login/register.js';
const bookingHtml = 'sections/booking/index.html';
const registerHtml = 'login/register.html';
const loginJs = 'login/login.js';
const targets = [bookingJs, registerJs, bookingHtml, registerHtml];
const version = '20261203-booking-return1';
const marker = '// ZAD booking return: save the destination only when the visitor chooses login.';
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
function replaceOnce(source, before, after, label) {
  if (source.split(before).length !== 2) throw new Error(`Expected exactly one matching anchor in ${label}; no changes made.`);
  return source.replace(before, () => after);
}
function scriptVersion(source, filename, label) {
  const re = new RegExp('(src=["\\\'](?:\\./)?' + filename.replace('.', '\\.') + ')(?:\\?[^"\\\']*)?(["\\\'])', 'g');
  const matches = [...source.matchAll(re)];
  if (matches.length !== 1) throw new Error(`Cannot identify script tag in ${label}; no changes made.`);
  return source.replace(re, (_match, prefix, quote) => `${prefix}?v=${version}${quote}`);
}
function syntaxCheck(source, label) {
  const result = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: source, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`Syntax check failed for ${label}: ${result.stderr || result.error || 'unknown error'}`);
}
const bookingReturnCode = `
${marker}
login.addEventListener('click', () => {
  try {
    sessionStorage.setItem('redirectAfterLogin', location.pathname + location.search + location.hash);
  } catch (error) {
    console.warn('[Zad booking] Could not save return destination:', error);
  }
});`;
const loginAnchor = "const login = $('bookingLogin');";
const registerAnchor = String.raw`const isAllowed = /\/store\/index\.html$/i.test(destination.pathname)`;
const registerRule = String.raw`|| /\/sections\/booking\/index\.html$/i.test(destination.pathname)`;
try {
  const existing = Object.fromEntries(targets.map(rel => [rel, read(rel)]));
  const loginSource = read(loginJs);
  if (!loginSource.includes(String.raw`/\/sections\/booking\/index\.html$/i.test(original.pathname)`) ||
      !loginSource.includes("sessionStorage.getItem('redirectAfterLogin')")) {
    throw new Error('This version of login/login.js does not contain the expected safe booking return logic. No changes made.');
  }
  const booking = existing[bookingJs];
  let register = existing[registerJs];
  if (!register.includes("sessionStorage.getItem('redirectAfterLogin')") || !register.includes('destination.origin === window.location.origin && isAllowed') || !register.includes("target.startsWith('/') && !target.startsWith('//')")) {
    throw new Error('Registration redirect safety checks differ from the reviewed version. No changes made.');
  }
  const updated = {
    [bookingJs]: booking.includes(marker) ? booking : replaceOnce(booking, loginAnchor, loginAnchor + bookingReturnCode, bookingJs),
    [registerJs]: register.includes(registerRule) ? register : replaceOnce(register, registerAnchor, registerAnchor + '\n        ' + registerRule, registerJs),
    [bookingHtml]: scriptVersion(existing[bookingHtml], 'booking.js', bookingHtml),
    [registerHtml]: scriptVersion(existing[registerHtml], 'register.js', registerHtml),
  };
  for (const rel of [bookingJs, registerJs]) syntaxCheck(updated[rel], rel);
  const changed = targets.filter(rel => updated[rel] !== existing[rel]);
  if (!changed.length) {
    console.log('Booking return fix is already installed. No files changed.');
  } else {
    const backup = fs.mkdtempSync(path.join(os.tmpdir(), 'zad-booking-return-backup-'));
    for (const rel of changed) {
      const dst = path.join(backup, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(path.join(root, rel), dst);
    }
    const written = [];
    try {
      for (const rel of changed) {
        written.push(rel);
        fs.writeFileSync(path.join(root, rel), updated[rel], 'utf8');
      }
    } catch (error) {
      for (const rel of written) fs.copyFileSync(path.join(backup, rel), path.join(root, rel));
      throw error;
    }
    console.log('Installed booking return fix. JavaScript syntax checks passed.');
    console.log('Backup: ' + backup);
    console.log('Changed files:\n' + changed.join('\n'));
    console.log('Run npm run build, then npm run verify:build.');
    console.log('Review and publish only the changed source files, then test login and registration with an authorized test account.');
    console.log('No Git commit, push, deployment, Firebase changes or live booking performed.');
  }
} catch (error) {
  console.error('ERROR: ' + error.message);
  process.exitCode = 1;
}
