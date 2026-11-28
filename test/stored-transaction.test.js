import { test } from 'node:test';
import assert from 'node:assert/strict';

import { toStoredTransaction, currencyToIsoCode, isLateRow } from '../src/stored-transaction.js';

const context = { companyId: 'visaCal', user: 'SERGEI', chatId: '-1' };

test('stored transaction keeps the charged currency (Cal: purchase abroad, charged in USD)', () => {
  const txn = {
    date: '2025-04-16T00:00:00.000Z', processedDate: '2025-05-10T00:00:00.000Z', description: 'AIRBNB',
    originalAmount: -10930877, originalCurrency: 'IDR', chargedAmount: -659.1, chargedCurrency: '$',
    type: 'normal', status: 'completed',
  };
  const t = toStoredTransaction({ accountNumber: '0228' }, txn, context);
  assert.equal(t.chargedCurrency, 'USD');
  assert.equal(t.chargedAmount, -659.1);
  assert.equal(t.originalCurrency, 'IDR');
  assert.equal(t.accountNumber, '0228');
  assert.equal(t.companyId, 'visaCal');
  assert.equal(t.userCode, 'SERGEI');
  assert.equal(t.chatId, '-1');
  assert.equal(t.translatedDescription, null);
  assert.ok(t.date instanceof Date && t.processedDate instanceof Date);
});

test('stored transaction without a charged currency (bank rows, pending card rows): null', () => {
  const txn = { date: '2026-11-01T00:00:00.000Z', processedDate: '2026-11-01T00:00:00.000Z', chargedAmount: -5, originalCurrency: '₪' };
  const t = toStoredTransaction({ accountNumber: '12-345' }, txn, context);
  assert.equal(t.chargedCurrency, null);
  assert.equal(t.originalCurrency, 'ILS');
});

test('Cal credit: the library gives a pending credit a negative chargedAmount (upstream #807), it is positive', () => {
  // A pending Cal row: chargedAmount = −trnAmt, originalAmount = +trnAmt for a credit.
  const refund = {
    date: '2026-09-25T21:00:00.000Z', processedDate: '2026-09-25T21:00:00.000Z', description: 'IZIRENT LETISHTE SOFIA',
    originalAmount: 100, originalCurrency: '€', chargedAmount: -100, type: 'normal', status: 'pending',
  };
  assert.equal(toStoredTransaction({ accountNumber: '0228' }, refund, context).chargedAmount, 100);
  // The same row from another company and a Cal purchase stay as they are.
  assert.equal(toStoredTransaction({ accountNumber: '1' }, refund, { ...context, companyId: 'isracard' }).chargedAmount, -100);
  const purchase = { ...refund, originalAmount: -100 };
  assert.equal(toStoredTransaction({ accountNumber: '0228' }, purchase, context).chargedAmount, -100);
});

test('currencyToIsoCode: symbols to ISO codes, codes stay', () => {
  assert.equal(currencyToIsoCode('₪'), 'ILS');
  assert.equal(currencyToIsoCode('$'), 'USD');
  assert.equal(currencyToIsoCode('€'), 'EUR');
  assert.equal(currencyToIsoCode('GBP'), 'GBP');
  assert.equal(currencyToIsoCode(undefined), '');
});

test('late row: a refund of an old purchase in the open statement or pending (Cal gives it the purchase date)', () => {
  const start = new Date('2026-11-21T00:00:00.000Z'); // sync window: 7 days before 2026-11-28
  const refund = { date: new Date('2026-09-25T21:00:00.000Z'), chargedAmount: 100, status: 'completed',
    processedDate: new Date('2026-12-09T22:00:00.000Z') };
  assert.equal(isLateRow(refund, start), true);
  assert.equal(isLateRow({ ...refund, status: 'pending', processedDate: refund.date }, start), true);
});

test('late row: not a row of a closed statement, not a row inside the sync window', () => {
  const start = new Date('2026-11-21T00:00:00.000Z');
  const closed = { date: new Date('2026-10-15T21:00:00.000Z'), chargedAmount: -50, status: 'completed',
    processedDate: new Date('2026-11-09T22:00:00.000Z') };
  assert.equal(isLateRow(closed, start), false);
  const recent = { date: new Date('2026-11-24T22:00:00.000Z'), chargedAmount: -50, status: 'completed',
    processedDate: new Date('2026-12-09T22:00:00.000Z') };
  assert.equal(isLateRow(recent, start), false);
});
