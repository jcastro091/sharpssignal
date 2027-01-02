import ExecutionParity from './ExecutionParity';
import {configurations} from '../lib/pilotConfiguration.cjs';
const usd=v=>v==null?'Unknown':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(v));
const colors={enabled:{background:'#e4f3eb',color:'#18543b'},held:{background:'#fff2d8',color:'#77520a'},unknown:{background:'#edf0f3',color:'#435363'}};
export default function LivePilotOperations({data}){
 if(!data)return null;
 const summary=configurations(data);
 return <section className="live-pilot-operations" style={{border:'1px solid #d7e5de',borderRadius:16,padding:24,background:'#f5f9f6',margin:'24px 0'}} aria-label="Automated betting status">
  <h2>Automated betting · strategies by venue</h2>
  <p><strong>{summary.current?'Runner heartbeat current':'Runner status needs refresh'}</strong>{summary.current&&<> · Checked {new Date(data.generated_at*1000).toLocaleString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit',second:'2-digit'})} ET</>}</p>
  <p aria-live="polite">{summary.total?<><strong>{summary.total} venue/strategy configurations</strong> · {summary.enabled} entry policies enabled · {summary.held} held{summary.unknown>0?` · ${summary.unknown} awaiting verified status`:''}</>:'Strategy eligibility unavailable'}</p>
  <p>Connected means the account read succeeded. A strategy can place new orders only when venue permissions, owner settings and strategy checks all pass.</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,280px),1fr))',gap:16}}>{summary.groups.map(group=><article key={group.key} style={{background:'white',padding:16,borderRadius:12,minWidth:0}} aria-label={`${group.name} strategy configurations`}>
   <h3>{group.name}</h3>
   <div style={{display:'grid',gridTemplateColumns:'auto 1fr',gap:'8px 12px',alignItems:'baseline',paddingBottom:8}}>
    <span>Account</span><strong style={{color:group.connected?'#18543b':'#77520a'}}>{group.connection}</strong>
    <span>New orders</span><strong style={{color:group.orders==='Enabled'?'#18543b':'#77520a'}}>{group.orders}</strong>
   </div>
   <p>Cash {usd(group.venue.cash_usd)} · Unit {usd(group.venue.unit_and_caps?.unit_cash)}</p>
   <p>{summary.evidenceCurrent&&group.entries.every(r=>['enabled','paused'].includes(r.owner_state))&&<span>{group.entries.filter(r=>r.selected).length} selected · </span>}<strong>{group.entries.filter(r=>r.state==='enabled').length} enabled</strong> / {group.entries.length} configured</p>
   <ul style={{listStyle:'none',padding:0,margin:0}}>{group.entries.map((row,index)=><li key={index} style={{borderTop:'1px solid #e2eae5',padding:'14px 0',overflowWrap:'anywhere'}}>
    <strong style={{display:'block'}}>{row.name}</strong><span style={{display:'block',margin:'4px 0 8px',color:'#52665c'}}>{row.model}</span>
    <span style={{...colors[row.state],display:'inline-block',borderRadius:6,padding:'4px 8px',fontSize:13,fontWeight:600}}>{row.status}</span>
    {row.selected&&row.state==='held'&&<small style={{marginLeft:8}}>Selected</small>}
    <p style={{margin:'8px 0 0',fontSize:14}}>{row.reason}</p>
    {row.gate&&<small style={{display:'block',marginTop:6}}>{row.gate}</small>}
    {row.markets?.length>0&&<div style={{marginTop:10}}>
      {row.markets.map(m=><div key={m.market} style={{padding:'8px 0',borderTop:'1px solid #e2eae5'}}>
        <div style={{display:'flex',justifyContent:'space-between',flexWrap:'wrap',gap:4,fontSize:14}}>
          <strong>{m.label}</strong><strong style={{color:m.enabled?'#18543b':'#77520a'}}>{m.why}</strong>
        </div>
        {m.proof?.stress_cents===1&&<small style={{display:'block',lineHeight:1.7}}>
          {m.proof.settled} settled{m.proof.settled<10?' (small sample)':''}
          <br/>After-fee paper ROI {stressPct(m.proof.roi)} · +1¢ research {stressPct(m.proof.stressed_roi)} · +2¢ research {stressPct(m.proof.research_roi_2c)}
        </small>}
      </div>)}
    </div>}
    {row.research?.length>0&&<div style={{marginTop:10}}>
      {row.venue==='kalshi'&&<small>Paper research only. Grading may use game scores as a proxy for settlement.</small>}
      {row.research.map(({market,label,paper,sports})=><div key={market} style={{marginTop:8}}>
        {row.venue==='kalshi'&&<div style={{borderTop:'1px solid #e2eae5',paddingTop:8}}>
          <strong>{label}</strong> &middot; {row.owner_state==='paused'?'Owner paused':market==='h2h'?row.status:'Paper only'}
          <br/><small>{paper?.settled??'Unknown'} settled &middot; After-fee paper ROI {stressPct(paper?.roi)} &middot; +1&cent; research {stressPct(row.market_evidence?.[market]?.stressed_roi)} &middot; +2&cent; research {stressPct(paper?.stressed_roi)}</small>
        </div>}
        <details><summary style={{cursor:'pointer',fontSize:14}}>{label} by sport &middot; paper research</summary>
          <small>+2&cent; scenario. Sport results do not control orders.</small>
          {sports.map(({sport,performance:p})=><div key={sport} style={{padding:'6px 0',fontSize:13}}>
            <b>{sport.split('_').slice(-1)[0].toUpperCase()}</b> &middot; {p.settled} settled{p.settled<10?' (small sample)':''}
            <br/>Paper ROI {stressPct(p.roi)} &middot; +2&cent; {stressPct(p.stressed_roi)}
          </div>)}
          {!sports.length&&<p>No sport evidence available.</p>}
        </details>
      </div>)}
    </div>}
    {!row.research?.length&&!row.markets?.length&&summary.evidenceCurrent&&Number.isFinite(row.market_stressed_roi)&&<small style={{display:'block',marginTop:6}}>Paper ROI after price stress {(100*row.market_stressed_roi).toFixed(2)}%</small>}
    {row.model_version&&<details style={{marginTop:8}}><summary>Model version</summary><small>{row.model_version}</small></details>}
   </li>)}</ul>{!group.entries.length&&<p>Strategy configuration unavailable.</p>}
  </article>)}</div>
  <p>New entries require positive after-fee paper ROI and a price at or below the reference. Both stress scenarios are research only. Entry policy status is not a confirmed bet. Owner pauses, account eligibility, fresh executable prices, fees and all betting limits still apply to every order. Existing positions continue to be managed.</p>
  <a href="https://sharpssignal-sports-backend.vercel.app/api/dashboard#readiness" style={{display:'inline-block',padding:'12px 18px',borderRadius:8,background:'#145e4b',color:'white',fontWeight:600}}>Open strategy readiness →</a>
  <p><small>Owner sign-in required. Research validation continues separately. This summary is read-only and does not place bets or change approvals.</small></p>

  <ExecutionParity report={data.parity} current={summary.current}/>
 </section>;
}

export function MarketPaper({report}){
 const label=r=>r.symbol+' · '+r.family.replaceAll('_',' ').replace('vwap','VWAP');
 const when=t=>new Date(t).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET';
 return <section aria-label="Alpaca paper plays" style={{background:'white',padding:18,borderRadius:12,marginTop:18}}>
  <h3>Paper performance · Simulated trades</h3>
  {!report?.leaders?.length?<p>Strategy paper records are unavailable.</p>:<>
   <p>Top three equity strategies by simulated net dollars in the October 15 observation group. Excluded from funded returns. Updated {when(report.asOf)}.</p>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,200px),1fr))',gap:12}}>
    {report.leaders.map(r=><div key={r.id} style={{borderLeft:'3px solid #7a9d91',paddingLeft:12}}>
     <strong>{label(r)}</strong><br/>{r.closed} closed · {usd(r.net)} paper
    </div>)}
   </div>
   <details style={{marginTop:16}}><summary>Recent paper entries ({report.recent.length})</summary>
    {report.recent.map(t=><p key={t.id}>{when(t.at)} · {label(report.leaders.find(r=>r.id===t.lane))} · {t.direction===1?'Long':t.direction===-1?'Short':t.direction} at {usd(t.price)} · {t.status} {t.net!=null&&usd(t.net)}</p>)}
   </details>
  </>}
 </section>;
}

function stressPct(value){return Number.isFinite(value)?(100*value).toFixed(2)+'%':'Unavailable'}
