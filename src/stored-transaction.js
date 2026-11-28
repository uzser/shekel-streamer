/**
 * Function to standardize currency symbols to ISO currency codes.
 * @param {string} currency Currency symbol (e.g., ₪, $, €)
 * @returns {string} ISO currency code (e.g., ILS, USD, EUR)
 */
export function currencyToIsoCode(currency) {
  return (currency || '').replace('₪', 'ILS').replace('$', 'USD').replace('€', 'EUR');
}

/**
 * The document that the app stores and posts for one scraped transaction.
 * chargedAmount is in chargedCurrency: card purchases abroad are charged in USD or EUR, not ILS.
 */
export function toStoredTransaction(account, txn, { companyId, user, chatId }) {
  return {
    accountNumber: account.accountNumber,
    date: new Date(txn.date),
    description: txn.description,
    translatedDescription: null, // will be filled later
    memo: txn.memo, // can be null
    originalAmount: txn.originalAmount,
    originalCurrency: currencyToIsoCode(txn.originalCurrency), // can be null, possible wrong value: ILS instead of USD
    chargedAmount: isCalCreditWithWrongSign(txn, companyId) ? -txn.chargedAmount : txn.chargedAmount, // possible the same as originalAmount, even if originalCurrency is USD/EUR
    chargedCurrency: currencyToIsoCode(txn.chargedCurrency) || null, // cards: completed rows only
    type: txn.type, // normal | installments
    status: txn.status, // completed | pending
    identifier: txn.identifier, // can be null
    processedDate: new Date(txn.processedDate),
    installments: txn.installments, // can be null
    category: txn.category, // can be null
    companyId: companyId,
    userCode: user,
    chatId: chatId
  };
}

/**
 * Cal credit (refund) with a negative chargedAmount: the library gives a pending row
 * chargedAmount = −trnAmt also for a credit (upstream #807 fixed completed rows only). The row
 * then looks like its purchase and the sync skipped it as "near".
 */
function isCalCreditWithWrongSign(txn, companyId) {
  return companyId === 'visaCal' && txn.originalAmount > 0 && txn.chargedAmount < 0;
}

/**
 * A row dated before the sync window that came late: Cal gives a refund the date of the old
 * purchase, and a purchase can come more than the window days after its date. Such a row is
 * pending or in a statement that is not closed before the window start.
 */
export function isLateRow(t, startDate) {
  return t.date < startDate && (t.status === 'pending' || t.processedDate >= startDate);
}
