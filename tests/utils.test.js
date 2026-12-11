import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cx,
  money,
  compactMoney,
  maskCard,
  maskEmail,
  formatCardInput,
  normaliseMobile,
  isValidBdMobile,
  PAYMENT_METHODS,
  titleCase,
  initials,
} from '../src/utils.js';

test('cx joins truthy class names', () => {
  assert.equal(cx('a', false, null, 'b', undefined, 0), 'a b');
});

test('money formats Taka amounts', () => {
  assert.equal(money(200), 'TK 200');
  assert.equal(money(1234567), 'TK 1,234,567');
  assert.equal(money(-500), '−TK 500');
  assert.equal(money(500, { sign: true }), '+TK 500');
});

test('compactMoney abbreviates large values', () => {
  assert.equal(compactMoney(999), 'TK 999');
  assert.equal(compactMoney(1000), 'TK 1.0k');
  assert.equal(compactMoney(20000), 'TK 20k');
  assert.equal(compactMoney(2500000), 'TK 2.5M');
});

test('card helpers format and mask card numbers', () => {
  assert.equal(formatCardInput('1409962997389380'), '1409 9629 9738 9380');
  assert.equal(formatCardInput('1409-9629'), '1409 9629');
  assert.equal(maskCard('1409962997389380'), '1409 •••• •••• 9380');
});

test('maskEmail hides most of the local part', () => {
  assert.equal(maskEmail('rezwanulh02@gmail.com'), 'r•••••••••2@gmail.com');
  assert.equal(maskEmail('ab@example.com'), 'a•••@example.com');
  assert.equal(maskEmail(''), '');
});

test('mobile helpers normalise and validate BD numbers', () => {
  assert.equal(normaliseMobile('+8801712345678'), '01712345678');
  assert.equal(normaliseMobile('8801712345678'), '01712345678');
  assert.equal(normaliseMobile('01712 345 678'), '01712345678');
  assert.equal(isValidBdMobile('01712345678'), true);
  assert.equal(isValidBdMobile('01212345678'), false);
  assert.deepEqual(PAYMENT_METHODS, ['bKash', 'Nagad', 'Rocket']);
});

test('titleCase and initials behave consistently', () => {
  assert.equal(titleCase('cash_withdrawal'), 'Cash Withdrawal');
  assert.equal(titleCase('transferOut'), 'Transfer Out');
  assert.equal(initials('Ayesha Rahman'), 'AR');
  assert.equal(initials(''), 'FR');
});
