// Presentation of reported admission state only. Never authorizes or changes trading.
const {strategyName}=require('./strategyNames.cjs');
const venueName=key=>({kalshi:'Kalshi',polymarket_us:'Polymarket US'}[key]||key);
const reasons={admission_independent_sample_below_minimum:'Moneyline sample below required minimum',admission_price_stress_not_positive:'Price-stress check not passed',admission_calibration_unverified:'Win-probability validation incomplete',admission_paper_profit_not_positive:'Positive moneyline paper results required',admission_evidence_stale:'Strategy evidence needs refresh',admission_venue_model_version_not_approved:'Model version not approved'};
function configurations(data,now=Date.now()/1000){
 const age=now-data.generated_at,current=data.current===true&&Number.isFinite(age)&&age>=0&&age<=180;
 const report=data.strategy_review||{},reviewAge=now-report.generated_at;
 const evidenceCurrent=current&&Number.isFinite(reviewAge)&&reviewAge>=0&&reviewAge<=900&&report.all_review_sources_current===true;
 const admissions=report.admission_controls?.rows||[];
 const venues=[...new Set([...Object.keys(data.venues||{}),...admissions.map(r=>r.venue)])];
 const groups=venues.map(key=>{
  const venue=data.venues?.[key]||{};
  const connected=current&&venue.account_verified===true;
  const connection=connected?'Connected':current?'Account read unverified':'Connection unknown';
  const blocked=data.control?.kill_switch===true||data.control?.production_orders_enabled===false||data.accounts?.[key]?.enabled_for_new_orders===false||(Array.isArray(data.control?.enabled_venues)&&!data.control.enabled_venues.includes(key));
  const matched=admissions.filter(r=>r.venue===key&&r.version_approved!==false);
  const rows=matched.length?matched:(data.venues?.[key]?.allowed_strategies||[]).map(r=>typeof r==='string'?{strategy:r}:r);
  const entries=rows.map(row=>{
   let state='unknown',status='Configured · eligibility unavailable',reason='Fresh admission evidence is required.';
   if(!evidenceCurrent){status='Configured · status needs refresh';reason='Current strategy eligibility is not verified.';}
   else if(row.owner_state==='paused'){state='held';status='Owner paused';reason='New entries are paused. Paper tracking continues.';}
   else if(row.policy_selected===false){state='held';status='Outside live policy';reason='This version is not selected for live trading.';}
   else if(data.venues?.[key]?.effective_enabled===false || (key==='kalshi'&&data.kalshi_location_verification?.state==='expired')){
    state='held';status='Configured · execution held';
    const cause=data.venues?.[key]?.status_reason;
    reason=key==='kalshi'&&data.kalshi_location_verification?.state==='expired'?'Kalshi location verification expired. Renew before placing orders.':
     cause==='polymarket_order_post_forbidden'?'Polymarket rejected order authorization. Trading remains paused.':
     cause==='kalshi_trade_scope_or_location_unverified'?'Kalshi trading permission or location is unverified.':'Venue or account execution controls block new entries.';
   }
   else if(blocked){state='held';status='Configured · execution held';reason='Venue or account execution controls block new entries.';}
   else if(row.new_entries_held===true){state='held';status='Configured · held';reason=reasons[row.status]||'Admission checks are not complete. See Operations for the blocker.';}
   else if(!connected||venue.effective_enabled!==true||row.owner_state!=='enabled'||row.policy_selected!==true){reason='Waiting for current account, permission and strategy checks.';}
   else if(row.version_approved===true&&row.new_entries_held===false){state='enabled';status='Entry policy enabled';reason=row.strategy_following_pilot_active?'Full-game moneyline · strategy-following pilot':row.experimental_pilot_active?'Full-game moneyline · experimental pilot':'Full-game moneyline · required admission checks passed';}
   const markets=key==='polymarket_us'&&row.strategy==='C0'&&row.market_status&&evidenceCurrent
     ? Object.entries({h2h:'Moneyline',spreads:'Spreads',totals:'Totals'}).map(([market,label])=>{
       const proof=row.market_evidence?.[market],code=row.market_status[market];
       const eligible=code==='admission_strategy_following_ready_quote_safety_still_required' &&
         Number.isFinite(proof?.roi) && proof.roi>0 && proof.settled>0 && (report.admission_controls.require_positive_stressed_roi===false || proof.stressed_roi>0);
       const enabled=eligible&&connected&&!blocked&&venue.effective_enabled===true&&row.version_approved===true&&row.owner_state==='enabled'&&row.policy_selected===true;
       const why=enabled?'Enabled':row.owner_state==='paused'?'Owner paused':!proof?.settled?'Awaiting evidence':
         proof.roi<=0?'Held - paper ROI':code==='admission_price_stress_not_positive'&&proof.stressed_roi<=0&&Number.isFinite(proof.stressed_roi)?'Held - price stress':
         eligible?'Held - check controls':'Awaiting checks';
       return {market,label,proof,enabled,why};
     }):[];
   if(markets.length&&connected&&!blocked&&venue.effective_enabled===true&&row.owner_state==='enabled'&&row.policy_selected===true&&row.version_approved===true){
     const active=markets.filter(m=>m.enabled);
     state=active.length?'enabled':'held';
     status=active.length?active.length+' of 3 markets enabled':'Armed - awaiting checks';
     reason=active.length?'Enabled for '+active.map(m=>m.label.toLowerCase()).join(', ')+'.':'Owner switch on. Each market qualifies separately.';
   }
   const minimum=report.admission_controls?.minimum_independent_games;
   const sample=row.status==='admission_independent_sample_below_minimum'&&Number.isFinite(minimum)&&Number.isFinite(row.market_independent_games);
   const gate=sample?String(row.market_independent_games)+' of '+minimum+' independent games':reasons[row.status];
   const selected=evidenceCurrent&&row.owner_state==='enabled'&&row.policy_selected===true;
   const matches=evidenceCurrent&&Array.isArray(report.rows)?report.rows.filter(x=>x.configured_for_live===true&&
     ['venue','category','strategy','model_name','model_version'].every(k=>(x[k]??null)===(row[k]??null))):[];
   const review=matches.length===1?matches[0]:null;
   const research=review?Object.entries({h2h:'Moneyline',spreads:'Spreads',totals:'Totals'}).map(([market,label])=>({
     market,label,paper:review.market_evidence?.[market]?.paper,
     sports:(review.sport_market_evidence||[]).filter(x=>x.market===market&&x.performance)
   })):[];
   return {...row,research,markets,selected,gate:!markets.length&&evidenceCurrent&&gate&&gate!==reason?gate:null,name:strategyName(row.strategy),model:row.model_name?row.model_name.replaceAll('_',' '):'Original selection rules',state,status,reason};
  }).sort((a,b)=>({enabled:0,held:1,unknown:2}[a.state]-{enabled:0,held:1,unknown:2}[b.state])||a.name.localeCompare(b.name));
  const allPaused=evidenceCurrent&&entries.length>0&&entries.every(r=>r.owner_state==='paused');
  const orders=!current?'Status unknown':allPaused?'Paused by owner':
   venue.status_reason==='polymarket_order_post_forbidden'?'Paused by venue authorization':
   blocked||venue.effective_enabled===false?'Execution held':
   entries.some(r=>r.state==='enabled')?'Enabled':entries.some(r=>r.state==='unknown')||!entries.length?'Status unknown':'No eligible strategies';
  return {key,name:venueName(key),entries,venue,connected,connection,orders};
 });
 const entries=groups.flatMap(g=>g.entries);
 return {current,evidenceCurrent,groups,total:entries.length,enabled:entries.filter(r=>r.state==='enabled').length,held:entries.filter(r=>r.state==='held').length,unknown:entries.filter(r=>r.state==='unknown').length};
}
module.exports={configurations};
