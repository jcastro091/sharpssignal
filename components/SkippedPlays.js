const money=value=>value==null?'Unavailable':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:4}).format(Number(value));
const venueName=value=>value==='kalshi'?'Kalshi':'Polymarket US';
const when=value=>value?new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(value*1000)):'Time unavailable';
export default function SkippedPlays({data}){
 if(!data)return null;
 const current=data.current===true&&Date.now()/1000-data.generated_at<=180;
 const rows=(data.skipped_selections||[]).filter(row=>row.state!=='filled');
 return <section className="skipped-plays" aria-labelledby="skipped-plays-title">
  <h2 id="skipped-plays-title">Skipped automated plays</h2>
  <p>Selections that did not produce a confirmed bet. These are excluded from your wager totals. Recorded skips are retained for seven days, up to 300 selections.</p>
  {!current&&<p role="status">Execution updates are unavailable or stale. Reasons below reflect the last verified check.</p>}
  {!rows.length?<p>{current?'No skipped selections recorded in this history.':'Skipped selections are currently unavailable.'}</p>:<div className="skipped-play-grid">{rows.map(row=>{
   const cutoff=row.retry_until??row.start;
   const expired=Number(cutoff)>0&&Date.now()/1000>=Number(cutoff);
   const state=expired||row.state==='expired'?'Window closed':current&&row.state==='waiting'?'Waiting for pregame recheck':'Last verified skip';
   return <article key={row.venue+row.selection_reference} className="skipped-play-card">
    <h3>{row.side} {row.point??''}</h3><p>{row.away} at {row.home}</p>
    <p>{venueName(row.venue)} · {row.strategy}{row.model_name?' + '+row.model_name.replaceAll('_',' '):''}</p>
    <p><strong>{state}</strong> · No confirmed wager</p>
    <p>{row.reason}</p>
    {row.binding_limit&&<p>Remaining allowance {money(row.remaining_cash_usd)} · One contract including fee cap {money(row.required_cash_usd)}</p>}
    <p>Game start: {when(row.start)}{row.retry_until&&<><br/>Recheck window ends: {when(row.retry_until)}</>}<br/>Last checked: {when(row.last_checked_at)}</p>
    <small>Selection reference: {String(row.selection_reference).slice(0,12)}</small>
   </article>;
  })}</div>}
  <style jsx>{`.skipped-plays{margin:24px 0;padding:24px;border:1px solid #d7e2dc;border-radius:18px;background:#fff}.skipped-plays h2{font-size:1.5rem;font-weight:700;margin:0 0 12px}.skipped-plays>p{margin-bottom:16px}.skipped-play-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:16px}.skipped-play-card{border:1px solid #d7e2dc;border-radius:12px;padding:18px;overflow-wrap:anywhere}.skipped-play-card h3{margin:0 0 10px;font-size:1.1rem;font-weight:700}.skipped-play-card p{line-height:1.5}.skipped-play-card small{color:#466056}`}</style>
 </section>;
}
