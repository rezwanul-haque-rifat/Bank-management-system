import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clean,
  parseAmount,
  isCardNumber,
  normaliseMobile,
  isValidMobile,
  isValidEmail,
  maskEmail,
  PAYMENT_METHODS,
  firstTooLong,
  nextStamp,
  newTransactionId,
  maskCard,
  monthKey,
  monthLabel,
} from '../server/helpers.js';

test('clean trims and normalises nullish values', () => {
  assert.equal(clean('  hello  '), 'hello');
  assert.equal(clean(null), '');
  assert.equal(clean(undefined), '');
  assert.equal(clean(42), '42');
});

test('parseAmount accepts positive integers only', () => {
  assert.equal(parseAmount('500'), 500);
  assert.equal(parseAmount(1000), 1000);
  assert.equal(parseAmount('0'), null);
  assert.equal(parseAmount('-20'), null);
  assert.equal(parseAmount('12.5'), null);
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount(''), null);
});

test('isCardNumber requires exactly 16 digits', () => {
  assert.equal(isCardNumber('1409962997389380'), true);
  assert.equal(isCardNumber('1409 9629 9738 9380'), false);
  assert.equal(isCardNumber('140996299738938'), false);
  assert.equal(isCardNumber('14099629973893801'), false);
});

test('mobile numbers accept the three supported Bangladeshi formats', () => {
  assert.equal(normaliseMobile('01712345678'), '01712345678');
  assert.equal(normaliseMobile('8801712345678'), '01712345678');
  assert.equal(normaliseMobile('+8801712345678'), '01712345678');
  assert.equal(normaliseMobile('+880 1712-345 678'), '01712345678');
  assert.equal(isValidMobile(normaliseMobile('+8801712345678')), true);
  assert.equal(isValidMobile(normaliseMobile('8801712345678')), true);
  assert.equal(isValidMobile('01712345678'), true);
});

test('mobile numbers reject invalid values', () => {
  assert.equal(isValidMobile('0171234567'), false);
  assert.equal(isValidMobile('017123456789'), false);
  assert.equal(isValidMobile('01212345678'), false);
  assert.equal(isValidMobile('0171234567a'), false);
  assert.equal(isValidMobile(''), false);
});

test('payment methods match the supported wallets', () => {
  assert.deepEqual(PAYMENT_METHODS, ['bKash', 'Nagad', 'Rocket']);
});

test('email helpers validate and mask addresses for OTP delivery', () => {
  assert.equal(isValidEmail('rezwanulh02@gmail.com'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail(''), false);
  assert.equal(maskEmail('rezwanulh02@gmail.com'), 'r•••••••••2@gmail.com');
  assert.equal(maskEmail('ab@example.com'), 'a•••@example.com');
});

test('firstTooLong reports the first oversized field', () => {
  assert.equal(firstTooLong([['Name', 'abc', 10]]), null);
  assert.equal(firstTooLong([['Name', 'abcdefghijk', 10]]), 'Name must be 10 characters or fewer');
  assert.equal(
    firstTooLong([['OK', 'short', 10], ['Email', 'x'.repeat(61), 60]]),
    'Email must be 60 characters or fewer'
  );
});

test('nextStamp is strictly increasing', () => {
  let previous = '';
  for (let index = 0; index < 200; index += 1) {
    const stamp = nextStamp();
    assert.ok(stamp > previous, `stamp ${stamp} should be after ${previous}`);
    previous = stamp;
  }
});

test('transaction ids are unique and prefixed', () => {
  const first = newTransactionId();
  const second = newTransactionId();
  assert.match(first, /^TRX-[A-Z0-9]{20}$/);
  assert.notEqual(first, second);
});

test('maskCard hides the middle digits', () => {
  assert.equal(maskCard('1409962997389380'), '1409 •••• •••• 9380');
  assert.equal(maskCard('1234'), '1234');
});

test('month keys and labels are stable', () => {
  const date = new Date(2026, 11, 6);
  assert.equal(monthKey(date), '2026-12');
  assert.equal(monthLabel(date), 'Dec 26');
});
