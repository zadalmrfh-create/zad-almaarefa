/** Read-only helpers for the existing Zad Al-Maarefa admin bookings list.
 * These functions never contact Firebase or send WhatsApp messages.
 */
const OPEN_STATUSES = new Map([
  ['جديد', 0],
  ['قيد المراجعة', 1],
  ['تم التواصل', 2]
]);

export function needsBookingFollowup(booking) {
  return OPEN_STATUSES.has(String(booking?.status || 'جديد').trim());
}

function createdTime(value) {
  if (typeof value?.toMillis === 'function') {
    const ms = value.toMillis();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (Number.isFinite(value?.seconds)) return value.seconds * 1000;
  return 0;
}

export function sortBookingsForFollowup(bookings) {
  return [...bookings].sort((a, b) => {
    const first = OPEN_STATUSES.get(String(a?.status || 'جديد').trim()) ?? 3;
    const second = OPEN_STATUSES.get(String(b?.status || 'جديد').trim()) ?? 3;
    if (first !== second) return first - second;
    // For open requests, the oldest waiting student comes first.
    // For completed/cancelled requests, show the latest one first.
    const aTime = createdTime(a?.createdAt), bTime = createdTime(b?.createdAt);
    return first < 3 ? aTime - bTime : bTime - aTime;
  });
}

export function egyptianBookingWhatsAppNumber(rawValue) {
  const value = String(rawValue ?? '').trim();
  if (!/^\+?[\d\s().-]{8,25}$/.test(value)) return '';
  const digits = value.replace(/\D/g, '');
  if (/^01[0125]\d{8}$/.test(digits)) return '2' + digits;
  if (/^00201[0125]\d{8}$/.test(digits)) return digits.slice(2);
  if (/^201[0125]\d{8}$/.test(digits)) return digits;
  // International numbers require an explicit +country code.
  if (value.startsWith('+') && /^[1-9]\d{7,14}$/.test(digits)) return digits;
  return '';
}

export function bookingWhatsAppLink(booking) {
  const number = egyptianBookingWhatsAppNumber(booking?.phone);
  if (!number) return '';
  const subject = String(booking?.subject || 'حصة دراسية')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 70) || 'حصة دراسية';
  const message = `السلام عليكم، مع حضرتك إدارة زاد المعرفة بخصوص طلب حجز ${subject}. هل يناسبك نتفق على موعد الحصة؟`;
  // Only creates a URL. The admin must click it, then confirm sending in WhatsApp.
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
