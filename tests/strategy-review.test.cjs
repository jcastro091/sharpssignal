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
