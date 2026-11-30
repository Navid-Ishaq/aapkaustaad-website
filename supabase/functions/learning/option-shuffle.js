// R4.16: attempt-local permutations; never mutate source questions.
const identity=n=>Array.from({length:n},(_,i)=>i);
// Conservative: media and existing teaching material may refer to original letters.
export function eligible(q){
 if(!Array.isArray(q.opts)||q.opts.length<2||q.opts.length>26)return false;
 if(q.imgs?.length||q.refs?.length||q.teaching||q.feedback_text?.trim()||Object.keys(q).some(k=>k.startsWith('youtube_')&&q[k]))return false;
 const text=[q.en,q.es,...q.opts.flat()].join(' ');
 return !/\b(?:[a-z]\s*(?:and|or|y|o|&|,|\+)\s*[a-z]|(?:option|answer|opci[oó]n|respuesta|alternativa)\s*[a-z0-9]|(?:all|none|both|above|below|previous|following|first|second|third|last|former|latter|todas?|todos?|ningun[oa]|ambas?|ambos?|anteriores?|siguientes?|primer[oa]?|segund[oa]|tercer[oa]?|[uú]ltim[oa])\b)/i.test(text);
}
function randomBelow(n){const a=new Uint32Array(1),limit=Math.floor(4294967296/n)*n;do{crypto.getRandomValues(a)}while(a[0]>=limit);return a[0]%n;}
export function makeOrders(qs){return qs.map(q=>{const order=identity(q.opts.length);if(eligible(q))for(let i=order.length-1;i>0;i--){const j=randomBelow(i+1);[order[i],order[j]]=[order[j],order[i]];}return order;});}
export function applyOrders(qs,orders){
 if(orders==null)return qs;
 if(!Array.isArray(orders)||orders.length!==qs.length)throw Error('Invalid saved option order');
 return qs.map((q,i)=>{const o=orders[i],n=q.opts.length;if(!Array.isArray(o)||o.length!==n||new Set(o).size!==n||o.some(v=>!Number.isInteger(v)||v<0||v>=n))throw Error('Invalid saved option permutation');if(!Number.isInteger(q.correct)||q.correct<0||q.correct>=n)throw Error('Invalid correct answer');const correct=o.indexOf(q.correct);return {...q,opts:o.map(j=>q.opts[j]),correct};});
}
