const {createHash} = require('node:crypto');
const {audienceForUser} = require('./measurementAudience.cjs');
const {interviewMode,END} = require('./interviewWindow.cjs');
const IMPRESSIONS='discovery_interview_impressions';
const VERSION = 'sports-interview-v1';
const TABLE = 'discovery_interview_consent';
const hash = email => createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
function interviewAudience(user,env) {
  // Owner test accounts may use plus addressing or dotted aliases on Gmail.
  // Only normalize Gmail, and only for exclusion. Consent binds the actual address.
  const email=user.email.trim().toLowerCase();
  const match=email.match(/^([^@+]+)(?:\+[^@]*)?@(?:gmail|googlemail)\.com$/);
  if (match && audienceForUser({...user,email:match[1].replace(/\./g,'')+'@gmail.com'},env)!=='customer') return false;
  return audienceForUser(user,env)==='customer';
}
function createInterviewHandler({getServerUser, createSupabaseServiceClient, env=process.env, now=Date.now}) {
  return async (req, res) => {
    res.setHeader('Cache-Control','private, no-store');
    const reply = (code,state='hidden') => res.status(code).json({state});
    const post = req.method==='POST';
    const action = post ? req.body?.action : 'status';
    const mode = interviewMode(now(),env);
    // Closing enrollment never invalidates a previous volunteer's withdrawal.
    if (action!=='withdraw' && !['open','manage'].includes(mode)) return reply(404);
    if (!post && req.method!=='GET') return reply(405);
    if (post && (req.headers.origin!=='https://www.sharps-signal.com' ||
      req.headers.host!=='www.sharps-signal.com' ||
      !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || ''))) return reply(403);
    if (post && (!['claim','opt_in','withdraw'].includes(action) || req.body.version!==VERSION)) return reply(400);
    try {
      const user = await getServerUser(req,res);
      if (!user?.id || !user.email_confirmed_at || !user.email) return reply(401);
      const db = createSupabaseServiceClient();
      if (action==='withdraw') {
        const removed = await db.from(TABLE).update({withdrawn_at:new Date().toISOString()})
          .eq('user_id',user.id).is('withdrawn_at',null);
        if (removed.error) return reply(503);
        return reply(200,'withdrawn');
      }
      const existing = await db.from(TABLE).select('withdrawn_at,address_sha256').eq('user_id',user.id).maybeSingle();
      if (existing.error) return reply(503);
      if (existing.data) {
        if (existing.data.withdrawn_at) return reply(action==='opt_in'?409:200);
        if (existing.data.address_sha256!==hash(user.email)) return reply(action==='opt_in'?409:200,'address_changed');
        return reply(200,'volunteered');
      }
      if (!post) return reply(200);
      if (mode!=='open' || !interviewAudience(user,env) ||
          !Array.isArray(user.user_metadata?.interests) || !user.user_metadata.interests.includes('sports'))
        return reply(action==='opt_in'?403:200);
      // Do not refresh billing or trigger a provider request to display an invitation.
      const paid = await db.from('customer_entitlements').select('user_id').eq('user_id',user.id)
        .eq('status','paid').is('revoked_at',null).limit(1);
      if (paid.error || !Array.isArray(paid.data)) return reply(503);
      if (paid.data.length) return reply(action==='opt_in'?403:200);
      const subscriptions=await db.from('subscriptions').select('user_id').eq('user_id',user.id)
        .eq('entitlement_active',true).limit(1);
      if (subscriptions.error || !Array.isArray(subscriptions.data)) return reply(503);
      if (subscriptions.data.length) return reply(action==='opt_in'?403:200);
      if (interviewMode(now(),env)!=='open') return reply(403);
      if (action==='claim') {
        // The unique account key arbitrates concurrent tabs and devices. Only the
        // successful insert may return the invitation. A lost response is not retried.
        const claimed = await db.from(IMPRESSIONS).insert({user_id:user.id,version:VERSION});
        if (claimed.error) return reply(claimed.error.code==='23505'?200:503);
        if (now()>=END) return reply(200);
        return res.status(200).json({state:'eligible',remaining:END-now()});
      }
      if (req.body.consent!==true || req.body.adult!==true) return reply(400);
      const impression=await db.from(IMPRESSIONS).select('version').eq('user_id',user.id).maybeSingle();
      if (impression.error) return reply(503);
      if (impression.data?.version!==VERSION || interviewMode(now(),env)!=='open') return reply(403);
      const saved = await db.from(TABLE).insert({user_id:user.id,version:VERSION,address_sha256:hash(user.email)});
      if (saved.error) return reply(saved.error.code==='23505'?409:503);
      return reply(200,'volunteered');
    } catch { return reply(503); }
  };
}
module.exports = {createInterviewHandler};
