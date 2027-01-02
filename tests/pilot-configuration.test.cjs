const test=require('node:test'),assert=require('node:assert/strict');
const {configurations}=require('../lib/pilotConfiguration.cjs');
function fixture(){
 const original=venue=>({venue,owner_state:'enabled',policy_selected:true,category:'strategy',strategy:'C0',version_approved:true,new_entries_held:false,strategy_following_pilot_active:true});
 const held=venue=>({...original(venue),category:'filtered_ml',model_name:'gradient_boosting',model_version:'frozen-filter',new_entries_held:true,strategy_following_pilot_active:false,status:'admission_independent_sample_below_minimum'});
 return {current:true,generated_at:1000,venues:{kalshi:{account_verified:true,effective_enabled:true},polymarket_us:{account_verified:true,effective_enabled:true}},strategy_review:{generated_at:1000,all_review_sources_current:true,admission_controls:{rows:[original('kalshi'),held('kalshi'),original('polymarket_us'),held('polymarket_us'),{...original('polymarket_us'),category:'independent_ml',strategy:'Independent ML',model_name:'logistic_regression',model_version:'frozen-independent'}]}}};
}
test('five configured scopes show the three enabled pilots and two held versions per venue',()=>{
 const data=fixture(),before=JSON.stringify(data),s=configurations(data,1001);
 assert.deepEqual([s.total,s.enabled,s.held,s.unknown],[5,3,2,0]);
 assert.deepEqual(s.groups.map(g=>[g.name,g.entries.filter(r=>r.state==='enabled').length,g.entries.length]),[['Kalshi',1,2],['Polymarket US',2,3]]);
 assert.equal(s.groups[0].entries[0].name,'Price value');
 assert.equal(s.groups[0].entries[1].model,'gradient boosting');
 assert.match(s.groups[0].entries[1].reason,/sample below/);
 assert.equal(s.groups[1].entries.find(r=>r.name==='Independent ML').model_version,'frozen-independent');
 assert.equal(JSON.stringify(data),before);
});
test('stale, future and unavailable source evidence cannot look enabled',()=>{
 for(const change of [{generated_at:1},{generated_at:1002},{current:false}]){
  const s=configurations({...fixture(),...change},1001);assert.equal(s.enabled,0);assert.equal(s.unknown,5);
 }
 const data=fixture();data.strategy_review.generated_at=1;
 assert.equal(configurations(data,1001).enabled,0);
 data.strategy_review.generated_at=1000;data.strategy_review.all_review_sources_current=false;
 assert.equal(configurations(data,1001).enabled,0);
});
test('configured allowlist without admission remains unknown and retains model labels',()=>{
 const d=fixture();delete d.strategy_review.admission_controls;d.venues.kalshi.allowed_strategies=[{strategy:'C0',model_name:'gradient_boosting'}];
 const s=configurations(d,1001);assert.equal(s.enabled,0);assert.equal(s.unknown,1);assert.equal(s.groups[0].entries[0].model,'gradient boosting');
 assert.equal(configurations({},1001).total,0);
});
test('global and venue execution holds override otherwise enabled admission',()=>{
 for(const control of [{kill_switch:true},{production_orders_enabled:false},{enabled_venues:[]}])assert.equal(configurations({...fixture(),control},1001).enabled,0);
 const s=configurations({...fixture(),accounts:{kalshi:{enabled_for_new_orders:false}}},1001);
 assert.equal(s.groups[0].entries[0].state,'held');assert.equal(s.groups[1].entries.filter(r=>r.state==='enabled').length,2);
});
test('missing or unapproved eligibility never grants an enabled label',()=>{
 const d=fixture();const row=d.strategy_review.admission_controls.rows[0];delete row.new_entries_held;
 assert.equal(configurations(d,1001).enabled,2);row.new_entries_held=false;row.version_approved=false;
 assert.equal(configurations(d,1001).enabled,2);
 assert.equal(configurations(d,1001).total,4,'unapproved replacement is not a configured pin');
});
test('rendered venue cards name held models and make counts unambiguous without trade controls',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');const exports_={};
 function component(name){
  const target={};
  const code=ts.transpileModule(fs.readFileSync('components/'+name+'.js','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText;
  vm.runInNewContext(code,{exports:target,React,Intl,Date,require:path=>path==='./ExecutionParity'?component('ExecutionParity'):require(path)});
  return target;
 }
 exports_.default=component('LivePilotOperations').default;
 const data=fixture();data.generated_at=Date.now()/1000;data.strategy_review.generated_at=data.generated_at;
 const html=renderToStaticMarkup(React.createElement(exports_.default,{data}));
 for(const text of ['5 venue/strategy configurations','3 entry policies enabled','2 held','Kalshi strategy configurations','Polymarket US strategy configurations','gradient boosting','logistic regression','Configured · held','Entry policy enabled','Owner pauses','read-only'])assert.ok(html.includes(text),text);
 assert.match(html,/awaiting a fresh report/);
 const week={paper:1,quoted:1,submitted:0,filled:0,misses:[{game:'A at B',side:'A',market:'h2h',reason:'account_not_enabled',models:['original'],at:data.generated_at}]};
 data.parity={at:data.generated_at,date:'2026-12-23',venues:{polymarket_us:{week,yesterday:week,markets:[]}},cap_replay:[]};
 const review=renderToStaticMarkup(React.createElement(exports_.default,{data}));
 for(const phrase of ['paper to live','account not enabled','A at B','Review 1 without a fill','daily spending replay'])assert.ok(review.includes(phrase),phrase);
 assert.doesNotMatch(html,/2 of 5|<button|<form/);
});
test('live reader venue blocks override strategy admission and show the reason',()=>{
 const d=fixture();
 d.control={enabled_venues:['kalshi']};
 d.venues.kalshi={effective_enabled:false};
 d.kalshi_location_verification={state:'expired'};
 d.venues.polymarket_us={effective_enabled:false,status_reason:'polymarket_order_post_forbidden'};
 const view=configurations(d,1001);
 assert.equal(view.enabled,0);assert.equal(view.held,5);
 assert.match(view.groups[0].entries[0].reason,/expired/);
 assert.match(view.groups[1].entries[0].reason,/paused/);
 delete d.kalshi_location_verification;
 assert.equal(configurations(d,1001).enabled,0);
});
test('connected accounts do not override the owner pause or venue rejection',()=>{
 const d=fixture();
 for(const r of d.strategy_review.admission_controls.rows)if(r.venue==='kalshi')r.owner_state='paused';
 d.venues.polymarket_us.effective_enabled=false;
 d.venues.polymarket_us.status_reason='polymarket_order_post_forbidden';
 const v=configurations(d,1001);
 assert.equal(v.enabled,0);
 assert.equal(v.groups[0].connection,'Connected');
 assert.equal(v.groups[0].orders,'Paused by owner');
 assert.equal(v.groups[1].entries.filter(x=>x.selected).length,3);
 assert.equal(v.groups[1].orders,'Paused by venue authorization');
 assert.equal(configurations(d,1300).groups[0].connection,'Connection unknown');
});
test('missing switch, policy or account evidence cannot enable a strategy',()=>{
 for(const field of ['owner_state','policy_selected']){
  const d=fixture();delete d.strategy_review.admission_controls.rows[0][field];
  assert.equal(configurations(d,1001).enabled,2);
 }
 const d=fixture();delete d.venues.kalshi.account_verified;
 assert.equal(configurations(d,1001).enabled,2);
});

test('moneyline hold does not block approved lines or override the owner',()=>{
 const data=fixture(),row=data.strategy_review.admission_controls.rows[2];
 row.new_entries_held=true;
 row.market_status={h2h:'admission_price_stress_not_positive',spreads:'admission_strategy_following_ready_quote_safety_still_required'};
 row.market_evidence={spreads:{settled:3,roi:.2,stressed_roi:.18,stress_cents:1}};
 function check(){return configurations(data,1001).groups.find(g=>g.key==='polymarket_us').entries.find(r=>r.strategy==='C0'&&!r.model_name)}
 assert.equal(check().status,'1 of 3 markets enabled');
 row.owner_state='paused';
 assert.equal(check().markets.some(m=>m.enabled),false);
});
test('sport research is matched by exact model, stays read-only and expires',()=>{
 const d=fixture(),report=d.strategy_review,r=report.admission_controls.rows[0];
 r.owner_state='paused';
 report.rows=[{...r,configured_for_live:true,market_evidence:{h2h:{paper:{settled:7}}},sport_market_evidence:[{sport:'basketball_nba',market:'h2h',performance:{settled:7}}]}];
 const entry=now=>configurations(d,now).groups[0].entries[0];
 assert.equal(entry(1000).status,'Owner paused');
 assert.equal(entry(1000).research[0].sports.length,1);
 assert.equal(entry(1000).research[1].sports.length,0);
 assert.equal(entry(1200).research.length,0);
 report.rows[0].model_version='other';
 assert.equal(entry(1000).research.length,0);
});

test('negative stress is research only when current admission permits net positive ROI',()=>{
 const d=fixture(),a=d.strategy_review.admission_controls,row=a.rows[2];
 a.require_positive_stressed_roi=false;
 row.market_status={h2h:'admission_strategy_following_ready_quote_safety_still_required'};
 row.market_evidence={h2h:{roi:.01,settled:30,stressed_roi:-.01,stress_cents:1}};
 const enabled=()=>configurations(d,1001).groups.find(g=>g.key==='polymarket_us').entries.find(r=>r.strategy==='C0'&&!r.model_name).markets[0].enabled;
 assert.equal(enabled(),true);
 for(const roi of [0,-.01,null,undefined]){row.market_evidence.h2h.roi=roi;assert.equal(enabled(),false);}
});


test('Kalshi reports zero to three markets using independent decisions',()=>{
 const d=fixture(),a=d.strategy_review.admission_controls,r=a.rows[0];
 a.require_positive_stressed_roi=false;
 r.market_status={};r.market_evidence={};
 const view=()=>configurations(d,1001).groups.find(g=>g.key==='kalshi').entries.find(x=>!x.model_name);
 let n=0;
 for(const m of ['h2h','spreads','totals']){
   assert.equal(view().status,n+' of 3 markets enabled');
   r.market_status[m]='admission_strategy_following_ready_quote_safety_still_required';
   r.market_evidence[m]={settled:20,roi:.0019};n++;
 }
 assert.equal(view().status,'3 of 3 markets enabled');
 r.owner_state='paused';assert.equal(view().markets.some(x=>x.enabled),false);
});
