// Exercise real form, callback, checkout route with no network or browser sessions.
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const {createRequire} = require('node:module');
const assert = require('node:assert/strict');
const ts = require('typescript');
let advanceCooldown;
const origin = 'https://example.invalid';
function load(name, mocks = {}) {
  const file = path.resolve(name), local = createRequire(file);
  const source = ts.transpileModule(fs.readFileSync(file,'utf8'), {
    fileName: 'component.tsx',
    compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
  }).outputText;
  const exports = {};
  vm.runInNewContext(source, {exports, process, URL, URLSearchParams, clearTimeout,
    setTimeout: name==="pages/signup.js" ? (fn, ms)=>{assert.ok(ms>0 && ms<=60000);advanceCooldown=fn} : setTimeout,
    window:{location:{origin}}, fetch:async()=>({}),
    require:k=>Object.hasOwn(mocks,k)?mocks[k]:local(k)});
  return exports;
}
module.exports = async function signupThroughCheckout(id) {
  const redirect = load('lib/authRedirect.js'), wait = load('lib/authWait.js');
  const state = [], elements = [];
  let index, registration, resend, expire;
  const react = {
    useState(initial) {
      const n = index++;
      if (!(n in state)) state[n] = initial;
      return [state[n], value=>{state[n]=value}];
    },
    useEffect(effect,deps) {
      if (deps.length === 1 && deps[0]) expire = effect;
    },
  };
  const jsx = (type, props)=>{elements.push({type,...props});return null};
  const auth = {
    signUp:async input=>{registration=input;return {data:{user:{id}}}},
    resend:async input=>{resend=input;return {error:null}},
    exchangeCodeForSession:async code=>({error:code==='valid'?null:Error('expired')}),
  };
  const shared = {react,'react/jsx-runtime':{jsx,jsxs:jsx},'next/link':{},
    'next/router':{useRouter:()=>({query:{next:'//bad.invalid'}})}};
  const Signup = load('pages/signup.js',{
    ...shared,'../lib/authRedirect':redirect,'../lib/authWait':wait,
    '../lib/supabaseClient':{supabase:{auth}},'../lib/analyticsConsent':{analyticsAllowed:()=>false},
    '../lib/funnelClient':{getFirstTouch:()=>({})},'../lib/memberAnalytics':{trackMemberEvent(){}},
  }).default;
  const render = ()=>{index=elements.length=0;Signup()};
  render();
  for(const [field,value] of Object.entries({email:'Member@example.invalid',password:'offline-only'}))
    elements.find(e=>e.id===field).onChange({target:{value}});
  render();
  await elements.find(e=>e.type==='form').onSubmit({preventDefault(){}});
  render();
  assert.equal(registration.email,'member@example.invalid');
  assert.equal(resend,undefined);
  assert.equal(elements.find(e=>e.type==='button').disabled,true);
  expire();
  advanceCooldown();
  render();
  const button=elements.find(e=>e.children==='Resend confirmation email');
  await button.onClick();
  assert.equal(resend.type,'signup');
  assert.equal(resend.email,registration.email);
  assert.equal(resend.options.emailRedirectTo,registration.options.emailRedirectTo);
  const url = new URL(resend.options.emailRedirectTo);
  assert.equal(url.origin+url.pathname,origin+'/auth/callback');
  const callback = load('pages/auth/callback.js',{...shared,'../../lib/authRedirect':redirect,
    '../../lib/authWait':wait,'@supabase/auth-helpers-nextjs':{createPagesServerClient:()=>({auth})}});
  const confirm = code=>callback.getServerSideProps({query:{code,next:url.searchParams.get('next')}});
  assert.match((await confirm('expired')).redirect.destination,/^\/signin/);
  assert.equal((await confirm('valid')).redirect.destination,'/dashboard');
  const query = {select(){return this},eq(){return this},is:async()=>({data:[]})};
  let session;
  const ctx = {
    user:{id,email:registration.email,user_metadata:registration.options.data},
    supabase:{from:()=>query},
    stripe:{
      prices:{retrieve:async()=>({id:'price_fixture',active:true,livemode:true,product:{active:true},
        type:'recurring',unit_amount:2000,currency:'usd',recurring:{usage_type:'licensed',interval:'month',interval_count:1}})},
      checkout:{sessions:{create:async args=>{
        session=args;return {livemode:true,url:'https://checkout.stripe.com/TEST'};
      }}},
    },
  };
  const checkout = load('pages/api/stripe/create-checkout-session.js',{
    '../../../lib/billingServer':{billingUser:async()=>ctx},
  }).default;
  const res={setHeader(){},status(){return this},json(body){this.body=body}};
  const env={PAID_CHECKOUT_ENABLED:'true',CHECKOUT_ORIGIN:origin,STRIPE_PRICE_PRO_TELEGRAM:'price_fixture'};
  const before={...process.env};
  try {
    Object.assign(process.env,env);
    await checkout({method:'POST',headers:{origin,host:new URL(origin).host},body:{}},res);
  } finally {
    for(const key of Object.keys(env)) if(key in before) process.env[key]=before[key];else delete process.env[key];
  }
  assert.equal(res.body.ok,true);
  assert.equal(session.metadata.products,'sports');
  assert.equal(session.line_items[0].quantity,1);
  return session;
};
