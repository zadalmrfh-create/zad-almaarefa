import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  needsBookingFollowup,
  sortBookingsForFollowup,
  egyptianBookingWhatsAppNumber,
  bookingWhatsAppLink
} from '../dashboard/admin/booking-followup-core.js';

const stamp = milliseconds => ({ toMillis: () => milliseconds });
const readPage = () => readFileSync(resolve(import.meta.dirname,'..','dashboard/admin/index.html'),'utf8');

test('only non-terminal bookings require followup', () => {
  for (const status of ['جديد','قيد المراجعة','تم التواصل']) {
    assert.equal(needsBookingFollowup({status}), true, status);
  }
  for (const status of ['تم الحجز','مكتمل','ملغي']) {
    assert.equal(needsBookingFollowup({status}), false, status);
  }
  assert.equal(needsBookingFollowup({}), true, 'legacy requests without a status are new');
});

test('urgent requests appear before completed requests, oldest new first', () => {
  const rows = [
    { id:'done',status:'مكتمل',createdAt:stamp(5) },
    { id:'newer',status:'جديد',createdAt:stamp(4) },
    { id:'contacted',status:'تم التواصل',createdAt:stamp(2) },
    { id:'oldest',status:'جديد',createdAt:stamp(1) },
    { id:'under-review',status:'قيد المراجعة',createdAt:stamp(3) }
  ];
  assert.deepEqual(sortBookingsForFollowup(rows).map(r => r.id),
    ['oldest','newer','under-review','contacted','done']);
  assert.equal(rows[0].id,'done','sorting does not mutate the caller input');
});

test('Egyptian mobile numbers are normalized safely, invalid numbers have no link', () => {
  for (const raw of ['01042239704','+20 1042239704','201042239704','00201042239704']) {
    assert.equal(egyptianBookingWhatsAppNumber(raw),'201042239704',raw);
  }
  for (const raw of ['', '1234', 'javascript:1', '01042239704?x=1', '01042239704#x', '+', '01642239704']) {
    assert.equal(egyptianBookingWhatsAppNumber(raw),'',raw);
  }
  assert.equal(egyptianBookingWhatsAppNumber('01542239704'),'201542239704');
  assert.equal(egyptianBookingWhatsAppNumber('+447700900123'),'447700900123');
});

test('WhatsApp link creates an editable draft; no request is sent', () => {
  const url = bookingWhatsAppLink({phone:'01042239704', subject:'اللغة الإنجليزية'});
  assert.ok(url.startsWith('https://wa.me/201042239704?text='));
  assert.match(new URL(url).searchParams.get('text'),/زاد المعرفة/);
  assert.match(new URL(url).searchParams.get('text'),/اللغة الإنجليزية/);
  assert.equal(bookingWhatsAppLink({phone:'رقم غير صالح'}),'');
});

test('current admin UI retains existing status saving and adds opt-in followup controls', () => {
  const html = readPage();
  for(const hook of ['bookingRows','bookingFollowupOnly','bookingFollowupSummary','updateBookingFollowupView','bookingWhatsAppLink']) {
    assert.ok(html.includes(hook),hook);
  }
  assert.match(html,/booking-save-btn/);
  assert.match(html,/bookingStatusHistory/);
  assert.match(html,/booking-report-btn/);
  assert.match(html,/booking-followup-core\.js\?v=20261203-followup1/);
  assert.match(html,/rel="noopener noreferrer"/);
  assert.doesNotMatch(html,/autoSendWhatsApp|sendWhatsAppMessage|new Firestore/);
});
