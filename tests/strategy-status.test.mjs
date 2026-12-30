import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {strategyStatus} from '../lib/strategyStatus.mjs';
const checked='2026-12-30T18:13:25Z';
const account={status:'connected',checked,worker:{state:'enabled',heartbeat:checked,enabled_symbols:['GLD','QQQ','SPY']}};
test('individual statuses follow the verified live symbol list',()=>{
  assert.equal(strategyStatus(account).count,3);
  const partial=strategyStatus({...account,worker:{...account.worker,enabled_symbols:['QQQ','SPY']}});
  assert.equal(partial.count,2);
  assert.equal(partial.lanes[2].state,'paused');
});
test('missing proof, expired snapshots and restrictions never signal enabled',()=>{
  for(const worker of [{state:'enabled'}, {...account.worker,heartbeat:'2026-12-30T18:00:00Z'}, {...account.worker,state:'paused'}])
    assert.ok(strategyStatus({...account,worker}).lanes.every(l=>l.state!=='enabled'));
  assert.equal(strategyStatus(account,true).count,null);
  assert.equal(strategyStatus({...account,blocked:true}).count,0);
});
test('only Markets includes the Alpaca paper panel',()=>{
  assert.doesNotMatch(readFileSync('components/LivePilotOperations.js','utf8'),/<MarketPaper /);
  assert.match(readFileSync('pages/my-plays/markets.js','utf8'),/<MarketPaper /);
});
