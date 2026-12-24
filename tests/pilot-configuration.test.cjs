const test=require('node:test'),assert=require('node:assert/strict');
const {configurations}=require('../lib/pilotConfiguration.cjs');
function fixture(){
 const original=venue=>({venue,category:'strategy',strategy:'C0',version_approved:true,new_entries_held:false,strategy_following_pilot_active:true});
 const held=venue=>({...original(venue),category:'filtered_ml',model_name:'gradient_boosting',model_version:'frozen-filter',new_entries_held:true,strategy_following_pilot_active:false,status:'admission_independent_sample_below_minimum'});
 return {current:true,generated_at:1000,venues:{kalshi:{},polymarket_us:{}},strategy_review:{generated_at:1000,all_review_sources_current:true,admission_controls:{rows:[original('kalshi'),held('kalshi'),original('polymarket_us'),held('polymarket_us'),{...original('polymarket_us'),category:'independent_ml',strategy:'Independent ML',model_name:'logistic_regression',model_version:'frozen-independent'}]}}};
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
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/LivePilotOperations.js','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText,{exports:exports_,React,Intl,Date,require});
 const data=fixture();data.generated_at=Date.now()/1000;data.strategy_review.generated_at=data.generated_at;
 const html=renderToStaticMarkup(React.createElement(exports_.default,{data}));
 for(const text of ['5 venue/strategy configurations','3 entry policies enabled','2 held','Kalshi strategy configurations','Polymarket US strategy configurations','gradient boosting','logistic regression','Configured · held','Entry policy enabled','Owner pauses','read-only'])assert.ok(html.includes(text),text);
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
