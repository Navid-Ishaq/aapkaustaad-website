// R4.16: attempt-local permutations; never mutate source questions.
const identity=n=>Array.from({length:n},(_,i)=>i);
// R4.16.1: ordinary question images allowed; reference/teaching/video material protected.
export function eligible(q){
 if(!Array.isArray(q.opts)||q.opts.length<2||q.opts.length>26)return false;
 if(q.refs?.length||Object.keys(q).some(k=>k.startsWith('youtube_')&&q[k]))return false;
 if(q.teaching&&['roman','urdu'].some(k=>!Array.isArray(q.teaching[k]?.options)||q.teaching[k].options.length!==q.opts.length))return false;
 const text=[q.en,q.es,...q.opts.flat(),q.feedback_text,...['roman','urdu'].flatMap(k=>{const t=q.teaching?.[k];return t?[t.title,t.question,...t.options,...(t.explanation||[]),t.remember]:[];})].join(' ');
 // Match position references rather than ordinary words such as all/todas.
 return !/\b(?:[a-z]\b\s*(?:and|or|y|o|&|,|\+)\s*\b[a-z]\b|(?:option|answer|opci[oó]n|respuesta|alternativa|jawab)\s+(?:[a-z]|\d+)\b|(?:all|none|both)\s+(?:of\s+)?(?:the\s+)?(?:above|below|options|answers)|(?:all|none|both)\s+of\s+(?:them|these)|(?:todas?|todos?|ningun[oa]|ambas?|ambos?)\s+(?:las?\s+|los?\s+|de\s+)?(?:anteriores|opciones|respuestas)|(?:first|second|third|last|previous|following|primer[oa]?|segund[oa]?|tercer[oa]?|[uú]ltim[oa])\s+(?:option|answer|opci[oó]n|respuesta)|(?:option|answer|opci[oó]n|respuesta)\s+(?:above|below|anterior|siguiente)|(?:above|below|anteriores?|siguientes?)\s*(?:\.|$))\b/iu.test(text)&&!/(?:آپشن|جواب)\s*[A-Z۰-۹0-9](?![A-Za-z])/iu.test(text);
}
function randomBelow(n){const a=new Uint32Array(1),limit=Math.floor(4294967296/n)*n;do{crypto.getRandomValues(a)}while(a[0]>=limit);return a[0]%n;}
export function makeOrders(qs){return qs.map(q=>{const order=identity(q.opts.length);if(eligible(q))for(let i=order.length-1;i>0;i--){const j=randomBelow(i+1);[order[i],order[j]]=[order[j],order[i]];}return order;});}
export function applyOrders(qs,orders){
 if(orders==null)return qs;
 if(!Array.isArray(orders)||orders.length!==qs.length)throw Error('Invalid saved option order');
 return qs.map((q,i)=>{const o=orders[i],n=q.opts.length;if(!Array.isArray(o)||o.length!==n||new Set(o).size!==n||o.some(v=>!Number.isInteger(v)||v<0||v>=n))throw Error('Invalid saved option permutation');if(!Number.isInteger(q.correct)||q.correct<0||q.correct>=n)throw Error('Invalid correct answer');const correct=o.indexOf(q.correct);const teaching=q.teaching&&o.some((v,j)=>v!==j)?{...q.teaching,...Object.fromEntries(["roman","urdu"].map(k=>[k,{...q.teaching[k],options:o.map(j=>q.teaching[k].options[j])}]))}:q.teaching;return {...q,opts:o.map(j=>q.opts[j]),correct,...(teaching?{teaching}:{})};});
}
