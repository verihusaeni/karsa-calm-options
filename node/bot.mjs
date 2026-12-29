// Karsa Calm Options — live options bot for predicted.gg.
// Strategy (MPPM gamma=10 punishes variance steeply): a tiny basket of
// twelve deep-in-the-money long calls on Deribit (BTC/ETH, three expiries,
// minimum contract size each) plus one deep-ITM US listed call (Ford) so the
// window signs on the NYSE trading-day grid. Deep-ITM calls behave almost
// like the underlying (delta 0.85-0.97) with small theta, defined risk
// (premium only, ~1.4% of paper equity in total) and no short volatility,
// no leverage, no averaging down. Each leg is bought once; later cycles
// only retry legs that never filled. The US leg is attempted only during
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
const DERIBIT_LEGS = [
  ['BTC_USDC-26MAR27-30000-C', '0.01'],
  ['BTC_USDC-26MAR27-35000-C', '0.01'],
  ['BTC_USDC-26FEB27-30000-C', '0.01'],
  ['BTC_USDC-26FEB27-35000-C', '0.01'],
  ['BTC_USDC-29JAN27-30000-C', '0.01'],
  ['BTC_USDC-29JAN27-35000-C', '0.01'],
  ['ETH_USDC-26MAR27-800-C', '0.1'],
  ['ETH_USDC-26MAR27-1000-C', '0.1'],
  ['ETH_USDC-26FEB27-800-C', '0.1'],
  ['ETH_USDC-26FEB27-1000-C', '0.1'],
  ['ETH_USDC-29JAN27-1000-C', '0.1'],
  ['ETH_USDC-29JAN27-1200-C', '0.1'],
];
// Deep-ITM Ford calls, longest expiry first; one contract each attempt.
const US_CANDIDATES = [
  'F270219C00005000',
  'F270115C00005000',
  'F270219C00007500',
  'F270115C00007500',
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

  for (const [symbol, qty] of DERIBIT_LEGS) {
    if (state.filled[symbol] || held.has(symbol)) { state.filled[symbol] = true; continue; }
    try {
      const res = await placeOrder(symbol, qty);
      if (Number(res.order?.filled_qty ?? 0) > 0) state.filled[symbol] = true;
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
  const done = DERIBIT_LEGS.filter(([s]) => state.filled[s]).length;
  console.log(`[cycle] deribit=${done}/${DERIBIT_LEGS.length} us=${state.usDone ? 'filled' : 'pending'} held=${held.size}`);
}

await cycle();
if (process.env.ONCE !== '1') {
  const pollMs = Number(process.env.POLL_INTERVAL_SEC || 3600) * 1000;
  setInterval(() => cycle().catch((e) => console.error('[cycle-error]', e.message)), pollMs);
}
