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
  const matched=admissions.filter(r=>r.venue===key&&r.version_approved!==false);
  const rows=matched.length?matched:(data.venues?.[key]?.allowed_strategies||[]).map(r=>typeof r==='string'?{strategy:r}:r);
  const entries=rows.map(row=>{
   let state='unknown',status='Configured · eligibility unavailable',reason='Fresh admission evidence is required.';
   if(!evidenceCurrent){status='Configured · status needs refresh';reason='Current strategy eligibility is not verified.';}
   else if(data.venues?.[key]?.effective_enabled===false || (key==='kalshi'&&data.kalshi_location_verification?.state==='expired')){
    state='held';status='Configured · execution held';
    const cause=data.venues?.[key]?.status_reason;
    reason=key==='kalshi'&&data.kalshi_location_verification?.state==='expired'?'Kalshi location verification expired. Renew before placing orders.':
     cause==='polymarket_order_post_forbidden'?'Polymarket rejected order authorization. Trading remains paused.':
     cause==='kalshi_trade_scope_or_location_unverified'?'Kalshi trading permission or location is unverified.':'Venue or account execution controls block new entries.';
   }
   else if(data.control?.kill_switch===true||data.control?.production_orders_enabled===false||data.accounts?.[key]?.enabled_for_new_orders===false||(Array.isArray(data.control?.enabled_venues)&&!data.control.enabled_venues.includes(key))){state='held';status='Configured · execution held';reason='Venue or account execution controls block new entries.';}
   else if(row.new_entries_held===true){state='held';status='Configured · held';reason=reasons[row.status]||'Admission checks are not complete. See Operations for the blocker.';}
   else if(row.version_approved===true&&row.new_entries_held===false){state='enabled';status='Entry policy enabled';reason=row.strategy_following_pilot_active?'Full-game moneyline · strategy-following pilot':row.experimental_pilot_active?'Full-game moneyline · experimental pilot':'Full-game moneyline · required admission checks passed';}
   return {...row,name:strategyName(row.strategy),model:row.model_name?row.model_name.replaceAll('_',' '):'Original selection rules',state,status,reason};
  }).sort((a,b)=>({enabled:0,held:1,unknown:2}[a.state]-{enabled:0,held:1,unknown:2}[b.state])||a.name.localeCompare(b.name));
  return {key,name:venueName(key),entries,venue:data.venues?.[key]||{}};
 });
 const entries=groups.flatMap(g=>g.entries);
 return {current,evidenceCurrent,groups,total:entries.length,enabled:entries.filter(r=>r.state==='enabled').length,held:entries.filter(r=>r.state==='held').length,unknown:entries.filter(r=>r.state==='unknown').length};
}
module.exports={configurations};
