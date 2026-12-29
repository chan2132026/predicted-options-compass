// Live paper-trading bot for predicted.gg options (no real money).
//
// Strategy: MPPM(gamma=10) heavily penalises variance and long premium
// bleeds theta, so this bot sells defined-risk iron condors instead:
// delta near zero at entry, positive theta, wings cap the loss, and
// most of the account stays in cash.
//
//   BTC (spot ~$48.3k at design time, 29JAN27 expiry):
//     sell 44000P / buy 38000P, sell 54000C / buy 60000C
//     net credit ~$1,845/coin, theta ~+$36/day/coin, delta ~-0.01
//     (6000-wide wings both sides keep delta centred; a 58000 wing
//     was considered and dropped for its lower theta and +0.04 delta)
//   ETH (spot ~$1,549 at design time, 29JAN27 expiry):
//     sell 1400P / buy 1200P, sell 1800C / buy 2000C
//     net credit ~$55/coin, theta ~+$1.15/day/coin, delta ~+0.03
//
// Two tranches (BTC 0.20 + ETH 4.0 per leg each) give 16 tagged fills,
// above the 10-fill race minimum, for a combined credit of roughly
// $1,180 on a $100,000 paper account and a worst-case condor loss
// under 3% of equity. Expiries sit after the race deadline, so the
// position is marked, never settled, during the window. A tranche is
// refused if equity has already fallen below $90,000, so the bot
// never adds exposure into a losing, possibly dislocated, market.
//
// Env: CT_API_KEY (agent key, never committed), COMMIT8 (submitted
// commit prefix). DRY_RUN=1 prints the plan and calls no API at all.
// `node bot.ts us` with US_SYMBOL=<OCC symbol> buys one US listed
// option contract (regular session only) so the window also carries
// a US listed fill, tagged mf1.<commit8>.17.
const API = "https://api.predicted.gg";
const DRY_RUN = process.env.DRY_RUN === "1";
const KEY = process.env.CT_API_KEY ?? "";
const COMMIT8 = process.env.COMMIT8 ?? (DRY_RUN ? "dryrun00" : "");
if (!DRY_RUN && (!KEY || !COMMIT8)) {
  throw new Error("CT_API_KEY and COMMIT8 required (or set DRY_RUN=1)");
}
if (!DRY_RUN && !/^[0-9a-f]{8}$/.test(COMMIT8)) {
  throw new Error(`COMMIT8 must be 8 lowercase hex chars, got "${COMMIT8}"`);
}

export interface Leg {
  symbol: string;
  side: "buy" | "sell";
  qtyPerTranche: string;
}

// Wings first within each spread, so a partially filled tranche is
// never left holding an uncapped short leg on its own for long.
export const LEGS: Leg[] = [
  { symbol: "BTC_USDC-29JAN27-38000-P", side: "buy", qtyPerTranche: "0.20" },
  { symbol: "BTC_USDC-29JAN27-44000-P", side: "sell", qtyPerTranche: "0.20" },
  { symbol: "BTC_USDC-29JAN27-60000-C", side: "buy", qtyPerTranche: "0.20" },
  { symbol: "BTC_USDC-29JAN27-54000-C", side: "sell", qtyPerTranche: "0.20" },
  { symbol: "ETH_USDC-29JAN27-1200-P", side: "buy", qtyPerTranche: "4.0" },
  { symbol: "ETH_USDC-29JAN27-1400-P", side: "sell", qtyPerTranche: "4.0" },
  { symbol: "ETH_USDC-29JAN27-2000-C", side: "buy", qtyPerTranche: "4.0" },
  { symbol: "ETH_USDC-29JAN27-1800-C", side: "sell", qtyPerTranche: "4.0" },
];

async function api(path: string, init: RequestInit = {}) {
  const r = await fetch(API + path, {
    ...init,
    headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" },
  });
  const body = await r.json();
  if (!r.ok) throw new Error(`${path} ${r.status} ${JSON.stringify(body)}`);
  return body;
}

// Idempotency: collect existing client_order_ids first, so re-running
// a tranche skips orders already placed instead of doubling exposure.
async function existingClientOrderIds(): Promise<Set<string>> {
  const body = await api("/v1/orders");
  const list: any[] = Array.isArray(body)
    ? body
    : body.items ?? body.orders ?? body.data ?? [];
  const ids = new Set<string>();
  for (const o of list) {
    const id = o?.client_order_id ?? o?.order?.client_order_id;
    if (typeof id === "string" && id) ids.add(id);
  }
  return ids;
}

async function place(
  clientOrderId: string,
  symbol: string,
  side: "buy" | "sell",
  qty: string,
  existing: Set<string>,
) {
  if (existing.has(clientOrderId)) {
    console.log(`skip ${symbol} ${clientOrderId}: already exists`);
    return;
  }
  if (DRY_RUN) {
    console.log(`[dry-run] would ${side} ${qty} ${symbol} id=${clientOrderId}`);
    return;
  }
  const res = await api("/v1/orders", {
    method: "POST",
    body: JSON.stringify({
      client_order_id: clientOrderId,
      symbol,
      asset_class: "option",
      side,
      type: "market",
      time_in_force: "day",
      qty,
    }),
  });
  const o = res.order ?? res;
  console.log(
    `${side} ${qty} ${symbol} id=${o.id ?? "ok"} status=${o.status ?? "?"} ` +
      `filled_qty=${o.filled_qty ?? "?"} filled_avg_price=${o.filled_avg_price ?? "?"}`,
  );
}

// Tranche 3 is a quarter-size top-up (BTC 0.05, ETH 1.0 per leg),
// for adding tagged fills later in the race without materially
// raising exposure; its order numbers continue after the US listed
// leg's reserved 17, so no client_order_id is ever reused.
export async function tranche(n: 1 | 2 | 3) {
  if (n !== 1 && n !== 2 && n !== 3) {
    throw new Error(`tranche must be 1, 2 or 3, got ${n}`);
  }
  if (!DRY_RUN) {
    const account = await api("/v1/account");
    const equity = Number(account.equity ?? account.cash);
    if (!Number.isFinite(equity) || equity < 90_000) {
      throw new Error(`equity ${equity} below 90000 guard; refusing tranche ${n}`);
    }
    console.log(`equity=${equity}`);
  }
  const existing = DRY_RUN ? new Set<string>() : await existingClientOrderIds();
  console.log(
    `${DRY_RUN ? "[dry-run] " : ""}tranche ${n}: ${existing.size} existing order(s) on account`,
  );
  let i = n === 3 ? 17 : (n - 1) * LEGS.length;
  for (const leg of LEGS) {
    i++;
    const qty =
      n === 3 ? String(Number(leg.qtyPerTranche) / 4) : leg.qtyPerTranche;
    await place(`mf1.${COMMIT8}.${i}`, leg.symbol, leg.side, qty, existing);
  }
}

// One US listed option contract, bought in the regular session, so the
// window contains a US listed fill beside the Deribit condors.
export async function usListed() {
  const symbol = process.env.US_SYMBOL ?? "";
  if (!/^[A-Z]{1,6}\d{6}[CP]\d{8}$/.test(symbol)) {
    throw new Error(`US_SYMBOL must be an OCC symbol, got "${symbol}"`);
  }
  const existing = DRY_RUN ? new Set<string>() : await existingClientOrderIds();
  await place(`mf1.${COMMIT8}.17`, symbol, "buy", "1", existing);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = process.argv[2] ?? "1";
  const run = arg === "us" ? usListed() : tranche(Number(arg) as 1 | 2 | 3);
  run.catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
