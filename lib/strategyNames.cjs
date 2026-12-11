// Presentation only. Never use a displayed name as a trading or receipt identity.
const names=Object.freeze({C0:'Price value',M1:'Sharp move',M2:'Rebound','M2-L':'Longshot rebound',M3:'Rebound + limits','M1-OPPOSITE-v1':'Opposite sharp move',M4:'MLB momentum'});
function strategyName(value){
 const text=String(value??'Strategy unavailable');
 return text.replace(/\b(?:M1-OPPOSITE-v1|M2-L|C0|M1|M2|M3|M4)\b/g,code=>names[code])
  .replace(/-S6-PV-v(\d+)/g,' · short-history price-value variant $1');
}
module.exports={strategyName,names};
