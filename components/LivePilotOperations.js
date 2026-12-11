import {strategyName} from '../lib/strategyNames.cjs';
const usd=v=>v==null?'Unknown':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(v));
export default function LivePilotOperations({data}){
 if(!data)return null;
 const age=Date.now()/1000-data.generated_at;
 const current=data.current===true&&Number.isFinite(age)&&age>=0&&age<=180;
 const rows=data.strategy_review?.admission_controls?.rows||[];
 const held=rows.filter(row=>row.new_entries_held===true).length;
 return <section className="live-pilot-operations" style={{border:'1px solid #d7e5de',borderRadius:16,padding:24,background:'#f5f9f6',margin:'24px 0'}} aria-label="Automated betting status">
  <h2>Automated betting</h2><p><strong>{current?'Runner heartbeat current':'Runner status needs refresh'}</strong> · {rows.length?`${held} of ${rows.length} configured venue strategies held for new entries`:'Strategy eligibility unavailable'}</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:16}}>{Object.entries(data.venues||{}).map(([key,v])=><article key={key} style={{background:'white',padding:16,borderRadius:12}}><h3>{key==='kalshi'?'Kalshi':key==='polymarket_us'?'Polymarket US':key}</h3><p>Cash {usd(v.cash_usd)} · Unit {usd(v.unit_and_caps?.unit_cash)}</p><p>{(v.allowed_strategies||[]).map(r=>strategyName(typeof r==='string'?r:r.strategy)).join(' · ')||'Strategy policy unavailable'}</p></article>)}</div>
  <p>Review progress, qualification checks and owner decisions now live in Operations. Existing betting limits and safety checks remain enforced.</p>
  <a href="https://sharpssignal-sports-backend.vercel.app/api/dashboard#readiness" style={{display:'inline-block',padding:'12px 18px',borderRadius:8,background:'#145e4b',color:'white',fontWeight:600}}>Open strategy readiness →</a>
  <p><small>Owner sign-in required. Existing positions continue to be managed; this summary does not place bets.</small></p>
 </section>;
}
