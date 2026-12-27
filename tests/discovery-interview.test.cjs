const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createInterviewHandler}=require('../lib/interviewConsent.cjs');
const uuid='00000000-0000-4000-a000-000000000001';
const user={id:uuid,email:'customer@example.org',email_confirmed_at:'2026-01-01',user_metadata:{interests:['sports']}};
const optIn={action:'opt_in',consent:true,adult:true,version:'sports-interview-v1'};
const headers={origin:'https://www.sharps-signal.com',host:'www.sharps-signal.com','content-type':'application/json'};
function call({mode='open',identity=user,db,body,origin=headers.origin}={}){
  const run=createInterviewHandler({env:{DISCOVERY_INTERVIEW_MODE:mode},getServerUser:async()=>identity,createSupabaseServiceClient:()=>db});
  return run({method:body?'POST':'GET',body,headers:{...headers,origin}},
    {setHeader(k,v){assert.equal(v,'private, no-store')},status(code){return {json:({state})=>[code,state]}}});
}
test('no opt-in or disclosure by default, no cross-origin action or unverified identity',async()=>{
  for(const body of [null,optIn])assert.equal((await call({mode:'',body}))[0],404);
  assert.equal((await call({body:optIn,origin:'https://example.org'}))[0],403);
  assert.equal((await call({body:optIn,identity:null}))[0],401);
  assert.equal((await call({body:optIn,identity:{...user,email_confirmed_at:null}}))[0],401);
  assert.equal((await call({body:{...optIn,version:'expired'}}))[0],400);
  assert.equal((await call({}))[0],503);
});
test('free Sports only, affirmative checkboxes, account binding, no reactivation after withdrawal',async()=>{
  let saved,paid=false;
  const db={from(table){
    assert.ok(['customer_entitlements','discovery_interview_consent'].includes(table));
    return {
      eq(k,v){if(k==='user_id')assert.equal(v,user.id);return this},
      is(){if(this.values && saved && !saved.withdrawn_at)Object.assign(saved,this.values);return this},
      limit:async()=>({data:paid?[{}]:[]}),select(){return this},
      maybeSingle:async()=>({data:saved}),insert:async data=>{assert.equal(saved,undefined);saved=data;return {}},
      update(values){this.values=values;return this}
    };
  }};
  for(const identity of [{...user,user_metadata:{interests:['markets']}},{...user,app_metadata:{qa_test:true}},
    {...user,email:'qa@example.invalid'},{...user,email:'sharpssignal@gmail.com'}])
    assert.equal((await call({db,identity,body:optIn}))[0],403);
  paid=true;
  assert.equal((await call({db,body:optIn}))[0],403);
  paid=false;
  assert.equal((await call({db,mode:'manage',body:optIn}))[0],403);
  for(const field of ['consent','adult'])assert.equal((await call({db,body:{...optIn,[field]:false}}))[0],400);
  assert.deepEqual(await call({db}),[200,'eligible']);
  assert.equal(saved,undefined);
  assert.deepEqual(await call({db,body:{...optIn,user_id:'untrusted'}}),[200,'volunteered']);
  assert.equal(saved.user_id,user.id);
  assert.equal(saved.version,optIn.version);
  assert.match(saved.address_sha256,/^[0-9a-f]{64}$/);
  assert.deepEqual(await call({db,body:optIn}),[200,'volunteered']);
  assert.deepEqual(await call({db,identity:{...user,email:'other@example.org'}}),[200,'address_changed']);
  assert.deepEqual(await call({db,mode:'',body:{action:'withdraw',version:optIn.version}}),[200,'withdrawn']);
  assert.ok(saved.withdrawn_at);
  assert.equal((await call({db,body:optIn}))[0],409);
});
test('SQL privacy, timestamp, uniqueness and withdrawal',async()=>{
  const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
  const db=new PGlite();
  try{
    await db.exec("create role anon;create role authenticated;create role service_role bypassrls; create schema auth;create table auth.users(id uuid primary key);insert into auth.users values ('"+uuid+"');");
    await db.exec(fs.readFileSync('supabase/migrations/20261227212935_discovery_interview_consent.sql','utf8'));
    for(const role of ['anon','authenticated']){
      await db.exec('set role '+role);
      await assert.rejects(db.query('select * from discovery_interview_consent'),/permission denied/);
      await db.exec('reset role');
    }
    await db.exec('set role service_role');
    const add=()=>db.query("insert into discovery_interview_consent (user_id,version,address_sha256) values ($1,'sports-interview-v1',repeat('a',64)) returning consented_at",[uuid]);
    assert.ok((await add()).rows[0].consented_at);
    await assert.rejects(add(),/duplicate key/);
    await assert.rejects(db.query('update discovery_interview_consent set consented_at=now()'),/permission denied/);
    await db.exec('update discovery_interview_consent set withdrawn_at=now()');
    assert.ok((await db.query('select withdrawn_at from discovery_interview_consent')).rows[0].withdrawn_at);
  }finally{await db.close()}
});
