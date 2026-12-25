const OWNER_EMAIL = 'sharpssignal@gmail.com';
const ORDER_LIMIT = 100;

export function canViewAlpacaOrders(user) {
  return Boolean(user?.id && user.email_confirmed_at
    && String(user.email).toLowerCase() === OWNER_EMAIL);
}

export async function ownerAlpacaOrders(env = process.env, request = fetch) {
  const mode = env.MY_PLAYS_ALPACA_MODE;
  if (!mode) return {status: 'disconnected'};
  if (mode !== 'live' && mode !== 'paper') return {status: 'unavailable'};

  const prefix = 'BROKER_ALPACA_' + mode.toUpperCase() + '_';
  const accountId = env[prefix + 'ACCOUNT_ID'];
  const key = env[prefix + 'KEY_ID'];
  const secret = env[prefix + 'SECRET_KEY'];
  if (!accountId || !key || !secret) return {status: 'disconnected'};

  const host = mode === 'live' ? 'https://api.alpaca.markets' : 'https://paper-api.alpaca.markets';
  const options = {
    headers: {'APCA-API-KEY-ID': key, 'APCA-API-SECRET-KEY': secret},
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  };

  async function get(path) {
    const response = await request(host + path, options);
    if (!response.ok) throw new Error('Alpaca request failed');
    return response.json();
  }

  try {
    const account = await get('/v2/account');
    if (account.id !== accountId || account.currency !== 'USD') {
      return {status: 'unavailable'};
    }
    const orders = await get('/v2/orders?status=all&direction=desc&limit=' + ORDER_LIMIT);
    if (!Array.isArray(orders)) return {status: 'unavailable'};
    return {
      status: 'connected',
      mode,
      buyingPower: account.buying_power ?? null,
      restrictions: [account.trading_blocked, account.account_blocked, account.trade_suspended_by_user].includes(true)
        ? 'blocked'
        : account.status === 'ACTIVE' && account.trading_blocked === false &&
          account.account_blocked === false && account.trade_suspended_by_user === false
          ? 'clear' : 'unknown',
      cash: account.cash,
      equity: account.equity,
      hasMore: orders.length >= ORDER_LIMIT,
      orders: orders.map(order => ({
        id: order.id,
        symbol: order.symbol,
        side: order.side,
        status: order.status,
        quantity: order.qty,
        filledQuantity: order.filled_qty,
        filledPrice: order.filled_avg_price,
        submittedAt: order.submitted_at,
      })),
    };
  } catch {
    return {status: 'unavailable'};
  }
}

export async function liveAccount(token, request=fetch) {
  const unavailable={status:'unavailable'};
  if (!token) return unavailable;
  try {
    const result=await request('https://so7xtox53zyuwykjer64yh3mgu0kthlb.lambda-url.us-east-2.on.aws/',{
      headers:{Authorization:'Bearer '+token},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(14000)
    });
    if (!result.ok) return unavailable;
    const body=await result.json();
    return body.mode==='live' && body.status==='connected' && body.worker && Number.isFinite(Date.parse(body.checked))
      ? body : unavailable;
  } catch { return unavailable; }
}
