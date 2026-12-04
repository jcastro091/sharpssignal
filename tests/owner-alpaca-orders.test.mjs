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
