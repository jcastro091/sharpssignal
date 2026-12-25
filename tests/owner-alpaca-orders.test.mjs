import assert from 'node:assert/strict';
import test from 'node:test';
import {canViewAlpacaOrders, ownerAlpacaOrders} from '../lib/ownerAlpacaOrders.mjs';

const env = {
  MY_PLAYS_ALPACA_MODE: 'paper',
  BROKER_ALPACA_PAPER_ACCOUNT_ID: 'expected-account',
  BROKER_ALPACA_PAPER_KEY_ID: 'example-key',
  BROKER_ALPACA_PAPER_SECRET_KEY: 'example-secret',
};

test('market account activity is restricted to the confirmed owner', () => {
  const owner = {id: 'user', email: 'SharpsSignal@gmail.com', email_confirmed_at: 'confirmed'};
  assert.equal(canViewAlpacaOrders(owner), true);
  assert.equal(canViewAlpacaOrders({...owner, email: 'someone@example.com'}), false);
  assert.equal(canViewAlpacaOrders({...owner, email_confirmed_at: null}), false);
});

test('selects the paper host and exposes fractional fills without returning secrets', async () => {
  const calls = [];
  const result = await ownerAlpacaOrders(env, async (url, options) => {
    calls.push(url);
    assert.equal(options.method, undefined);
    assert.equal(options.redirect, 'error');
    const payload = calls.length === 1
      ? {id: 'expected-account', currency: 'USD', cash: '5.00', equity: '10.01'}
      : [{id: 'order', symbol: 'QQQ', side: 'buy', status: 'filled',
          qty: '0.0075', filled_qty: '0.0075', filled_avg_price: '657.0123', submitted_at: null}];
    return Response.json(payload);
  });
  assert.deepEqual(calls, [
    'https://paper-api.alpaca.markets/v2/account',
    'https://paper-api.alpaca.markets/v2/orders?status=all&direction=desc&limit=100',
  ]);
  assert.equal(result.mode, 'paper');
  assert.equal(result.orders[0].filledQuantity, '0.0075');
  assert.equal(result.cash, '5.00');
  assert.ok(!JSON.stringify(result).includes('example-secret'));
});

test('rejects mismatched accounts before loading orders', async () => {
  let calls = 0;
  const result = await ownerAlpacaOrders(env, async () => {
    calls++;
    return Response.json({id: 'wrong-account', currency: 'USD'});
  });
  assert.equal(calls, 1);
  assert.deepEqual(result, {status: 'unavailable'});
});

test('missing live credentials cannot fall back to paper', async () => {
  const result = await ownerAlpacaOrders({...env, MY_PLAYS_ALPACA_MODE: 'live'}, () => {
    assert.fail('should not contact Alpaca');
  });
  assert.deepEqual(result, {status: 'disconnected'});
});

test('live account flags are independent from read access and buying power', async () => {
  const live = {MY_PLAYS_ALPACA_MODE: 'live', BROKER_ALPACA_LIVE_KEY_ID: 'test',
    BROKER_ALPACA_LIVE_SECRET_KEY: 'test', BROKER_ALPACA_LIVE_ACCOUNT_ID: 'expected'};
  for (const [flags, expected] of [[{}, 'clear'], [{trading_blocked: true}, 'blocked'],
    [{account_blocked: true}, 'blocked'], [{trade_suspended_by_user: true}, 'blocked'],
    [{status: 'PENDING'}, 'unknown'], [{account_blocked: null}, 'unknown']]) {
    const data = await ownerAlpacaOrders(live, async url => Response.json(url.endsWith('/account')
      ? {id: 'expected', currency: 'USD', status: 'ACTIVE', buying_power: '100.00',
        account_blocked: false, trading_blocked: false, trade_suspended_by_user: false, ...flags}
      : []));
    assert.equal(data.restrictions, expected);
    assert.equal(data.buyingPower, '100.00');
    assert.equal(data.mode, 'live');
  }
});

test('live view rejects missing auth, paper and non-success responses', async () => {
  const {liveAccount}=await import('../lib/ownerAlpacaOrders.mjs');
  assert.equal((await liveAccount(null,()=>assert.fail())).status,'unavailable');
  for(const response of [Response.json({}, {status:403}),Response.json({mode:'paper',status:'connected'})]){
    assert.equal((await liveAccount('mock',async()=>response)).status,'unavailable');
  }
});
test('verified session stays server side and no recent-order cutoff applies', async () => {
  const {liveAccount}=await import('../lib/ownerAlpacaOrders.mjs');
  const result=await liveAccount('mock',async(url,options)=>{
    assert.equal(options.headers.Authorization,'Bearer mock');
    assert.equal(options.cache,'no-store');
    assert.equal(options.redirect,'error');
    return Response.json({status:'connected',mode:'live',checked:new Date().toISOString(),
      worker:{state:'enabled'},history:{fills:Array(125).fill({symbol:'QQQ'})}});
  });
  assert.equal(result.history.fills.length,125);
  assert.equal(result.worker.state,'enabled');
  assert.ok(!JSON.stringify(result).includes('mock'));
});
