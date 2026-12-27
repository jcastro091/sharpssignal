const START = Date.parse('2026-12-29T00:00:00-05:00');
const END = Date.parse('2027-01-05T00:00:00-05:00');
// Both boundaries are New York standard time. No recurring or automatic extension.
function interviewMode(now=Date.now(),env=process.env){
  if(env.DISCOVERY_INTERVIEW_MODE==='off' || !Number.isFinite(now) || now<START) return 'off';
  if(env.DISCOVERY_INTERVIEW_MODE==='manage' || now>=END) return 'manage';
  return 'open';
}
module.exports={interviewMode,START,END};
