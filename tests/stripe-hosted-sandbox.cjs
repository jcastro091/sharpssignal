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
 if(process.argv[2]==='--open')return open(stripe);
 throw Error('explicit_flag_required');
}
main().catch(e=>{console.error('SS_HOSTED_FAIL',stage,e.name,e.type||'na',/^[a-z_]{1,60}$/.test(e.code)?e.code:'check_failed');process.exitCode=1});
