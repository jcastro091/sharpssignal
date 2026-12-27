import {useState,useEffect} from 'react';

export default function DiscoveryInterview() {
  const [state,setState] = useState('hidden');
  const [consent,setConsent] = useState(false);
  const [adult,setAdult] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(false);
  useEffect(()=>{
    const controller = new AbortController();
    let timer;
    const start=performance.now();
    fetch('/api/discovery-interview',{signal:controller.signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'claim',version:'sports-interview-v1'})})
      .then(r=>r.ok?r.json():null)
      .then(data=>{
        if (data?.state==='eligible') {
          const remaining=data.remaining-(performance.now()-start);
          if (!(remaining>0)) return;
          timer=setTimeout(()=>setState(prev=>prev==='eligible'?'hidden':prev),remaining);
        }
        if (data?.state) setState(data.state);
      }).catch(()=>{});
    return ()=>{controller.abort();clearTimeout(timer);};
  },[]);
  async function submit(action) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const r=await fetch('/api/discovery-interview',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({version:'sports-interview-v1',action,consent,adult})});
      if (!r.ok) throw Error();
      setState((await r.json()).state);
    } catch {setError(true);} finally {setBusy(false);}
  }
  if(state==='hidden') return null;
  return <section className="member-panel compact-panel">
    {state==='eligible' ? <>
      <h2>What did you come here to check today?</h2>
      <p>Help us improve the Sports dashboard in a 15-minute conversation. No purchase or betting history required.</p>
      <p><label><input type="checkbox" checked={adult} onChange={e=>setAdult(e.target.checked)}/> I am an adult eligible to use this product.</label></p>
      <p><label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> SharpsSignal may email me once at my account address to arrange a research conversation. This is optional. I can withdraw by emailing sharpssignal@gmail.com.</label></p>
      <button type="button" disabled={!consent||!adult||busy} onClick={()=>submit('opt_in')}>Volunteer for an interview</button>
      <button type="button" disabled={busy} onClick={()=>setState('hidden')}>Skip</button>
    </> : state==='withdrawn' ? <p role="status">You have withdrawn from the interview study.</p> : <>
      <p role="status">{state==='address_changed'?'Your interview invitation does not transfer to a new address.':'You volunteered for one research conversation.'}</p>
      <button type="button" disabled={busy} onClick={()=>submit('withdraw')}>Withdraw from the study</button>
    </>}
    {error && <p role="alert">We could not verify this change. Refresh to check your status or email sharpssignal@gmail.com.</p>}
  </section>;
}
