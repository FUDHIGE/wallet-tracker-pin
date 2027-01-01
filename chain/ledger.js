(() => {
'use strict';

// Decimal quantities and prices are exact up to 36 places. Their product
// (the USD scale) avoids rounding on the price × quantity fallback.
const PLACES = 36;
const UNIT = 10n ** BigInt(PLACES);
const USD = UNIT * UNIT;
const MIN = 50n * USD;
const asUsd = scaled => Number(String(scaled) + 'e-' + (PLACES * 2));

function units(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const text = String(value);
  if (text.length > 100) return null;
  const m = /^(\d*)(?:\.(\d*))?(?:e([+-]?\d{1,3}))?$/i.exec(text);
  if (!m || !(m[1] || m[2])) return null;
  const digits = BigInt(m[1] + (m[2] || ''));
  const power = PLACES + Number(m[3] || 0) - (m[2] || '').length;
  if (power > 114 || power < -100) return null;
  if (power >= 0) return digits * 10n ** BigInt(power);
  const divisor = 10n ** BigInt(-power);
  return digits % divisor === 0n ? digits / divisor : null;
}

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

function timestamp(value) {
  const n = units(value);
  if (!n) return 0;
  const ms = n < 100_000_000_000n * UNIT ? n * 1000n : n;
  if (ms % UNIT || ms < 1_000_000_000_000n * UNIT || ms > 10_000_000_000_000n * UNIT) return 0;
  return Number(ms / UNIT);
}

const lower = value => typeof value === 'string' ? value.toLowerCase() : '';
const address = /^0x[a-f0-9]{40}$/;
const hash = /^0x[a-f0-9]{64}$/;

function invalid(reason) {
  return {ok:false, reason, hit:false, realized:0, cost:0, roi:0, proceeds:0,
    feeComplete:false, buyAt:0, sellAt:0, sellCount:0, note:''};
}

// 'complete' means all pages through a known empty position were fetched.
// Day boundaries are caller-provided milliseconds in [start,end), cutoff inclusive.
function ledger({activities, wallet, token, complete, start, end, cutoff} = {}) {
  wallet = lower(wallet);
  token = lower(token);
  if (complete !== true) return invalid('incomplete_history');
  if (!Array.isArray(activities) || !address.test(wallet) || !address.test(token) ||
      wallet === token || ![start, end, cutoff].every(Number.isSafeInteger) ||
      start <= 0 || end <= start || cutoff < start) return invalid('invalid_input');

  const trades = new Map();
  for (const row of activities) {
    const at = timestamp(row?.timestamp);
    if (!at) return invalid('invalid_time');
    if (at >= end || at > cutoff) continue;
    if ([row.chain, row.token?.chain].some(v => v != null && lower(v) !== 'bsc') ||
        [row.wallet, row.wallet_address].some(v => v != null && lower(v) !== wallet) ||
        lower(row.token?.address ?? row.token_address) !== token ||
        (row.token_address != null && lower(row.token_address) !== token)) {
      return invalid('identity_mismatch');
    }
    const tx = lower(row.tx_hash);
    if (!hash.test(tx)) return invalid('invalid_hash');
    const side = lower(row.event_type ?? row.type);
    if (row.type != null && lower(row.type) !== side) return invalid('conflicting_type');
    if (side !== 'buy' && side !== 'sell') return invalid('transfer_or_unknown');

    const amount = units(row.token_amount);
    const fromPrice = row.cost_usd == null;
    const value = units(fromPrice ? row.price_usd : row.cost_usd);
    const fee = units(row.total_fee_usd ?? row.fee_usd ?? 0);
    if (!amount || !value || fee === null) return invalid('invalid_amount');
    const trade = {tx, at, side, amount, usd:value * (fromPrice ? amount : UNIT),
      fee:fee * UNIT, fullFee:row.total_fee_usd != null, fromPrice};
    const prev = trades.get(tx);
    if (prev && Object.keys(trade).some(key => trade[key] !== prev[key])) {
      return invalid('conflicting_hash');
    }
    trades.set(tx, trade);
  }

  // basis and sold share a denominator. Carry fractional cents through partial
  // sales and rebuys, including the threshold comparisons at the end.
  let qty = 0n, basis = 0n, sold = 0n, denominator = 1n, net = 0n;
  let openedAt = 0, buyAt = 0, sellAt = 0, sellCount = 0;
  let lotFees = true, lotFromPrice = false, feeComplete = true, priceEstimated = false;
  let previous;
  for (const t of [...trades.values()].sort((a,b) => a.at - b.at)) {
    if (t.at === previous?.at && t.side !== previous.side) return invalid('ambiguous_order');
    previous = t;
    if (t.side === 'buy') {
      if (!qty) {
        openedAt = t.at;
        lotFees = true;
        lotFromPrice = false;
      }
      qty += t.amount;
      basis += (t.usd + t.fee) * denominator;
      lotFees &&= t.fullFee;
      lotFromPrice ||= t.fromPrice;
      continue;
    }
    if (t.amount > qty || openedAt >= t.at) return invalid('unmatched_sell');
    const today = t.at >= start;
    // Reduce the sale fraction before multiplying into the running totals.
    const factor = gcd(qty, t.amount);
    const part = t.amount / factor, whole = qty / factor;
    sold = sold * whole + (today ? basis * part : 0n);
    basis *= whole - part;
    denominator *= whole;
    qty -= t.amount;
    if (!qty && sold % denominator === 0n) {
      sold /= denominator;
      denominator = 1n;
    }
    if (!today) continue;

    buyAt ||= openedAt;
    sellAt = t.at;
    sellCount++;
    net += t.usd - t.fee;
    feeComplete &&= lotFees && t.fullFee;
    priceEstimated ||= lotFromPrice || t.fromPrice;
  }

  if (!sellCount) return {...invalid('no_sale'), ok:true};
  const profit = net * denominator - sold;
  const hit = sold >= MIN * denominator && profit >= sold && profit >= MIN * denominator;
  const cost = asUsd(sold / denominator);
  const realized = asUsd(profit / denominator);
  const proceeds = asUsd(net);
  const roi = realized / cost;
  if (!(cost > 0) || ![cost, realized, proceeds, roi].every(Number.isFinite)) {
    return invalid('invalid_result');
  }
  const notes = [];
  if (!feeComplete) notes.push('费用不全，收益为扣除已知费用后的估算值');
  if (priceEstimated) notes.push('部分成交额按成交单价和数量估算');
  return {ok:true, reason:hit ? '' : 'below_threshold', hit, realized, cost, roi,
    proceeds, feeComplete, priceEstimated, buyAt, sellAt, sellCount, note:notes.join('。')};
}

globalThis.BscLedger = {ledger};

})();
