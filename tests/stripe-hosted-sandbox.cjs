const {testKey,testObject}=require('./stripe-subscription-sandbox.cjs');
const Stripe=require('stripe');
const {publicEncrypt}=require('node:crypto');
const fs=require('node:fs');
const run='a9a61bd7-41a3-4dcb-aa85-a7678521f407';
const metadata={user_id:run,products:'sports',plan:'pro_telegram',qa_test:'true',analytics_excluded:'true'};
const options=step=>({idempotencyKey:'hosted-'+run+'-'+step});
let stage='start';
function check(value){if(!value)throw Error('check_failed')}
async function open(stripe){
  const key=fs.readFileSync('tests/hosted-sandbox.pub');
  stage='customer'; const customer=testObject(await stripe.customers.create({email:'qa-'+run+'@example.invalid',name:'Sandbox QA',metadata:{run}},options('customer')));
  stage='product'; const product=testObject(await stripe.products.create({name:'SharpsSignal Sports sandbox verification',metadata:{run}},options('product')));
  stage='price'; const price=testObject(await stripe.prices.create({product:product.id,currency:'usd',unit_amount:2000,recurring:{interval:'month'}},options('price')));
  metadata.price_id=price.id;
  stage='session'; const session=testObject(await stripe.checkout.sessions.create({mode:'subscription',payment_method_types:['card'],customer:customer.id,
    metadata,subscription_data:{metadata},line_items:[{price:price.id,quantity:1}],
    success_url:'https://www.sharps-signal.com/business-expense-tracking#sandbox-complete',
    cancel_url:'https://www.sharps-signal.com/business-expense-tracking#sandbox-cancelled'},options('checkout')));
  stage='url';console.log('SS_HOSTED_PASS flags',session.id.startsWith('cs_test_'),session.url?.startsWith('https://checkout.stripe.com/'),session.amount_total===2000);
  check(session.id.startsWith('cs_test_')&&session.url.startsWith('https://checkout.stripe.com/')&&session.amount_total===2000);
  for(let i=0;i<session.url.length;i+=230){
    stage='encrypted'; const encrypted=publicEncrypt({key,oaepHash:'sha256'},Buffer.from(session.url.slice(i,i+230)));
    console.log('SS_HOSTED_'+i+'_'+encrypted.toString('base64'));
  }
}
async function main(){
 const stripe=new Stripe(testKey(process.env.STRIPE_TEST_SECRET_KEY?.trim()),{apiVersion:'2025-06-30.basil',timeout:10000,maxNetworkRetries:0});
 testObject(await stripe.balance.retrieve());
 if(['--finish','--abandon'].includes(process.argv[2]))return finish(stripe);
 if(process.argv[2]==='--open')return open(stripe);
 throw Error('explicit_flag_required');
}
main().catch(e=>{console.error('SS_HOSTED_FAIL',stage,e.name,e.type||'na',/^[a-z_]{1,60}$/.test(e.code)?e.code:'check_failed');process.exitCode=1});
async function finish(stripe){
  function pass(name){console.log('SS_HOSTED_PASS '+name)}
  stage='lookup';
  const customers=await stripe.customers.list({email:'qa-'+run+'@example.invalid',limit:2});
  check(customers.data.length===1);
  const customer=testObject(customers.data[0]);
  check(customer.metadata.run===run);
  const sessions=await stripe.checkout.sessions.list({customer:customer.id,limit:2});
  check(sessions.data.length===1);
  const checkout=testObject(sessions.data[0]);
  check(checkout.id.startsWith('cs_test_') && checkout.metadata.user_id===run && checkout.mode==='subscription');
  const price=testObject(await stripe.prices.retrieve(checkout.metadata.price_id));
  const product=testObject(await stripe.products.retrieve(price.product));
  check(product.metadata.run===run && price.unit_amount===2000 && price.currency==='usd');
  stage='completed';
  if(checkout.status==='open' && process.argv[2]==='--abandon'){
    check(testObject(await stripe.checkout.sessions.expire(checkout.id)).status==='expired');
    pass('expired');
  } else {
    check(checkout.status==='complete' && checkout.payment_status==='paid' && checkout.amount_total===2000);
    pass(stage);
    const id=checkout.subscription;
    const sub=testObject(await stripe.subscriptions.retrieve(id,{expand:['latest_invoice']}));
    check(sub.customer===customer.id && sub.metadata.user_id===run && sub.metadata.qa_test==='true');
    let binding=null;
    const store={event:async()=>null,user:async uid=>uid===run?{id:run}:null,subscription:async()=>binding,
      apply:async value=>{check(value.user_id===run && value.stripe_customer_id===customer.id);binding=value;}};
    const {processStripeEvent}=await import('data:text/javascript,'+encodeURIComponent(fs.readFileSync('lib/stripeWebhook.js','utf8')));
    async function replay(type,object,expected){
      const id='evt_'+type;
      await processStripeEvent({id,type,data:{object},created:Math.floor(Date.now()/1000)},id,{stripe,store});
      check(binding.entitlement_active===expected);
      pass(stage);
    }
    try{
      stage='invoice';
      const invoice=testObject(sub.latest_invoice);
      check(invoice.status==='paid' && invoice.amount_paid===2000 && invoice.customer===customer.id);
      const payments=await stripe.invoicePayments.list({invoice:invoice.id,status:'paid',limit:2});
      check(payments.data.length===1);
      const intent=testObject(await stripe.paymentIntents.retrieve(testObject(payments.data[0]).payment.payment_intent,{expand:['latest_charge']}));
      const charge=testObject(intent.latest_charge);
      check(intent.status==='succeeded' && intent.amount_received===2000 && charge.paid && charge.captured && charge.customer===customer.id);
      pass(stage);
      stage='application_access';
      await replay('checkout.session.completed',checkout,true);
      stage='period_end';
      const updated=testObject(await stripe.subscriptions.update(id,{cancel_at_period_end:true},options('period_end')));
      await replay('customer.subscription.updated',updated,true);
      check(binding.cancel_at_period_end);
    }finally{
      if(sub.status!=='canceled')await stripe.subscriptions.cancel(id);
      const ended=testObject(await stripe.subscriptions.retrieve(id));
      check(ended.status==='canceled');
      pass('canceled');
      if(binding){
        stage='revoked';
        await replay('customer.subscription.deleted',ended,false);
      }
    }
  }
  stage='cleanup';
  check(testObject(await stripe.prices.update(price.id,{active:false})).active===false);
  check(testObject(await stripe.products.update(product.id,{active:false})).active===false);
  check((await stripe.customers.del(customer.id)).deleted===true);
  pass(stage);
}
