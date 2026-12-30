import {strategyName} from '../lib/strategyNames.cjs';
import ProbabilityTimeline from '../components/ProbabilityTimeline';
import TrackedPerformance from '../components/TrackedPerformance';
import LivePilotOperations from '../components/LivePilotOperations';
import Head from 'next/head';
import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {getServerUser} from '../lib/authServer';
import {canViewAlpacaOrders} from '../lib/ownerAlpacaOrders.mjs';
import {marketLabel} from '../lib/marketDisplay.cjs';
import {formatAmerican} from '../lib/oddsDisplay.cjs';
import {gameStart} from '../lib/gameStart.cjs';
import {betAmounts} from '../lib/betAmounts.cjs';
import styles from '../styles/tracked.module.css';
import {suggestedTags} from '../lib/betTags.cjs';
import {startTrackedPlayRefresh} from '../lib/trackedPlayRefresh.cjs';

export async function getServerSideProps({req,res}) {
  res.setHeader('Cache-Control','private, no-store');const user=await getServerUser(req,res);
  if(!user?.email_confirmed_at)return {redirect:{destination:'/signin?next=%2Fmy-plays',permanent:false}};
  return {props:{showMarkets:canViewAlpacaOrders(user)}};
}
const money=value=>value==null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(value/100);
const pct=value=>value==null?'—':(value*100).toFixed(1)+'%';
const sportNames={
  basketball_ncaab:'College basketball', basketball_nba:'NBA', basketball_wnba:'WNBA',
  basketball_nba_preseason:'NBA preseason', americanfootball_nfl:'NFL',
  americanfootball_ncaaf:'College football', baseball_mlb:'MLB', icehockey_nhl:'NHL'
};
const sportLabel=value=>sportNames[value]||(value?value.replaceAll('_',' '):null);
const clvLabel=row=>Number.isFinite(row.clv_pct)?pct(row.clv_pct):
  row.execution?.clv_status==='awaiting_close'?'Awaiting close':
  row.execution?.clv_status==='close_unavailable'?'Close unavailable':'Not measured';

const trackedDate=value=>{const date=value?new Date(value):null;return date&&Number.isFinite(date.getTime())?new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(date):'Date unavailable';};
export default function MyPlays({showMarkets}) {
  const [data,setData]=useState(null),[filters,setFilters]=useState({book:'',sport:'',market:'',status:'',source:'',strategy:'',from:'',to:'',tag:'',notes:''}),[error,setError]=useState(''),[loading,setLoading]=useState(true),[refresh,setRefresh]=useState(0),[question,setQuestion]=useState(''),[answer,setAnswer]=useState(''),[asking,setAsking]=useState(false),[deleting,setDeleting]=useState(null),[notice,setNotice]=useState(''),[editing,setEditing]=useState(null);
  const background=useRef(false),refreshState=useRef({}),[refreshing,setRefreshing]=useState(false);
  const openedFill = useRef(null);
  useEffect(() => {
    if (!data?.rows.length) return;
    const revealFill = () => {
      const id = window.location.hash.slice(1);
      if (!/^live_[a-f0-9]{64}$/.test(id) || openedFill.current === id) return;
      const card = document.getElementById(id);
      if (!card) return;
      openedFill.current = id;
      card.open = true;
      card.scrollIntoView({block:'center'});
    };
    revealFill();
    window.addEventListener('hashchange', revealFill);
    return () => window.removeEventListener('hashchange', revealFill);
  }, [data]);
  refreshState.current={loading,refreshing,asking,deleting,editing};
  useEffect(()=>{let active=true;const quiet=background.current;background.current=false;const controller=new AbortController();if(!quiet){setLoading(true);setAnswer('');}setRefreshing(true);setError('');
    fetch('/api/tracked-plays?'+new URLSearchParams(filters),{signal:controller.signal,cache:'no-store'}).then(async response=>{const json=await response.json();if(!response.ok||!json.ok)throw Error(json.error||'Could not load your plays.');if(active)setData(json);}).catch(error=>{if(active){if(!quiet)setData(null);setError(quiet?'Scores could not refresh. Showing the last update; retrying automatically.':error.message);}}).finally(()=>{if(active){setLoading(false);setRefreshing(false);}});
    return()=>{active=false;controller.abort();};
  },[filters,refresh]);
  useEffect(()=>startTrackedPlayRefresh({refresh:()=>{background.current=true;setRefresh(x=>x+1);},enabled:()=>{const state=refreshState.current;return !state.loading&&!state.refreshing&&!state.asking&&!state.deleting&&!state.editing;},document,window}),[]);
  async function ask(event){event.preventDefault();setAsking(true);setAnswer('');try{const response=await fetch('/api/tracked-plays',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'ask',question,filters})});const json=await response.json();if(!response.ok)throw Error(json.error);setAnswer(json.answer);}catch(error){setAnswer(error.message||'Please try again.');}finally{setAsking(false);}}
  async function deletePlay(row){
    if(!window.confirm(`Delete ${row.play.side} ${row.play.point??row.play.line??''} from My Plays?\n\nIt will be removed from your personal totals. This cannot be undone.`))return;
    setDeleting(row.id);setError('');setNotice('');setAnswer('');
    try{
      const response=await fetch('/api/tracked-plays',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'delete',id:row.id}),signal:AbortSignal.timeout(15000)});
      const json=await response.json();
      if(!response.ok||!json.ok)throw Error(json.error||'Could not delete this play. Please try again.');
      setNotice('Play deleted.');setRefresh(x=>x+1);
    }catch(error){setError(error.message||'Could not delete this play. Please try again.');}
    finally{setDeleting(null);}
  }
  const summary=data?.summary;
  return <main className={styles.page}><Head><title>My plays · Sharp Signals</title></Head>
    <div className={styles.top}><Link href="/dashboard">← Sports dashboard</Link><Link href="/bets">Telegram ledger</Link></div>
    {showMarkets&&<nav className={styles.playTabs} aria-label="My Plays"><Link href="/my-plays" aria-current="page">Sports</Link><Link href="/my-plays/markets">Markets</Link></nav>}
    <header className={styles.header}><div><span className="eyebrow">YOUR PERSONAL TRACK RECORD</span><h1>{showMarkets?'My Plays · Sports':'My plays'}<span>.</span></h1><p>Your saved slips and verified automated bets, with results by sportsbook, sport and market.</p></div><button className="button-secondary" onClick={()=>setRefresh(x=>x+1)} disabled={loading||asking||Boolean(deleting)||Boolean(editing)}>{loading?'Refreshing…':'Refresh results'}</button></header>
    <p className={styles.notice}>Verified automated bets use actual venue fills, fees and settlement receipts. Manual slips remain self-reported and use your saved odds and verified final-score grades. Paper comparisons are excluded. Records refresh every minute while this page is open.</p>
    <p className="small muted" role="status">{refreshing?'Updating scores…':editing?'Automatic updates paused while you edit notes.':'Auto-refresh on · Every 60 seconds while visible · Updates when you return to this tab.'}</p>
    <aside className={styles.saveShortcut}><strong>Save My Plays to your iPhone</strong><p>In Safari, tap Share, then Add to Home Screen for a shortcut to this page. Live Lock Screen scores require a native iPhone app; this shortcut refreshes scores while the page is open.</p></aside>
    <section className={styles.filters} aria-label="Filter tracked plays">{[['book','Sportsbook',data?.options.books||[]],['sport','Sport',data?.options.sports||[]],['strategy','Strategy',data?.options.strategies||[]],['source','Record type',data?.live_pilot?['live','manual']:['manual']],['market','Market',data?.options.markets||[]],['status','Status',['pending','settled']]].map(([key,label,options])=><label key={key}>{label}<select value={filters[key]} disabled={asking||Boolean(deleting)||Boolean(editing)} onChange={event=>setFilters({...filters,[key]:event.target.value})}><option value="">{key==='status'?'All statuses':key==='strategy'?'All strategies':'All '+label.toLowerCase()+'s'}</option>{options.map(value=><option key={value} value={value}>{key==='strategy'?strategyName(value):key==='market'?marketLabel(value):key==='sport'?sportLabel(value):key==='source'?(value==='live'?'Verified automated':'Manual slip'):value}</option>)}</select></label>)}<form className={styles.dateFilters} onSubmit={event=>{event.preventDefault();const dates=new FormData(event.currentTarget);setFilters({...filters,from:String(dates.get('from')||''),to:String(dates.get('to')||'')});}}>{[['from','Tracked from'],['to','Tracked through']].map(([key,label])=><label key={key}>{label}<input type="date" name={key} defaultValue={filters[key]} disabled={asking||Boolean(editing)}/></label>)}<button className="button-secondary" disabled={asking||Boolean(editing)}>Apply dates</button></form></section>
    <section className={styles.panel} aria-label="Filter by notes and tags"><label className={styles.question}>Search your notes<input type="search" value={filters.notes} maxLength={200} disabled={Boolean(editing)||asking} placeholder="Search saved note text…" onChange={event=>setFilters({...filters,notes:event.target.value})}/></label><p className="small muted">Choose a tag to filter your bets, then ask about the results below. Notes search matches the words you enter.</p><div className={styles.pills}><button type="button" className={styles.pill} aria-pressed={!filters.tag} disabled={Boolean(editing)||asking} onClick={()=>setFilters({...filters,tag:''})}>All tags</button>{[...new Set([...(data?.options.tags||[]),...(filters.tag?[filters.tag]:[])])].map(tag=><button type="button" key={tag} className={styles.pill} aria-pressed={filters.tag===tag} disabled={Boolean(editing)||asking} onClick={()=>setFilters({...filters,tag:filters.tag===tag?'':tag})}>{tag}</button>)}</div>{(filters.tag||filters.notes)&&<button type="button" className="button-secondary" disabled={Boolean(editing)||asking} onClick={()=>setFilters({...filters,tag:'',notes:''})}>Clear notes and tag filters</button>}</section>
    <LivePilotOperations data={data?.live_pilot}/>{data?.prediction_only&&<p className="muted">Tracking Polymarket and Kalshi only. Automated exchange records are read-only.</p>}{data?.manual_unavailable&&<p role="alert">Manual slips are temporarily unavailable; totals below cover verified automated records only.</p>}{data?.live_pilot?.source_status==='unavailable'&&<p role="alert">Live betting records are unavailable; totals below cover your manual slips only.</p>}
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className={styles.error}>{error}</p>}{data?.partial&&<p role="status">Showing the available bounded history. Totals and insights cover only the records loaded.</p>}{data?.publishing_paused&&<p role="status">Result publication is paused. Plays remain saved; grading is temporarily unavailable.</p>}
    <section className={styles.metrics} aria-label="Your performance">{[['Tracked plays',summary?.total],['Open plays',summary?.pending],['Record',summary?`${summary.wins}–${summary.losses}–${summary.pushes}`:null],['Net profit',money(summary?.pnl_cents)],['Settled ROI',pct(summary?.roi)],['Average CLV',summary?.clv_count?pct(summary.avg_clv_pct)+' · '+summary.clv_count+' measured':'Not measured'],['Total wagered',money(data?.rows.reduce((total,row)=>total+(row.stake_cents??0),0))],['Open stake',money(summary?.open_stake_cents)]].map(([label,value])=><article key={label}><small>{label}</small><strong>{loading?'…':value??'—'}</strong></article>)}</section>
    {!loading&&data&&<TrackedPerformance rows={data.rows} live={data.live_pilot} book={filters.book}/>}
    {!loading&&data?.rows.length===0&&<section className={styles.empty}><span className="eyebrow">YOUR TRACK RECORD STARTS HERE</span><h2>{data?.options.books.length?'No plays match these filters.':'Your first tail starts your dashboard.'}</h2><p>Open an upcoming pick on the sports dashboard, choose “Tail this pick”, and confirm your sportsbook, odds and stake.</p><Link href="/dashboard" className="button-primary">Browse picks →</Link></section>}
    <div className={styles.two}><Breakdown title="By sportsbook" rows={data?.books}/><Breakdown title="By market" rows={data?.markets} market/></div>
    <section className={styles.panel}><span className="eyebrow">QUICK INSIGHTS</span><h2>Ask about your results</h2><p className="muted">Ask about saved tags, note text, sportsbooks or markets. Answers use your current filters and saved results.</p><div className={styles.prompts}>{['Summarize this view','Which tag has the best ROI?','What sportsbooks am I losing with the most?','What markets are we crushing?'].map(text=><button key={text} className="button-secondary" disabled={asking||Boolean(deleting)||Boolean(editing)} onClick={()=>setQuestion(text)}>{text}</button>)}</div><form onSubmit={ask} className={styles.ask}><label className={styles.question}>Your question<input value={question} maxLength={500} required placeholder="Which market has the best ROI?" onChange={event=>setQuestion(event.target.value)}/></label><button className="button-primary" disabled={asking||loading||Boolean(deleting)||Boolean(editing)||!data}>{asking?'Checking…':'Ask'}</button></form>{answer&&<p role="status" className={styles.answer}>{answer}</p>}</section>
    <section className={styles.panel}><div className={styles.top}><h2>Your bet slips</h2><span className="muted">{data?.rows.length??0} {data?.rows.length===1?'play':'plays'}</span></div><div className={styles.slips}>{data?.rows.map(row=><details key={row.id} id={row.read_only?row.id:undefined} className={styles.slip}><summary><span><strong>{row.play.side} {row.play.point??row.play.line??''}</strong><small><span>{row.play.away}</span><span>at {row.play.home}</span><span>{[sportLabel(row.play.sport),marketLabel(row.play.market)].filter(Boolean).join(' · ')}</span>{row.strategies?.length>0&&<span>{row.strategies.map(strategyName).join(', ')}</span>}</small><GameStart row={row}/><LiveScore row={row}/><span className={styles.betAmounts}>{betAmounts(row).map(([label, cents]) => <span key={label}><span>{label}</span><strong>{money(cents)}</strong></span>)}</span><small className={styles.betTerms}><span>{row.read_only?'Average fill odds':'Odds taken'}: {formatAmerican(row.odds)}</span><span>Sportsbook: {row.sportsbook||'Not recorded'}</span><span>CLV: {clvLabel(row)}</span>{row.selection_reference&&<span>Selection reference: {row.selection_reference}</span>}</small>{row.tags?.length>0&&<span className={styles.tagPreview}>{row.tags.map(tag=><span key={tag}>{tag}</span>)}</span>}{row.notes&&<small className={styles.notePreview}>{row.notes}</small>}<small>{row.read_only?'Verified automated fill':'Manual slip'} · Tracked: {row.created_at&&Number.isFinite(Date.parse(row.created_at))?<time dateTime={row.created_at}>{trackedDate(row.created_at)}</time>:trackedDate(null)}</small></span><span className={styles.result}>{row.result}</span></summary><dl><div><dt>Sportsbook</dt><dd>{row.sportsbook}</dd></div><div><dt>Your odds</dt><dd>{formatAmerican(row.odds)}</dd></div><div><dt>{row.read_only?'Cash cost incl. fees':'Your stake'}</dt><dd>{money(row.stake_cents)}</dd></div><div><dt>Tracked</dt><dd>{trackedDate(row.created_at)}</dd></div></dl>{row.read_only?<><p className="small muted">Venue-verified automated bet · {row.execution.contracts} filled contract(s) · Fees: ${Number(row.execution.fees_usd||0).toFixed(2)} · Settlement payout: {row.execution.payout_usd==null?'Not settled':'$'+Number(row.execution.payout_usd).toFixed(2)}. Actual profit includes fees. This record is read-only.</p><ProbabilityTimeline row={row}/></>:<><BetNotes row={row} editing={editing===row.id} disabled={loading||asking||Boolean(deleting)||Boolean(editing&&editing!==row.id)} onEdit={()=>setEditing(row.id)} onCancel={()=>setEditing(null)} onSaved={()=>{setEditing(null);setNotice('Notes and tags saved.');setAnswer('');setRefresh(x=>x+1);}}/><p className="small muted">Self-reported play. Result is matched to the original selection and line; this is not a sportsbook receipt.</p><div className={styles.actions}><button type="button" className={styles.deleteButton} disabled={loading||asking||Boolean(deleting)||Boolean(editing)} aria-label={`Delete play: ${row.play.side} ${row.play.point??row.play.line??''}`} onClick={()=>deletePlay(row)}>{deleting===row.id?'Deleting…':'Delete play'}</button></div></>}</details>)}</div></section>
  </main>;
}
function Breakdown({title,rows,market}) {return <section className={styles.panel}><h2>{title}</h2>{!rows?.length?<p className="muted">Your breakdown will appear after you track a play.</p>:<div className={styles.table}><table><thead><tr><th>{market?'Market':'Sportsbook'}</th><th>W–L–P</th><th>Profit</th><th>ROI</th></tr></thead><tbody>{rows.map(row=><tr key={row.name}><td>{market?marketLabel(row.name):row.name}<small>{row.pending} open</small></td><td>{row.wins}–{row.losses}–{row.pushes}</td><td>{money(row.pnl_cents)}</td><td>{pct(row.roi)}</td></tr>)}</tbody></table></div>}</section>;}

function BetNotes({row,editing,disabled,onEdit,onCancel,onSaved}) {
  const [notes,setNotes]=useState(''),[tags,setTags]=useState([]),[custom,setCustom]=useState(''),[saving,setSaving]=useState(false),[error,setError]=useState('');
  function begin(){setNotes(row.notes||'');setTags(row.tags||[]);setCustom('');setError('');onEdit();}
  function toggle(tag){setError('');if(tags.includes(tag))setTags(tags.filter(x=>x!==tag));else if(tags.length<10)setTags([...tags,tag]);else setError('Choose up to 10 tags.');}
  function addTag(){const tag=custom.trim();if(!tag)return;if(tags.some(x=>x.toLowerCase()===tag.toLowerCase())){setCustom('');return;}if(tags.length>=10){setError('Choose up to 10 tags.');return;}setTags([...tags,tag]);setCustom('');setError('');}
  async function save(event){event.preventDefault();if(custom.trim()){setError('Add your custom tag or clear it before saving.');return;}setSaving(true);setError('');try{const response=await fetch('/api/tracked-plays',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'annotate',id:row.id,notes,tags}),signal:AbortSignal.timeout(15000)});const json=await response.json();if(!response.ok||!json.ok)throw Error(json.error||'Could not save notes.');onSaved();}catch(error){setError(error.message||'Could not save notes. Your draft is still here.');}finally{setSaving(false);}}
  return <section className={styles.notes} aria-label={`Notes for ${row.play.side}`}><h3>Your notes and tags</h3>{editing?<form onSubmit={save}><label className={styles.question}>Notes<textarea aria-label="Notes" value={notes} maxLength={2000} rows={4} disabled={saving} onChange={event=>setNotes(event.target.value)} placeholder="Why you took this bet, what to review, or anything you want to remember…"/></label><small className="muted">{notes.length}/2,000 characters · Up to 10 tags</small><div className={styles.pills} aria-label="Choose tags">{[...new Set([...suggestedTags,...tags])].map(tag=><button type="button" key={tag} className={styles.pill} disabled={saving} aria-pressed={tags.includes(tag)} onClick={()=>toggle(tag)}>{tag}</button>)}</div><div className={styles.customTag}><label className={styles.question}>Custom tag<input value={custom} maxLength={40} disabled={saving} placeholder="e.g. My strategy" onChange={event=>setCustom(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();addTag();}}}/></label><button type="button" className="button-secondary" disabled={saving||!custom.trim()} onClick={addTag}>Add tag</button></div>{error&&<p role="alert" className={styles.error}>{error}</p>}<div className={styles.prompts}><button type="submit" className="button-primary" disabled={saving}>{saving?'Saving…':'Save notes'}</button><button type="button" className="button-secondary" disabled={saving} onClick={onCancel}>Cancel</button></div></form>:<><p className={styles.noteText}>{row.notes||'Add context you can search and ask about later.'}</p>{row.tags?.length>0&&<div className={styles.tagPreview}>{row.tags.map(tag=><span key={tag}>{tag}</span>)}</div>}<button type="button" className="button-secondary" disabled={disabled} onClick={begin}>{row.notes||row.tags?.length?'Edit notes and tags':'Add notes and tags'}</button></>}</section>;
}

function LiveScore({row}) {
 const live=row.live;if(!live)return null;
 if(live.unavailable)return <small>Score temporarily unavailable</small>;
 const probability=live.probability;
 const chance=value=>probability?.experimental?(value<.01?'<1%':value>.99?'>99%':Math.round(value*100)+'%'):(value*100).toFixed(1)+'%';
 return <span className={styles.liveScore}>
  <span className={styles.scoreStatus}>{live.state==='in'?'Live · ':''}{live.status}</span>
  {live.home_score!==null&&live.away_score!==null&&<span className={styles.scoreTeams}><b>{live.away} {live.away_score}</b><b>{live.home} {live.home_score}</b></span>}
  <span className={styles.scoreMetrics}>{row.play.market==='totals'&&live.home_score!==null&&live.away_score!==null&&<span className={styles.scoreTeams}><span>Current total: {live.home_score+live.away_score}</span><span>Your line: {row.play.point??row.play.line??'—'}</span></span>}
  {probability?<span className={styles.probability}><span>{row.play.market==='spreads'?'Cover chance':'Win chance'}</span><b>{chance(probability.win)}</b><small>{probability.experimental?'SharpsSignal · Experimental':probability.source}</small></span>:live.state==='in'&&<small>Win chance unavailable</small>}
  </span>
 </span>;
}

function GameStart({row}) {
 const start=gameStart(row.live?.official_start||row.play.start);
 return <small>Game start: {start?<time dateTime={start.iso}>{start.label}</time>:'Time unavailable'}</small>;
}
