'use strict';
// Only run explicitly in a Stripe sandbox. No app credentials or customer data are needed.
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {readFileSync} = require('node:fs');
const Stripe = require('stripe');
function check(condition) { if(!condition) throw Error('unexpected_result'); }
function testObject(value) { check(value?.livemode === false); return value; }
function testKey(value) {
  if (!/^(sk|rk)_test_[a-zA-Z0-9]+$/.test(value || '')) throw Error('test_key_required');
  return value;
}
module.exports = {testKey, testObject};

async function main() {
  const key = testKey(process.env.STRIPE_TEST_SECRET_KEY?.trim());
  const stripe = new Stripe(key,{apiVersion:'2025-06-30.basil',timeout:10000,maxNetworkRetries:0});
  const {processStripeEvent} = await import('data:text/javascript,'+encodeURIComponent(readFileSync('lib/stripeWebhook.js','utf8')));
  const run = randomUUID();
  const options = action => ({idempotencyKey:'isolated-'+run+'-'+action});
  const metadata = {user_id:run, plan:'pro_telegram', products:'sports', qa_test:'true'};
  const summary = name => console.log('SS_SANDBOX PASS '+name);
  let customer, product, price, checkout, subscription, stage='test-mode';
  const cleanup = [];
  try {
    testObject(await stripe.balance.retrieve());
    summary(stage);
    stage='customer';
    customer=testObject(await stripe.customers.create({
      name:'Isolated subscription verification', metadata:{run},
      payment_method:'pm_card_visa', invoice_settings:{default_payment_method:'pm_card_visa'},
    },options(stage)));
    check(!customer.email);
    summary(stage);
    stage='catalog';
    product=testObject(await stripe.products.create({name:'Sports QA only',metadata:{run}},options('product')));
    price=testObject(await stripe.prices.create({currency:'usd',unit_amount:2000,recurring:{interval:'month'},product:product.id},options('price')));
    metadata.price_id=price.id;
    summary(stage);
    stage='checkout-open';
    checkout=testObject(await stripe.checkout.sessions.create({mode:'subscription',customer:customer.id,
      line_items:[{price:price.id,quantity:1}],metadata,subscription_data:{metadata},
      success_url:'https://example.invalid/success',cancel_url:'https://example.invalid/cancel'},options(stage)));
    check(checkout.id.startsWith('cs_test_') && checkout.status==='open' && checkout.amount_total===2000);
    summary(stage);
    stage='checkout-expired';
    check(testObject(await stripe.checkout.sessions.expire(checkout.id)).status==='expired');
    checkout=null;
    summary(stage);
    // A server-side test-card subscription is distinct from completing hosted Checkout.
    stage='subscription';
    subscription=testObject(await stripe.subscriptions.create({customer:customer.id,items:[{price:price.id}],
      metadata,payment_behavior:'error_if_incomplete',expand:['latest_invoice']},options(stage)));
    const invoice=testObject(subscription.latest_invoice);
    check(subscription.status==='active' && invoice.status==='paid' && invoice.amount_paid===2000 && invoice.currency==='usd');
    summary(stage);
    stage='paid-charge';
    const payments=await stripe.invoicePayments.list({invoice:invoice.id,status:'paid',limit:2});
    check(payments.data.length===1);
    const intent=testObject(await stripe.paymentIntents.retrieve(testObject(payments.data[0]).payment.payment_intent,{expand:['latest_charge']}));
    const charge=testObject(intent.latest_charge);
    check(intent.status==='succeeded' && intent.amount_received===2000 && charge.paid && charge.captured && charge.customer===customer.id);
    summary(stage);
    // Replay against an isolated in-memory binding. No production webhook or database call.
    let binding={user_id:run,stripe_customer_id:customer.id,plan:metadata.plan,entitlement_active:false};
    const store={user:async id=>id===run?{id}:null,event:async()=>null,subscription:async()=>binding,
      apply:async value=>{check(value.user_id===run);binding=value;}};
    async function replay(type,object,expected) {
      const id='evt_'+randomUUID();
      await processStripeEvent({id,type,created:Math.floor(Date.now()/1000),data:{object}},id,{stripe,store});
      check(binding.entitlement_active===expected);
    }
    stage='local-entitlement';
    await replay('invoice.paid',invoice,true);
    summary(stage);
    stage='period-end';
    subscription=testObject(await stripe.subscriptions.update(subscription.id,{cancel_at_period_end:true},options(stage)));
    await replay('customer.subscription.updated',subscription,true);
    check(binding.cancel_at_period_end);
    summary(stage);
    stage='canceled';
    subscription=testObject(await stripe.subscriptions.cancel(subscription.id));
    check(testObject(await stripe.subscriptions.retrieve(subscription.id)).status==='canceled');
    summary(stage);
    stage='local-revocation';
    await replay('customer.subscription.deleted',subscription,false);
    summary(stage);
  } catch (err) {
    const code=/^[a-z_]{1,65}$/.test(err?.code)?err.code:'check_failed';
    console.error('SS_SANDBOX FAIL '+stage+' '+code);
    process.exitCode=1;
  } finally {
    async function clean(label,fn) {
      try {check(await fn());summary(label);}
      catch {cleanup.push(label);}
    }
    if(checkout) await clean('expire',async()=> (await stripe.checkout.sessions.expire(checkout.id)).status==='expired');
    if(subscription && subscription.status!=='canceled') await clean('cancel',async()=> (await stripe.subscriptions.cancel(subscription.id)).status==='canceled');
    if(customer) await clean('customer-deleted',async()=> (await stripe.customers.del(customer.id)).deleted===true);
    if(price) await clean('price-archived',async()=> (await stripe.prices.update(price.id,{active:false})).active===false);
    if(product) await clean('product-archived',async()=> (await stripe.products.update(product.id,{active:false})).active===false);
    if(cleanup.length) {console.error('SS_SANDBOX CLEANUP_FAILURE '+cleanup.join(','));process.exitCode=1;}
  }
}
if(require.main===module) {
  if(process.argv[2]==='--check') {
    for(const invalid of ['', 'sk_live_example','rk_live_example','pk_test_example']) assert.throws(()=>testKey(invalid));
    assert.throws(()=>testObject({livemode:true}));
    assert.throws(()=>testObject({}));
    testObject({livemode:false});
    console.log('Test mode guard checks passed');
  } else if(process.argv[2]==='--sandbox') main().catch(()=>{console.error('SS_SANDBOX FAIL configuration');process.exitCode=1});
  else throw Error('Explicit --sandbox or --check required');
}
