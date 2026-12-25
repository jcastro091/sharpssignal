import {MarketPaper} from '../../components/LivePilotOperations';
import {ownerLivePlays} from '../../lib/ownerLivePlaysServer';
import Head from 'next/head';
import Link from 'next/link';
import {getServerUser} from '../../lib/authServer';
import {canViewAlpacaOrders, ownerAlpacaOrders} from '../../lib/ownerAlpacaOrders.mjs';
import styles from '../../styles/tracked.module.css';

export async function getServerSideProps({req, res}) {
  res.setHeader('Cache-Control', 'private, no-store');
  const user = await getServerUser(req, res);
  if (!user?.email_confirmed_at) {
    return {redirect: {destination: '/signin?next=%2Fmy-plays%2Fmarkets', permanent: false}};
  }
  if (!canViewAlpacaOrders(user)) return {notFound: true};
  const [activity, pilot] = await Promise.all([ownerAlpacaOrders(), ownerLivePlays(req,res,user)]);
  return {props: {activity, paper: pilot?.market_paper ?? null}};
}

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 6,
});
const dateTime = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York',
});

function money(value) {
  return value != null && Number.isFinite(Number(value)) ? currency.format(Number(value)) : '—';
}

export default function MarketsMyPlays({activity, paper}) {
  const connected = activity.status === 'connected';
  return <main className={styles.page}>
    <Head><title>Markets · My Plays · Sharp Signals</title></Head>
    <nav className={styles.top} aria-label="My Plays">
      <Link href="/my-plays">Sports</Link>
      <Link href="/my-plays/markets" aria-current="page">Markets</Link>
    </nav>
    <header className={styles.header}><div>
      <h1>Markets<span>.</span></h1>
      <p>Alpaca ETF orders and account balances.</p>
    </div></header>
    <section className={styles.notice} aria-label="Alpaca strategy readiness">
      <strong>Alpaca pilot &middot; QQQ, SPY and GLD</strong>
      <p>QQQ and SPY use VWAP pullbacks. GLD uses VWAP reversion.
        Check Telegram Operations for activation and pause alerts. This page does not verify worker status.</p>
      <p>{connected && activity.mode === 'live'
        ? 'Live account linked for viewing. ' + ({
          blocked: 'Alpaca reports a trading restriction.',
          clear: 'No account block reported. Order acceptance is unverified.',
          unknown: 'Trading restrictions could not be verified.',
        })[activity.restrictions]
        : 'This view has no verified live account feed. Paper results use simulated balances.'}</p>
    </section>
    {!connected && <p role="status" className={styles.notice}>
      {activity.status === 'disconnected'
        ? 'Alpaca order history is not connected to this view.'
        : 'Alpaca activity is temporarily unavailable.'}
    </p>}
    {connected && <>
      <p className={styles.notice}>{activity.mode === 'paper' ? 'Alpaca paper account' : 'Alpaca live account'}</p>
      <section className={styles.metrics} aria-label="Alpaca balances">
        <article><small>Cash</small><strong>{money(activity.cash)}</strong></article>
        <article><small>Buying power</small><strong>{money(activity.buyingPower)}</strong></article>
        <article><small>Account equity</small><strong>{money(activity.equity)}</strong></article>
      </section>
      <section className={styles.panel}>
        <h2>Broker orders</h2>
        {activity.hasMore && <p>Showing the 100 most recent orders.</p>}
        {activity.orders.length === 0 ? <p>No orders yet.</p> : <div className={styles.table}><table>
          <thead><tr><th>Symbol</th><th>Side</th><th>Status</th><th>Shares filled</th><th>Average fill</th><th>Submitted (ET)</th></tr></thead>
          <tbody>{activity.orders.map(order => <tr key={order.id}>
            <td>{order.symbol}</td><td>{order.side}</td><td>{order.status.replaceAll('_', ' ')}</td>
            <td>{order.filledQuantity ?? '—'}{order.quantity ? ' / ' + order.quantity : ''}</td>
            <td>{money(order.filledPrice)}</td>
            <td>{Number.isFinite(Date.parse(order.submittedAt)) ? dateTime.format(new Date(order.submittedAt)) : '—'}</td>
          </tr>)}</tbody>
        </table></div>}
      </section>
    </>}
    <MarketPaper report={paper}/>
  </main>;
}
