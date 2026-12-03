/** Installer for the Zad Al-Maarefa booking followup admin convenience feature.
 * Run from canonical website root: node zad_booking_followup_fix.mjs
 * No Git writes, deployment, Firebase configuration, or actual booking changes.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const htmlFile = path.join(root,'dashboard/admin/index.html');
const helperFile = path.join(root,'dashboard/admin/booking-followup-core.js');
const testFile = path.join(root,'tests/booking-followup.test.mjs');
const helperSource = "/** Read-only helpers for the existing Zad Al-Maarefa admin bookings list.\n * These functions never contact Firebase or send WhatsApp messages.\n */\nconst OPEN_STATUSES = new Map([\n  ['جديد', 0],\n  ['قيد المراجعة', 1],\n  ['تم التواصل', 2]\n]);\n\nexport function needsBookingFollowup(booking) {\n  return OPEN_STATUSES.has(String(booking?.status || 'جديد').trim());\n}\n\nfunction createdTime(value) {\n  if (typeof value?.toMillis === 'function') {\n    const ms = value.toMillis();\n    return Number.isFinite(ms) ? ms : 0;\n  }\n  if (Number.isFinite(value?.seconds)) return value.seconds * 1000;\n  return 0;\n}\n\nexport function sortBookingsForFollowup(bookings) {\n  return [...bookings].sort((a, b) => {\n    const first = OPEN_STATUSES.get(String(a?.status || 'جديد').trim()) ?? 3;\n    const second = OPEN_STATUSES.get(String(b?.status || 'جديد').trim()) ?? 3;\n    if (first !== second) return first - second;\n    // For open requests, the oldest waiting student comes first.\n    // For completed/cancelled requests, show the latest one first.\n    const aTime = createdTime(a?.createdAt), bTime = createdTime(b?.createdAt);\n    return first < 3 ? aTime - bTime : bTime - aTime;\n  });\n}\n\nexport function egyptianBookingWhatsAppNumber(rawValue) {\n  const value = String(rawValue ?? '').trim();\n  if (!/^\\+?[\\d\\s().-]{8,25}$/.test(value)) return '';\n  const digits = value.replace(/\\D/g, '');\n  if (/^01[0125]\\d{8}$/.test(digits)) return '2' + digits;\n  if (/^00201[0125]\\d{8}$/.test(digits)) return digits.slice(2);\n  if (/^201[0125]\\d{8}$/.test(digits)) return digits;\n  // International numbers require an explicit +country code.\n  if (value.startsWith('+') && /^[1-9]\\d{7,14}$/.test(digits)) return digits;\n  return '';\n}\n\nexport function bookingWhatsAppLink(booking) {\n  const number = egyptianBookingWhatsAppNumber(booking?.phone);\n  if (!number) return '';\n  const subject = String(booking?.subject || 'حصة دراسية')\n    .replace(/[\\u0000-\\u001f\\u007f]+/g, ' ').trim().slice(0, 70) || 'حصة دراسية';\n  const message = `السلام عليكم، مع حضرتك إدارة زاد المعرفة بخصوص طلب حجز ${subject}. هل يناسبك نتفق على موعد الحصة؟`;\n  // Only creates a URL. The admin must click it, then confirm sending in WhatsApp.\n  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;\n}\n";
const testSource = "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { readFileSync } from 'node:fs';\nimport { resolve } from 'node:path';\nimport {\n  needsBookingFollowup,\n  sortBookingsForFollowup,\n  egyptianBookingWhatsAppNumber,\n  bookingWhatsAppLink\n} from '../dashboard/admin/booking-followup-core.js';\n\nconst stamp = milliseconds => ({ toMillis: () => milliseconds });\nconst readPage = () => readFileSync(resolve(import.meta.dirname,'..','dashboard/admin/index.html'),'utf8');\n\ntest('only non-terminal bookings require followup', () => {\n  for (const status of ['جديد','قيد المراجعة','تم التواصل']) {\n    assert.equal(needsBookingFollowup({status}), true, status);\n  }\n  for (const status of ['تم الحجز','مكتمل','ملغي']) {\n    assert.equal(needsBookingFollowup({status}), false, status);\n  }\n  assert.equal(needsBookingFollowup({}), true, 'legacy requests without a status are new');\n});\n\ntest('urgent requests appear before completed requests, oldest new first', () => {\n  const rows = [\n    { id:'done',status:'مكتمل',createdAt:stamp(5) },\n    { id:'newer',status:'جديد',createdAt:stamp(4) },\n    { id:'contacted',status:'تم التواصل',createdAt:stamp(2) },\n    { id:'oldest',status:'جديد',createdAt:stamp(1) },\n    { id:'under-review',status:'قيد المراجعة',createdAt:stamp(3) }\n  ];\n  assert.deepEqual(sortBookingsForFollowup(rows).map(r => r.id),\n    ['oldest','newer','under-review','contacted','done']);\n  assert.equal(rows[0].id,'done','sorting does not mutate the caller input');\n});\n\ntest('Egyptian mobile numbers are normalized safely, invalid numbers have no link', () => {\n  for (const raw of ['01042239704','+20 1042239704','201042239704','00201042239704']) {\n    assert.equal(egyptianBookingWhatsAppNumber(raw),'201042239704',raw);\n  }\n  for (const raw of ['', '1234', 'javascript:1', '01042239704?x=1', '01042239704#x', '+', '01642239704']) {\n    assert.equal(egyptianBookingWhatsAppNumber(raw),'',raw);\n  }\n  assert.equal(egyptianBookingWhatsAppNumber('01542239704'),'201542239704');\n  assert.equal(egyptianBookingWhatsAppNumber('+447700900123'),'447700900123');\n});\n\ntest('WhatsApp link creates an editable draft; no request is sent', () => {\n  const url = bookingWhatsAppLink({phone:'01042239704', subject:'اللغة الإنجليزية'});\n  assert.ok(url.startsWith('https://wa.me/201042239704?text='));\n  assert.match(new URL(url).searchParams.get('text'),/زاد المعرفة/);\n  assert.match(new URL(url).searchParams.get('text'),/اللغة الإنجليزية/);\n  assert.equal(bookingWhatsAppLink({phone:'رقم غير صالح'}),'');\n});\n\ntest('current admin UI retains existing status saving and adds opt-in followup controls', () => {\n  const html = readPage();\n  for(const hook of ['bookingRows','bookingFollowupOnly','bookingFollowupSummary','updateBookingFollowupView','bookingWhatsAppLink']) {\n    assert.ok(html.includes(hook),hook);\n  }\n  assert.match(html,/booking-save-btn/);\n  assert.match(html,/bookingStatusHistory/);\n  assert.match(html,/booking-report-btn/);\n  assert.match(html,/booking-followup-core\\.js\\?v=20261203-followup1/);\n  assert.match(html,/rel=\"noopener noreferrer\"/);\n  assert.doesNotMatch(html,/autoSendWhatsApp|sendWhatsAppMessage|new Firestore/);\n});\n";
const styleSource = "<!-- ZAD_BOOKING_FOLLOWUP_V1: priority followup UI; WhatsApp opens only after admin click -->\n<style id=\"zad-booking-followup-style\">\n.booking-followup-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 14px;margin:14px 0 0;border:1px solid rgba(201,168,76,.45);border-radius:12px;background:rgba(201,168,76,.08)}\n.booking-followup-toolbar label{display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-weight:800}\n.booking-followup-toolbar input{width:18px;height:18px;accent-color:#c9a84c}\n.booking-followup-hidden{display:none!important}\n.booking-whatsapp-btn{background:#146b46!important;color:#fff!important;border-color:#146b46!important;text-decoration:none}\n.booking-whatsapp-btn:hover{filter:brightness(1.12)}\n</style>\n    ";
const toolbarSource = "        <div class=\"booking-followup-toolbar\" role=\"group\" aria-label=\"متابعة حجوزات الطلاب\">\n          <strong id=\"bookingFollowupSummary\" role=\"status\" aria-live=\"polite\">جارٍ تحميل الطلبات المفتوحة...</strong>\n          <label><input id=\"bookingFollowupOnly\" type=\"checkbox\"> إظهار الطلبات المفتوحة فقط</label>\n          <small>الطلبات المفتوحة: جديد، قيد المراجعة، تم التواصل. بعد المراسلة غيّر الحالة واضغط حفظ.</small>\n        </div>\n";
const replacements = [["import { guard } from '../dashboard.js';", "import { guard } from '../dashboard.js';\nimport { needsBookingFollowup, sortBookingsForFollowup, bookingWhatsAppLink } from './booking-followup-core.js?v=20261203-followup1';"], ["const bookingStatuses = ['جديد', 'قيد المراجعة', 'تم التواصل', 'تم الحجز', 'مكتمل', 'ملغي'];\nlet bookingsCache = new Map();", "const bookingStatuses = ['جديد', 'قيد المراجعة', 'تم التواصل', 'تم الحجز', 'مكتمل', 'ملغي'];\nlet bookingsCache = new Map();\nconst bookingFollowupOnly = $('bookingFollowupOnly');\nconst bookingFollowupSummary = $('bookingFollowupSummary');\nfunction updateBookingFollowupView() {\n  const entries = [...bookingsCache.values()];\n  const openCount = entries.filter(needsBookingFollowup).length;\n  if (bookingFollowupSummary) {\n    bookingFollowupSummary.textContent = `طلبات تحتاج متابعة: ${openCount} من إجمالي ${entries.length}`;\n  }\n  bookingRows?.querySelector('#bookingFollowupEmpty')?.remove();\n  let visible = 0;\n  for (const tr of bookingRows?.querySelectorAll('tr[data-followup-id]') || []) {\n    const record = bookingsCache.get(tr.dataset.followupId);\n    const shouldHide = Boolean(bookingFollowupOnly?.checked && record && !needsBookingFollowup(record));\n    tr.classList.toggle('booking-followup-hidden', shouldHide);\n    if (!shouldHide) visible++;\n  }\n  if (entries.length && !visible && bookingFollowupOnly?.checked) {\n    const tr = document.createElement('tr');\n    tr.id = 'bookingFollowupEmpty';\n    const td = document.createElement('td');\n    td.colSpan = 8;\n    td.textContent = 'مفيش طلبات مفتوحة محتاجة متابعة حاليًا. شيل علامة الفلتر لعرض كل الحجوزات.';\n    tr.append(td);\n    bookingRows.append(tr);\n  }\n}\nbookingFollowupOnly?.addEventListener('change', updateBookingFollowupView);\n"], ["    const rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));\n    rows.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));", "    const rows = sortBookingsForFollowup(snap.docs.map(d => ({ id: d.id, ...d.data() })));"], ["bookingRows.innerHTML = rows.length ? rows.map(item => `\n      <tr>", "bookingRows.innerHTML = rows.length ? rows.map(item => `\n      <tr data-followup-id=\"${escapeHtml(item.id)}\">"], ["<td><button type=\"button\" class=\"btn gold booking-save-btn\" data-id=\"${escapeHtml(item.id)}\">حفظ</button> <button type=\"button\" class=\"btn booking-report-btn\" data-booking-report-id=\"${escapeHtml(item.id)}\">تقرير</button></td>", "<td><button type=\"button\" class=\"btn gold booking-save-btn\" data-id=\"${escapeHtml(item.id)}\">حفظ</button> <button type=\"button\" class=\"btn booking-report-btn\" data-booking-report-id=\"${escapeHtml(item.id)}\">تقرير</button>${bookingWhatsAppLink(item) ? ` <a class=\"btn booking-whatsapp-btn\" href=\"${escapeHtml(bookingWhatsAppLink(item))}\" target=\"_blank\" rel=\"noopener noreferrer\" aria-label=\"افتح واتساب للتواصل مع ${escapeHtml(item.fullName || item.studentName || 'الطالب')}\">واتساب</a>` : ''}</td>"], ["    `).join('') : '<tr><td colspan=\"8\">لا توجد طلبات حجز حتى الآن.</td></tr>';", "    `).join('') : '<tr><td colspan=\"8\">لا توجد طلبات حجز حتى الآن.</td></tr>';\n    updateBookingFollowupView();"], ["    console.error('تعذر تحميل طلبات الحجز:', error);\n    bookingRows.innerHTML =", "    console.error('تعذر تحميل طلبات الحجز:', error);\n    bookingsCache = new Map();\n    updateBookingFollowupView();\n    bookingRows.innerHTML ="]];

function onlyOnce(source, from, to, label) {
  const pos=source.indexOf(from);
  if(pos<0 || source.indexOf(from,pos+from.length)!==-1)throw Error('Cannot safely patch '+label+': expected exactly one matching anchor. No changes were made.');
  return source.slice(0,pos)+to+source.slice(pos+from.length);
}
function checkSyntax(filename, source, args=['--check']) {
  const run=spawnSync(process.execPath,args,{input:source,encoding:'utf8'});
  if(run.status!==0)throw Error(filename+': '+(run.stderr||run.error?.message||'JavaScript syntax check failed').slice(0,1200));
}
function inspectInlineModule(source) {
  const blocks=[...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
    .filter(m => /\btype\s*=\s*["']module["']/i.test(m[1]) && !/\bsrc\s*=/.test(m[1]));
  if(!blocks.length)throw Error('Admin HTML has no inline modules; check project structure.');
  for(const block of blocks)checkSyntax('Inline admin module',block[2],['--input-type=module','--check']);
}
async function exists(filename){try{await fs.access(filename);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}}

const pkg=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8'));
if (!pkg.scripts?.build || !pkg.scripts?.['verify:build']) throw Error('Run the installer from the project root containing package.json.');
const original=await fs.readFile(htmlFile,'utf8');
const installed=original.includes('ZAD_BOOKING_FOLLOWUP_V1');
if(installed){
  if(!(await exists(helperFile)) || !(await exists(testFile)) ||
      await fs.readFile(helperFile,'utf8')!==helperSource || await fs.readFile(testFile,'utf8')!==testSource)
    throw Error('Found an incomplete/different followup installation; stopped without overwriting files.');
  inspectInlineModule(original);
  console.log('Booking followup update is already installed. No files changed.');
  process.exit(0);
}
if(await exists(helperFile) || await exists(testFile)) throw Error('A followup helper/test already exists: stopped to avoid overwriting user files.');
if(!original.includes("const bookingRows = $('bookingRows');") || !original.includes('bookingStatusHistory') || !original.includes('id="bookingTabRequests"'))
  throw Error('Admin booking UI does not match the supported version; no files changed.');
let updated=original;
updated=onlyOnce(updated,'<section class="card" id="bookingsManagement">',styleSource+'<section class="card" id="bookingsManagement">','style');
const requestsTab='id="bookingTabRequests"';
const idx=updated.indexOf(requestsTab);
if(idx<0 || updated.indexOf(requestsTab,idx+requestsTab.length)>=0)throw Error('Cannot identify a unique requests tab.');
const tableAnchor='<div class="table-wrap" style="margin-top:20px">';
const tableIdx=updated.indexOf(tableAnchor,idx);
if(tableIdx<0 || tableIdx>idx+1500)throw Error('Cannot find the booking requests table near its tab.');
const lineStart=updated.lastIndexOf('\n',tableIdx)+1;
if(!/^\s*$/.test(updated.slice(lineStart,tableIdx)))throw Error('Unexpected booking table layout.');
updated=updated.slice(0,lineStart)+toolbarSource+updated.slice(lineStart);
for(const [from,to] of replacements)updated=onlyOnce(updated,from,to,from.slice(0,65));
checkSyntax('booking-followup-core.js',helperSource,['--input-type=module','--check']);
checkSyntax('booking-followup.test.mjs',testSource,['--input-type=module','--check']);
inspectInlineModule(updated);
const backup = await fs.mkdtemp(path.join(os.tmpdir(),'zad-booking-followup-backup-'));
await fs.copyFile(htmlFile,path.join(backup,'index.html'));
let createdHelper=false, createdTest=false, wroteHtml=false;
try {
  await fs.writeFile(helperFile,helperSource,{flag:'wx'});createdHelper=true;
  await fs.writeFile(testFile,testSource,{flag:'wx'});createdTest=true;
  await fs.writeFile(htmlFile,updated,'utf8');wroteHtml=true;
  const check=spawnSync(process.execPath,['--test','tests/booking-followup.test.mjs'],{cwd:root,encoding:'utf8'});
  if(check.status!==0)throw Error('Regression tests failed: '+(check.stdout+'\n'+check.stderr).slice(-2500));
  console.log('Booking followup tests passed.');
  console.log('Installed read-only followup toolbar and manually opened WhatsApp draft links.');
  console.log('Backup:',backup);
  console.log('Changed files:');
  console.log('dashboard/admin/index.html');
  console.log('dashboard/admin/booking-followup-core.js');
  console.log('tests/booking-followup.test.mjs');
  console.log('Next: npm test && npm run check && npm run build && npm run verify:build');
  console.log('No Firebase, payments, booking records, Git commits, or deployment changed.');
} catch(error){
  if(wroteHtml)await fs.copyFile(path.join(backup,'index.html'),htmlFile);
  if(createdTest)await fs.unlink(testFile);
  if(createdHelper)await fs.unlink(helperFile);
  throw error;
}
