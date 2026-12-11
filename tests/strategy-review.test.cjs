const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const exports_={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/StrategyReviewRegistry.js','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText,{exports:exports_,React,Date,Intl,Number,require});
const render=report=>renderToStaticMarkup(React.createElement(exports_.default,{report}));
test('unavailable evidence is unknown rather than an empty qualified registry',()=>{
 assert.match(render({source_status:'unavailable'}),/not available yet/);
});
test('venue results, overlapping populations and stale evidence stay explicit',()=>{
 const html=render({generated_at:1,rows:[{id:'a',venue:'kalshi',strategy:'C0',configured_for_live:true,status:'configured_gate_blocked',independent_games:50,paper:{net_units:-2,roi:-.04,stressed_roi:-.08},live_primary_label_only:{settled:3,net_usd:-1}}]});
 for(const text of ['snapshot is stale','current paper-profit gate blocks entry','50 independent games','-$1.00','exclusive primary intent','without removing the bookmaker margin'])assert.ok(html.toLowerCase().includes(text.toLowerCase()),text);
 assert.doesNotMatch(html,/<button|<form/);
});

test('admission hold and exact pinned version are visible without suggesting an account outage',()=>{
 const html=render({generated_at:Date.now()/1000,rows:[],admission_controls:{minimum_independent_games:100,minimum_net_edge:.02,calibration_status:'New orders held: calibration unverified',rows:[{venue:'polymarket_us',strategy:'Independent ML',model_name:'logistic_regression',model_version:'frozen-v1',status:'admission_calibration_unverified'}]}});
 for(const text of ['Moneylines only','100 independent venue games','2.0 percentage points','frozen-v1','calibration unverified','open-position management are unchanged'])assert.ok(html.includes(text),text);
});

test('previously inspected history cannot look like a passed prospective calibration test',()=>{
 const html=render({generated_at:Date.now()/1000,rows:[],forecast_validation:{candidates:[{candidate_id:'one',venue:'polymarket_us',model_version:'frozen',historical_verified_games:140,calibration_fit_games:100,historical_diagnostic_games:40,prospective_settled_games:0,required_holdout_games:100,pending_outcomes:0,status:'collecting'}]}});
 assert.ok(html.includes('140 historical forecasts verified'));
 assert.ok(html.includes('0 / 100 new independent settled validation games'));
 assert.ok(html.includes('Historical diagnostics do not count'));
});
