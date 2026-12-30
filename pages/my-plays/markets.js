import {strategyStatus} from '../../lib/strategyStatus.mjs';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/router';
import {createPagesServerClient} from '@supabase/auth-helpers-nextjs';
import {MarketPaper} from '../../components/LivePilotOperations';
import {ownerLivePlays} from '../../lib/ownerLivePlaysServer';
import Head from 'next/head';
import Link from 'next/link';
import {getServerUser} from '../../lib/authServer';
import {canViewAlpacaOrders, liveAccount} from '../../lib/ownerAlpacaOrders.mjs';
import styles from '../../styles/tracked.module.css';
import css from '../../styles/alpaca.module.css';

export async function getServerSideProps({req, res}) {
  res.setHeader('Cache-Control', 'private, no-store');
  const user = await getServerUser(req, res);
  if (!user?.email_confirmed_at) {
    return {redirect: {destination: '/signin?next=%2Fmy-plays%2Fmarkets', permanent: false}};
  }
  if (!canViewAlpacaOrders(user)) return {notFound: true};
  const {data:{session}}=await createPagesServerClient({req,res}).auth.getSession();
  const [activity, pilot] = await Promise.all([liveAccount(session?.access_token), ownerLivePlays(req,res,user)]);
  return {props: {activity, paper: pilot?.market_paper ?? null}};
}

const usd = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:4});
const date = new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/New_York'});
const money = n => n!=null && Number.isFinite(Number(n)) ? usd.format(n) : '—';
const when = t => Number.isFinite(Date.parse(t)) ? date.format(new Date(t))+' ET' : '—';
const label = s => s==='GLD'?'VWAP reversion':'VWAP pullback';
const states = {
  awaiting_validation:'Awaiting paper validation', awaiting_activation:'Awaiting activation',
  restricted:'Account restricted', paused:'Paused', daily_stop:'Daily loss stop',
  enabled:'Enabled', last_enabled:'Enabled at last check', stale:'Worker check overdue', unknown:'Unverified'
};
function Gain({value}) {
  return <span className={value>0?css.positive:value<0?css.negative:''}>{value>0?'+':''}{money(value)}</span>;
}

function Grid({headers,rows,empty,render}) {
  if (!rows) return <p role="status">Data unavailable. Refresh to check again.</p>;
  if (!rows.length) return <p className={css.hint}>{empty}</p>;
  return <div className={styles.table}><table>
    <thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((row,i)=><tr key={i}>{render(row)}</tr>)}</tbody>
  </table></div>;
}

export default function MarketsMyPlays({activity:a,paper}) {
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [page,setPage]=useState(0);
  const [filter,setFilter]=useState('');
  const [expired,setExpired]=useState(false);
  useEffect(()=>{
    let loading=false;
    const check=()=>{
      if (document.hidden || loading) return;
      setExpired(Date.now()-Date.parse(a.checked)>120000);
      loading=true;
      setBusy(true);
      router.replace(router.asPath,undefined,{scroll:false}).catch(()=>setExpired(true))
        .finally(()=>{loading=false;setBusy(false);});
    };
    const timer=setInterval(check,60000);
    document.addEventListener('visibilitychange',check);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check);};
  },[router,a.checked]);
  const connected=a.status==='connected';
  const {lanes,count}=strategyStatus(a,expired);
  const history=a.history;
  const rows=history?.fills?.filter(r=>!filter||r.symbol===filter);
  const symbols=[...new Set(history?.fills?.map(r=>r.symbol))].sort();
  const last=Math.max(0,Math.ceil((rows?.length||0)/25)-1);
  const current=Math.min(page,last);
  const total=history?.realized!=null && a.unrealized!=null ? Number(history.realized)+Number(a.unrealized):null;
  return <main className={styles.page}>
    <Head><title>Markets · My Plays · Sharp Signals</title></Head>
    <nav className={styles.playTabs} aria-label="My Plays">
      <Link href="/my-plays">Sports</Link>
      <Link href="/my-plays/markets" aria-current="page">Markets</Link>
    </nav>
    <header className={styles.header}><div>
      <h1>My Plays · Markets<span>.</span></h1>
      <p>Alpaca US · Live brokerage account</p>
    </div><button className={css.button} disabled={busy} onClick={()=>router.reload()}>{busy?'Updating…':'Refresh'}</button></header>
    <div role="status" className={css.status}>
      <strong className={connected&&!expired?css.positive:css.negative}>
        {expired?'Account data stale':connected?'Alpaca connected':'Alpaca connection unverified'}</strong>
      {connected && <span>Checked {when(a.checked)} · Updates every minute</span>}
    </div>
    {!connected ? <p className={styles.notice}>Live balances, strategy status and trades could not be verified. Paper activity is separate.</p> : <>
      {a.blocked && <p className={styles.notice}>Alpaca reports an account restriction or incomplete trading permissions.</p>}
      <section className={css.card}>
        <h2>Live strategies · {count===null?'Status unverified':count+' of 3 enabled'}</h2>
        <div className={css.lanes}>{lanes.map(({symbol:s,state})=><div key={s}>
          <strong>{s}</strong><p>{label(s)}</p>
          <span className={state==='enabled'?css.good:css.wait}>{states[state]||states.unknown}</span>
        </div>)}</div>
        <p className={css.hint}>{a.worker?.heartbeat?'Worker checked '+when(a.worker.heartbeat):'No worker heartbeat recorded.'} Enabled strategies still need a qualifying signal and risk approval.</p>
      </section>
      <section className={styles.metrics} aria-label="Live account balances and performance">
        <article><small>Account equity</small><strong>{money(a.equity)}</strong></article>
        <article><small>Cash</small><strong>{money(a.cash)}</strong></article>
        <article><small>Buying power</small><strong>{money(a.buyingPower)}</strong></article>
        <article><small>Realized P&amp;L</small><strong><Gain value={history?.realized}/></strong></article>
        <article><small>Open P&amp;L</small><strong><Gain value={a.unrealized}/></strong></article>
        <article><small>Total trading P&amp;L</small><strong><Gain value={total}/></strong></article>
      </section>
      <p className={css.hint}>Account-wide trading results before fees. Realized P&amp;L matches the oldest shares first. Open P&amp;L uses Alpaca marks. Deposits and withdrawals are excluded.</p>
      {!!history?.unmatched?.length && <p className={styles.notice}>Share counts do not reconcile for {history.unmatched.join(', ')}. Realized and total P&amp;L are withheld.</p>}

      <section className={css.card}><h2>Open positions</h2>
        <Grid rows={a.positions} empty="No open positions." headers={['Symbol','Shares','Average entry','Latest price','Market value','Open P&L']}
          render={r=><><td>{r.symbol}</td><td>{r.qty}</td><td>{money(r.avg_entry_price)}</td><td>{money(r.current_price)}</td><td>{money(r.market_value)}</td><td><Gain value={r.unrealized_pl}/></td></>}/>
      </section>
      <section className={css.card}>
        <div className={css.status}><h2>Live trade history {rows && '· '+rows.length+' fills'}</h2>
          {!!symbols.length && <select aria-label="Filter trades by symbol" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}>
            <option value="">All symbols</option>{symbols.map(s=><option key={s}>{s}</option>)}</select>}
        </div>
        <Grid rows={rows?.slice(current*25,current*25+25)} empty="No live fills yet. Only executed trades appear here."
          headers={['Filled','Symbol','Strategy','Side','Shares','Fill price','Value','Realized P&L']}
          render={r=><><td>{when(r.at)}</td><td>{r.symbol}</td><td>{r.lane?label(r.lane):'Unassigned'}</td><td>{r.side.replaceAll('_',' ')}</td>
            <td>{r.qty}</td><td>{money(r.price)}</td><td>{money(Number(r.price)*Number(r.qty))}</td><td><Gain value={r.pnl}/></td></>}/>
        {last>0 && <div className={css.status}>
          <button className={css.button} disabled={!current} onClick={()=>setPage(current-1)}>Previous</button>
          Page {current+1} of {last+1}
          <button className={css.button} disabled={current===last} onClick={()=>setPage(current+1)}>Next</button></div>}
        {!!rows?.length && <p className={css.hint}>Partial fills are separate. Unassigned fills have no matching worker receipt.</p>}
      </section>
      <section className={css.card}><h2>Open orders</h2>
        <Grid rows={a.orders} empty="No outstanding orders." headers={['Submitted','Symbol','Side','Type','Filled / requested','Status']}
          render={r=><><td>{when(r.submitted_at)}</td><td>{r.symbol}</td><td>{r.side}</td><td>{r.type}</td>
            <td>{r.filled_qty} / {r.qty??'—'}</td><td>{r.status?.replaceAll('_',' ')}</td></>}/>
        {a.orders?.length===500 && <p>Showing the latest 500 open orders.</p>}
      </section>
    </>}
    <MarketPaper report={paper}/>
  </main>;
}
