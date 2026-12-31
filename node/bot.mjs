// Karsa Calm Options — live options bot for predicted.gg.
// Strategy (MPPM gamma=10 punishes variance steeply): a tiny basket of
// twelve deep-in-the-money long calls on Deribit (BTC/ETH, minimum contract
// size each) plus one deep-ITM US listed call so the window signs on the
// NYSE trading-day grid. Deep-ITM calls behave almost like the underlying
// (delta 0.85-0.97) with small theta, defined risk (premium only) and no
// short volatility, no leverage. After the core basket, the ladder expands
// gradually: each 6-hourly cycle adds the next 3 distinct legs —
// intermediate strikes, nearer expiries (8/15/22JAN27) for tenor
// diversification, and protective puts as a hedge — all at venue minimum
// size, spreading entry timing instead of adding premium in one lump.
// The US leg is attempted only during
// the regular NYSE session (14:30-21:00 UTC in winter), one candidate
// symbol per cycle, until one fills.
// Env: CT_API_KEY, RACE_COMMIT8, PREDICTED_API_URL, ONCE=1, DRY_RUN=1.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const API = (process.env.PREDICTED_API_URL || 'https://predicted.gg').replace(/\/+$/, '');
const KEY = process.env.CT_API_KEY;
const COMMIT8 = (process.env.RACE_COMMIT8 || '').toLowerCase();
if (!KEY) throw new Error('CT_API_KEY required');
if (!/^[0-9a-f]{8}$/.test(COMMIT8)) throw new Error('RACE_COMMIT8 must be 8 hex chars');

// [symbol, qty] — Deribit minimum sizes: 0.01 BTC, 0.1 ETH.
// Core basket (already filled): 29JAN27 BTC 20000-50000, ETH 1000-1800.
const LADDER_LEGS = [
  ['BTC_USDC-29JAN27-33000-C', '0.01'],
  ['BTC_USDC-29JAN27-38000-C', '0.01'],
  ['BTC_USDC-29JAN27-43000-C', '0.01'],
  ['BTC_USDC-29JAN27-48000-C', '0.01'],
  ['BTC_USDC-29JAN27-22000-C', '0.01'],
  ['BTC_USDC-29JAN27-27000-C', '0.01'],
  ['BTC_USDC-29JAN27-32000-C', '0.01'],
  ['BTC_USDC-29JAN27-37000-C', '0.01'],
  ['BTC_USDC-29JAN27-42000-C', '0.01'],
  ['BTC_USDC-29JAN27-47000-C', '0.01'],
  ['ETH_USDC-29JAN27-1100-C', '0.1'],
  ['ETH_USDC-29JAN27-1300-C', '0.1'],
  ['ETH_USDC-29JAN27-1500-C', '0.1'],
  ['ETH_USDC-29JAN27-1700-C', '0.1'],
  ['ETH_USDC-29JAN27-900-C', '0.1'],
  ['BTC_USDC-8JAN27-25000-C', '0.01'],
  ['BTC_USDC-8JAN27-30000-C', '0.01'],
  ['BTC_USDC-8JAN27-35000-C', '0.01'],
  ['BTC_USDC-8JAN27-40000-C', '0.01'],
  ['BTC_USDC-8JAN27-45000-C', '0.01'],
  ['BTC_USDC-8JAN27-20000-C', '0.01'],
  ['BTC_USDC-8JAN27-28000-C', '0.01'],
  ['BTC_USDC-8JAN27-33000-C', '0.01'],
  ['BTC_USDC-8JAN27-38000-C', '0.01'],
  ['BTC_USDC-8JAN27-43000-C', '0.01'],
  ['BTC_USDC-8JAN27-48000-C', '0.01'],
  ['BTC_USDC-8JAN27-50000-C', '0.01'],
  ['ETH_USDC-8JAN27-1000-C', '0.1'],
  ['ETH_USDC-8JAN27-1200-C', '0.1'],
  ['ETH_USDC-8JAN27-1400-C', '0.1'],
  ['ETH_USDC-8JAN27-1600-C', '0.1'],
  ['ETH_USDC-8JAN27-1800-C', '0.1'],
  ['ETH_USDC-8JAN27-1100-C', '0.1'],
  ['ETH_USDC-8JAN27-1300-C', '0.1'],
  ['ETH_USDC-8JAN27-1500-C', '0.1'],
  ['ETH_USDC-8JAN27-1700-C', '0.1'],
  ['BTC_USDC-15JAN27-25000-C', '0.01'],
  ['BTC_USDC-15JAN27-30000-C', '0.01'],
  ['BTC_USDC-15JAN27-35000-C', '0.01'],
  ['BTC_USDC-15JAN27-40000-C', '0.01'],
  ['BTC_USDC-15JAN27-45000-C', '0.01'],
  ['BTC_USDC-15JAN27-33000-C', '0.01'],
  ['BTC_USDC-15JAN27-38000-C', '0.01'],
  ['BTC_USDC-15JAN27-43000-C', '0.01'],
  ['ETH_USDC-15JAN27-1000-C', '0.1'],
  ['ETH_USDC-15JAN27-1200-C', '0.1'],
  ['ETH_USDC-15JAN27-1400-C', '0.1'],
  ['ETH_USDC-15JAN27-1600-C', '0.1'],
  ['ETH_USDC-15JAN27-1100-C', '0.1'],
  ['ETH_USDC-15JAN27-1300-C', '0.1'],
  ['ETH_USDC-15JAN27-1500-C', '0.1'],
  ['BTC_USDC-22JAN27-25000-C', '0.01'],
  ['BTC_USDC-22JAN27-30000-C', '0.01'],
  ['BTC_USDC-22JAN27-35000-C', '0.01'],
  ['BTC_USDC-22JAN27-40000-C', '0.01'],
  ['BTC_USDC-22JAN27-45000-C', '0.01'],
  ['BTC_USDC-22JAN27-33000-C', '0.01'],
  ['BTC_USDC-22JAN27-38000-C', '0.01'],
  ['BTC_USDC-22JAN27-43000-C', '0.01'],
  ['ETH_USDC-22JAN27-1000-C', '0.1'],
  ['ETH_USDC-22JAN27-1200-C', '0.1'],
  ['ETH_USDC-22JAN27-1400-C', '0.1'],
  ['ETH_USDC-22JAN27-1600-C', '0.1'],
  ['ETH_USDC-22JAN27-1100-C', '0.1'],
  ['ETH_USDC-22JAN27-1300-C', '0.1'],
  ['ETH_USDC-22JAN27-1500-C', '0.1'],
  ['BTC_USDC-29JAN27-30000-P', '0.01'],
  ['BTC_USDC-29JAN27-35000-P', '0.01'],
  ['BTC_USDC-29JAN27-40000-P', '0.01'],
  ['ETH_USDC-29JAN27-1000-P', '0.1'],
  ['ETH_USDC-29JAN27-1200-P', '0.1'],
  ['BTC_USDC-8JAN27-30000-P', '0.01'],
  ['BTC_USDC-8JAN27-35000-P', '0.01'],
  ['BTC_USDC-8JAN27-40000-P', '0.01'],
  ['ETH_USDC-8JAN27-1000-P', '0.1'],
  ['ETH_USDC-8JAN27-1200-P', '0.1'],
];
const LADDER_PER_CYCLE = 3;
const LADDER_MAX_ORDERS = 54;
// Deep-ITM US listed calls, one contract each attempt (Ford was rejected
// underlying_not_listed, so try broad/index names the venue lists).
const US_CANDIDATES = [
  'SPY270219C00400000',
  'QQQ270219C00400000',
  'AAPL270219C00150000',
  'MSFT270219C00300000',
  'SPY270115C00400000',
  'QQQ270115C00400000',
];
const STATE_FILE = new URL('./state.json', import.meta.url).pathname;

let state = { seq: 0, filled: {}, usIndex: 0, usDone: false };
if (existsSync(STATE_FILE)) { try { state = { ...state, ...JSON.parse(readFileSync(STATE_FILE, 'utf8')) }; } catch {} }
const saveState = () => writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));

async function api(path, init = {}) {
  const res = await fetch(API + path, {
    ...init, signal: AbortSignal.timeout(30_000),
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

async function placeOrder(symbol, qty) {
  state.seq += 1;
  const client_order_id = `mf1.${COMMIT8}.${state.seq}`;
  saveState();
  const order = { client_order_id, symbol, asset_class: 'option', side: 'buy',
    qty, type: 'market', time_in_force: 'day', position_effect: 'open' };
  if (process.env.DRY_RUN === '1') { console.log('[dry-run]', order); return { dry: true }; }
  const res = await api('/v1/orders', { method: 'POST', body: JSON.stringify(order) });
  const o = res.order ?? {};
  console.log('[order]', client_order_id, symbol, qty, '->', o.status, 'filled', o.filled_qty ?? '?');
  return res;
}

function nyseOpen(now = new Date()) {
  const day = now.getUTCDay();
  if (day === 0 || day === 6) return false;
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  return mins >= 14 * 60 + 35 && mins <= 20 * 60 + 55; // regular session, winter (EST)
}

async function cycle() {
  console.log('[cycle] start', new Date().toISOString());
  const positions = await api('/v1/positions');
  const held = new Map((positions.positions ?? positions.items ?? []).map((p) => [p.symbol, p]));

  state.ladderIndex ??= 0; state.ladderOrders ??= 0;
  if (state.usCandidatesVersion !== 2) { state.usIndex = 0; state.usCandidatesVersion = 2; }
  let attempted = 0;
  while (attempted < LADDER_PER_CYCLE && state.ladderOrders < LADDER_MAX_ORDERS
         && state.ladderIndex < LADDER_LEGS.length) {
    const [symbol, qty] = LADDER_LEGS[state.ladderIndex];
    state.ladderIndex += 1;
    if (state.filled[symbol] || held.has(symbol)) { state.filled[symbol] = true; continue; }
    attempted += 1;
    try {
      const res = await placeOrder(symbol, qty);
      if (Number(res.order?.filled_qty ?? 0) > 0) { state.filled[symbol] = true; state.ladderOrders += 1; }
    } catch (e) { console.log('[skip]', symbol, e.message); }
    saveState();
  }

  if (!state.usDone && US_CANDIDATES.some((s) => held.has(s))) state.usDone = true;
  if (!state.usDone && nyseOpen() && state.usIndex < US_CANDIDATES.length) {
    const symbol = US_CANDIDATES[state.usIndex];
    state.usIndex += 1; saveState();
    try {
      const res = await placeOrder(symbol, '1');
      if (Number(res.order?.filled_qty ?? 0) > 0) state.usDone = true;
    } catch (e) { console.log('[skip-us]', symbol, e.message); }
    saveState();
  }
  const done = Object.keys(state.filled).length;
  console.log(`[cycle] filled=${done} ladder=${state.ladderOrders}/${LADDER_MAX_ORDERS} us=${state.usDone ? 'filled' : 'pending'} held=${held.size}`);
}

await cycle();
if (process.env.ONCE !== '1') {
  const pollMs = Number(process.env.POLL_INTERVAL_SEC || 3600) * 1000;
  setInterval(() => cycle().catch((e) => console.error('[cycle-error]', e.message)), pollMs);
}
