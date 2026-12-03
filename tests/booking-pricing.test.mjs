import test from 'node:test';
import assert from 'node:assert/strict';
import { bookingCategory, bookingPrice, asBookingPrice } from '../sections/booking/booking-core.js';

const individual = 'حصة فردية';
const otherLessonTypes = ['مراجعة', 'حل تدريبات / امتحانات', 'تأسيس', 'متابعة', 'تحفيظ'];

function quote(section, subject, lessonType = individual) {
  const data = { section, subject, lessonType };
  return bookingPrice(data, bookingCategory(data));
}

test('Sharia stays with its own teacher category instead of matching natural sciences', () => {
  for (const subject of ['الفقه', 'التفسير', 'الحديث', 'التوحيد', 'العلوم الشرعية']) {
    assert.equal(bookingCategory({ section: 'العلوم الشرعية', subject }), 'default', subject);
    assert.equal(quote('العلوم الشرعية', subject), 75, subject);
  }
});

test('an explicitly selected section takes precedence over stale free-text subjects', () => {
  const cases = [
    ['العلوم الشرعية', 'الكيمياء', 'default'],
    ['القرآن الكريم', 'اللغة الإنجليزية', 'default'],
    ['اللغة العربية', 'الفيزياء', 'default'],
    ['التزكية والتربية', 'الرياضيات', 'default'],
    ['اللغة الإنجليزية', 'القرآن الكريم', 'english'],
    ['الرياضيات', 'الكيمياء', 'math'],
    ['البرمجة وتكنولوجيا المعلومات', 'اللغة الإنجليزية', 'programming'],
    ['العلوم', 'الرياضيات', 'science']
  ];
  for (const [section, subject, expected] of cases) {
    assert.equal(bookingCategory({ section, subject }), expected, `${section}: ${subject}`);
  }
});

test('Arabic normalization preserves the section classification', () => {
  assert.equal(bookingCategory({ section: 'الْعُلوم الشَّرعيَّة', subject: 'الكيمياء' }), 'default');
  assert.equal(bookingCategory({ section: 'اللُّغة الإنجليزيّة', subject: 'اللغة الإنجليزية' }), 'english');
  assert.equal(bookingCategory({ section: 'الرياضِيَّات', subject: '' }), 'math');
});

test('science retains chemistry classification and includes physics in its existing category', () => {
  for (const subject of ['الكيمياء', 'chemistry']) {
    assert.equal(bookingCategory({ section: 'العلوم', subject }), 'chemistry', subject);
    assert.equal(quote('العلوم', subject), 60, subject);
  }
  for (const subject of ['العلوم', 'الفيزياء', 'physics']) {
    assert.equal(bookingCategory({ section: 'العلوم', subject }), 'science', subject);
    assert.equal(quote('العلوم', subject), 60, subject);
  }
});

test('Azhar still routes known school subjects from the requested subject', () => {
  const cases = [
    ['الرياضيات', 'math', 75],
    ['الكيمياء', 'chemistry', 60],
    ['الفيزياء', 'science', 60],
    ['اللغة الإنجليزية', 'english', 75],
    ['النحو', 'default', 75],
    ['الفقه', 'default', 75],
    ['الحديث', 'default', 75],
    ['العلوم الشرعية', 'default', 75]
  ];
  for (const [subject, category, expected] of cases) {
    assert.equal(bookingCategory({ section: 'التعليم الأزهري', subject }), category, subject);
    assert.equal(quote('التعليم الأزهري', subject), expected, subject);
  }
});

test('typed Sharia phrases are never classified as natural sciences', () => {
  for (const section of ['التعليم الأزهري', '', 'قسم آخر']) {
    for (const subject of ['العلوم الشرعية', 'علوم شرعية']) {
      assert.equal(bookingCategory({ section, subject }), 'default', `${section}: ${subject}`);
      if (subject === 'العلوم الشرعية') {
        assert.equal(quote(section, subject), 75, `${section}: ${subject}`);
      }
    }
  }
});

test('the new English price is limited to an ordinary individual lesson', () => {
  assert.equal(quote('اللغة الإنجليزية', 'اللغة الإنجليزية'), 75);
  for (const lessonType of otherLessonTypes) {
    assert.equal(quote('اللغة الإنجليزية', 'اللغة الإنجليزية', lessonType), null, lessonType);
  }
});

test('the new Quran price is limited to an ordinary individual lesson', () => {
  for (const subject of ['القرآن الكريم', 'التجويد', 'التحفيظ']) {
    assert.equal(quote('القرآن الكريم', subject), 50, subject);
    for (const lessonType of otherLessonTypes) {
      assert.equal(quote('القرآن الكريم', subject, lessonType), null, `${subject}: ${lessonType}`);
    }
  }
});

test('Quran and Sharia pricing cannot fall through into stale Arabic subject pricing', () => {
  assert.equal(quote('القرآن الكريم', 'النحو'), 50);
  assert.equal(quote('العلوم الشرعية', 'النحو'), 75);
  for (const lessonType of otherLessonTypes) {
    assert.equal(quote('القرآن الكريم', 'النحو', lessonType), null, `Quran: ${lessonType}`);
    assert.equal(quote('العلوم الشرعية', 'النحو', lessonType), null, `Sharia: ${lessonType}`);
  }
});

test('course descriptions do not inherit the new individual English or Quran prices', () => {
  const descriptions = [
    'كورس', 'كورسات', 'دورة', 'دورات', 'course', 'courses', 'COURSE'
  ];
  for (const course of descriptions) {
    assert.equal(quote('اللغة الإنجليزية', `${course} اللغة الإنجليزية`), null, `English: ${course}`);
    assert.equal(quote('القرآن الكريم', `${course} القرآن الكريم`), null, `Quran: ${course}`);
  }
  assert.equal(quote('التعليم الأزهري', 'English course'), null);
});

test('existing Arabic, math, science and chemistry rates are preserved', () => {
  const cases = [
    ['اللغة العربية', 'النحو', 75],
    ['الرياضيات', 'الرياضيات', 75],
    ['العلوم', 'العلوم', 60],
    ['العلوم', 'الكيمياء', 60]
  ];
  for (const [section, subject, expected] of cases) {
    for (const lessonType of [individual, ...otherLessonTypes]) {
      assert.equal(quote(section, subject, lessonType), expected, `${section}: ${subject}: ${lessonType}`);
    }
  }
});

test('Sharia subjects outside their own section retain individual-only pricing', () => {
  for (const subject of ['الفقه', 'التفسير', 'الحديث', 'التوحيد', 'العقيدة']) {
    assert.equal(quote('التعليم الأزهري', subject), 75, subject);
    assert.equal(quote('التعليم الأزهري', subject, 'مراجعة'), null, subject);
  }
});

test('unknown subjects and unpriced sections remain unquoted, never free', () => {
  const cases = [
    ['قسم آخر', 'مادة غير معروفة'],
    ['البرمجة وتكنولوجيا المعلومات', 'البرمجة'],
    ['التزكية والتربية', 'التزكية والتربية'],
    ['', ''],
    ['قسم آخر', 'القرآن الكريم']
  ];
  for (const [section, subject] of cases) {
    const amount = quote(section, subject);
    assert.equal(amount, null, `${section}: ${subject}`);
    assert.equal(asBookingPrice(amount), null, `${section}: ${subject}`);
  }
});
