export function strategyStatus(account,expired=false) {
  const worker=account.worker;
  const raw=expired?'stale':account.status!=='connected'?'unknown':account.blocked?'restricted':worker?.state;
  const closed=worker?.market_closed===true && ['enabled','last_enabled'].includes(raw);
  const state=closed?'enabled':raw;
  const enabled=worker?.enabled_symbols;
  const age=Date.parse(account.checked)-Date.parse(worker?.heartbeat);
  const verified=state==='enabled' && age>=-5000 && (closed || age<=240000) && Array.isArray(enabled)
    && enabled.every(s=>['QQQ','SPY','GLD'].includes(s));
  const lanes=['QQQ','SPY','GLD'].map(symbol=>({
    symbol,state:state!=='enabled'?state:!verified?'unknown':enabled.includes(symbol)?'enabled':'paused'
  }));
  return {lanes,marketClosed:closed && verified,count:verified?lanes.filter(l=>l.state==='enabled').length:['paused','daily_stop','restricted','awaiting_validation','awaiting_activation'].includes(state)?0:null};
}

export function strategyHeading({marketClosed,count}) {
  if (marketClosed && Number.isInteger(count)) return 'Market closed · '+count+' of 3 strategies enabled';
  return 'Live strategies · '+(count===null?'Status unverified':count+' of 3 enabled');
}
