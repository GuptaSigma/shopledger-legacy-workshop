const assert = require('node:assert/strict');
const { test } = require('node:test');
const coupons = require('../lib/coupons');
const invoice = require('../lib/invoice');
const ledger = require('../lib/ledger');
const orders = require('../lib/orders');
const pricing = require('../lib/pricing');

// Exercise the billing modules with an in-memory order and customer account.
function billOrder(items, rawCoupon) {
  const db = { nextOrderId: 1001, orders: [], customers: [{ id: 1 }] };
  const coupon = coupons.normalizeCode(rawCoupon);
  assert.equal(coupons.validate(coupon, pricing.subtotal(items)).valid, true);
  const totals = pricing.computeTotals(items, coupon);
  const { subtotal, discount, tax, total } = totals;
  const charge = ledger.chargeOrderToKhata(db, 1, total);
  assert.equal(charge.ok, true);
  orders.add(db, {
    date: '2021-11-15', customerId: 1, paymentMode: 'khata',
    items, coupon, subtotal, discount, tax, total
  });
  return { order: orders.get(db, 1001), totals, billed: charge.customer.totalBilled };
}

function amounts({ subtotal, discount, tax, total }) {
  return { subtotal, discount, tax, total };
}

test('HSN-only lines with SAVE10 match billed GST and totals on the invoice', () => {
  const { order, totals, billed } = billOrder([
    { id: 1, name: 'Rice', hsn: '1006', price: 300, qty: 2 },
    { id: 2, name: 'Ghee', hsn: '0405', price: 300, qty: 1 }
  ], ' save10 ');

  assert.equal(order.coupon, 'SAVE10');
  assert.equal(billed, 869.4);
  assert.deepEqual(amounts(order), { subtotal: 900, discount: 90, tax: 59.4, total: 869.4 });
  assert.deepEqual(totals.lines.map(({ gstPercent, discount, taxable, tax }) => (
    { gstPercent, discount, taxable, tax }
  )), [
    { gstPercent: 5, discount: 60, taxable: 540, tax: 27 },
    { gstPercent: 12, discount: 30, taxable: 270, tax: 32.4 }
  ]);
  assert.deepEqual([totals.cgst, totals.sgst], [29.7, 29.7]);

  const figures = invoice.computeInvoiceFigures(order);
  assert.deepEqual(amounts(figures), { subtotal: 900, discount: 90, tax: 59.4, total: 869.4 });
  assert.deepEqual(figures.rows.map(({ gstPercent, lineTax }) => [gstPercent, lineTax]), [
    [5, 27], [12, 32.4]
  ]);
  assert.deepEqual([figures.cgst, figures.sgst], [29.7, 29.7]);
  const html = invoice.render(order);
  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">\u20b959\.40/);
  assert.match(html, /Invoice Total<\/td><td class="r">\u20b9869\.40/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('invoice applies the same capped SAVE10 discount as billing', () => {
  const { order } = billOrder([{ name: 'Tea', hsn: '0902', price: 2000, qty: 1 }], 'SAVE10');
  assert.deepEqual(amounts(order), { subtotal: 2000, discount: 150, tax: 333, total: 2183 });
  assert.deepEqual(amounts(invoice.computeInvoiceFigures(order)), {
    subtotal: 2000, discount: 150, tax: 333, total: 2183
  });
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});

test('flat discount produces the same GST and total on the invoice', () => {
  const { order } = billOrder([{ name: 'Tea', hsn: '0902', price: 500, qty: 1 }], 'FLAT50');
  assert.deepEqual(amounts(order), { subtotal: 500, discount: 50, tax: 81, total: 531 });
  assert.deepEqual(amounts(invoice.computeInvoiceFigures(order)), { subtotal: 500, discount: 50, tax: 81, total: 531 });
});

test('explicit zero and decimal GST rates match billing on the invoice', () => {
  const { order, totals } = billOrder([
    { name: 'Zero rated', hsn: '0902', price: 100, qty: 1, gstRate: 0 },
    { name: 'Decimal rate', price: 100, qty: 1, gstRate: 0.05 },
    { name: 'Percentage rate', price: 100, qty: 1, gstRate: 12 }
  ]);
  assert.deepEqual(totals.lines.map(({ gstPercent, tax }) => [gstPercent, tax]), [
    [0, 0], [5, 5], [12, 12]
  ]);
  assert.equal(order.total, 317);
  const figures = invoice.computeInvoiceFigures(order);
  assert.deepEqual(figures.rows.map(({ gstPercent, lineTax }) => [gstPercent, lineTax]), [[0, 0], [5, 5], [12, 12]]);
  assert.equal(figures.total, 317);
});

test('invoice uses the same GST rounding as billing', () => {
  const { order } = billOrder([
    { name: 'Tea sample', price: 0.03, qty: 1 },
    { name: 'Coffee sample', price: 0.03, qty: 1 }
  ]);
  assert.equal(order.tax, 0.02);
  assert.equal(order.total, 0.08);
  const figures = invoice.computeInvoiceFigures(order);
  assert.deepEqual(figures.rows.map(({ lineTax }) => lineTax), [0.01, 0.01]);
  assert.deepEqual([figures.tax, figures.cgst, figures.sgst, figures.total], [0.02, 0.01, 0.01, 0.08]);
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});

test('matching totals display an invoice without a reconciliation notice', () => {
  const { order } = billOrder([{ name: 'Tea', hsn: '0902', price: 100, qty: 1 }]);
  assert.equal(order.total, 118);
  assert.equal(invoice.computeInvoiceFigures(order).total, 118);
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});
