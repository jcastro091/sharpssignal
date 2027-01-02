const usd = n => Number.isFinite(n) ? n.toLocaleString('en-US',{style:'currency',currency:'USD'}) : 'Pending';
const market = k => ({h2h:'Moneyline',spreads:'Spread',totals:'Total'})[k] || k;
const words = s => String(s).replaceAll('_',' ');
const label = {polymarket_us:'Polymarket US',kalshi:'Kalshi'};
const grid = {display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,290px),1fr))',gap:14};
const tile = {background:'white',padding:16,border:'1px solid #d7e5de',borderRadius:12,minWidth:0};
const stamp = t => new Date(t*1000).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});

function Venue({name,details}){
 const row=details.week;
 return <article style={tile}>
  <h4 style={{fontSize:18,margin:'0 0 14px'}}>{label[name]}</h4>
  <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:4}}>
   {['paper','quoted','submitted','filled'].map(k=><div key={k}>
    <strong style={{display:'block',fontSize:22}}>{row[k]}</strong><small>{k==='submitted'?'Sent':k[0].toUpperCase()+k.slice(1)}</small>
   </div>)}
  </div>
  <p>Yesterday · {details.yesterday.filled} filled of {details.yesterday.paper} paper</p>
  <dl style={{display:'grid',gridTemplateColumns:'1fr auto',gap:8}}>
   <dt>Paper · {row.paper_graded} graded</dt><dd>{row.paper_units==null?'Pending':row.paper_units.toFixed(2)+'u'}</dd>
   <dt>Order simulation · {row.shadow_settled} graded</dt><dd>{row.shadow==null?'—':usd(row.shadow)}</dd>
   <dt>Actual · {row.settled_fills} settled</dt><dd>{row.actual==null?'—':usd(row.actual)}</dd>
  </dl>
  <details><summary style={{cursor:'pointer',fontWeight:600}}>Review {row.misses.length} without a fill</summary>
   <ol style={{paddingLeft:19,maxHeight:380,overflowY:'auto'}}>{row.misses.map((m,i)=><li key={i} style={{padding:'10px 0',borderBottom:'1px solid #d7e5de'}}>
    <small>{stamp(m.at)} ET · {m.game}</small><br/><strong>{m.side} · {market(m.market)} {m.line??''}</strong>
    <div>{words(m.reason)}</div><small>{m.models.map(words).join(' · ')}</small>
   </li>)}</ol>
  </details>
  <details style={{marginTop:12}}><summary style={{cursor:'pointer'}}>Price stress by market · full history (+2¢ research)</summary>
   {details.markets.map(r=><p key={r.market+r.model}>{market(r.market)} · {words(r.model)} · {r.count} graded · <strong>{Number.isFinite(r.stress)?(r.stress*100).toFixed(2)+'%':'Unknown'}</strong></p>)}
   {name==='kalshi'&&<small>Kalshi grading can use game scores as a proxy for contract outcomes.</small>}
  </details>
 </article>;
}

export default function ExecutionParity({report,current}){
 if(!current||!report?.venues||!report.at||Math.abs(Date.now()/1000-report.at)>1800)
  return <p role="status">Paper-to-live comparison unavailable or awaiting a fresh report.</p>;
 return <section style={{marginTop:24}} aria-label="Price value paper and live comparison">
  <h3>Price value · paper to live</h3>
  <p>Seven complete days through {report.date} ET · Updated {stamp(report.at)} ET</p>
  <p>Each venue selection counts once across models. The comparison includes paper spreads and totals. Polymarket evaluates each market separately. Kalshi is moneyline only.</p>
  <div style={grid}>{Object.entries(report.venues).map(([k,v])=><Venue key={k} name={k} details={v}/>)}</div>
  <p><small>Paper uses the first matched venue quote per selection and reports units. The order simulation uses submitted quantities, maximum reserved cost and official Polymarket outcomes, including rejected attempts. Actual results use settled fills. A dash means no graded result. Historical controls varied.</small></p>
  <details style={tile}><summary style={{cursor:'pointer',fontWeight:600}}>Polymarket daily spending replay</summary>
   <p>All archived Price value moneylines across the three models. This isolated simulation holds the starting balance at $99.56, the unit at $0.99 and both open exposure and daily loss allowances at five units. It assumes execution at the limit with a fee reserve and excludes stale quotes. It cannot establish live availability or profitability.</p>
   {report.cap_replay.map(r=><p key={r.daily_units}><strong>{r.daily_units} units per day</strong> · {r.positions||0} simulated positions · {r.settled||0} settled · {usd(r.net_at_limit)} modeled net</p>)}
  </details>
 </section>;
}
