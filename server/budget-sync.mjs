import { createHmac, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const limit = 512 * 1024;
const aad = Buffer.from('moneycrm-private-budget-v1');
const publicFields = ['accounts','tx','debts','plans','goals','goalMoves'];
const reply = (res, code, payload) => {
  res.statusCode = code;
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
};
export const cryptoKeys = (secret) => {
  const derive = (label) => createHmac('sha256',Buffer.from(secret,'hex')).update(label).digest();
  return { capability: derive('moneycrm-sync-capability-v1').toString('hex'), key: derive('moneycrm-sync-encryption-v1') };
};
export function encryptBudget(budget, key) {
  const nonce = randomBytes(12);
  const c = createCipheriv('aes-256-gcm',key,nonce);
  c.setAAD(aad);
  return Buffer.concat([nonce,c.update(JSON.stringify(budget)),c.final(),c.getAuthTag()]).toString('base64');
}
export function decryptBudget(payload, key) {
  const bytes = Buffer.from(payload,'base64');
  if (bytes.length < 29 || bytes.length > limit + 28) throw Error('Invalid snapshot envelope');
  const c = createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));
  c.setAAD(aad);
  c.setAuthTag(bytes.subarray(-16));
  return JSON.parse(Buffer.concat([c.update(bytes.subarray(12,-16)),c.final()]).toString('utf8'));
}
function validBudget(value) {
  return value && value.version === 1 && publicFields.every(k=>Array.isArray(value[k]))
    && value.savingBudget && typeof value.savingBudget === 'object'
    && Buffer.byteLength(JSON.stringify(value)) <= limit;
}
async function readJson(req) {
  if(req.body !== undefined) {
    if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
      if(Buffer.byteLength(req.body) > limit + 256) throw Error('Too large');
      return JSON.parse(req.body.toString());
    }
    return req.body;
  }
  let n=0;
  const chunks=[];
  for await (const chunk of req) {
    const b = Buffer.from(chunk);
    n+=b.length;
    if(n>limit+256) throw Error('Too large');
    chunks.push(b);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export async function syncBudget(req,res,validSession) {
  if(!validSession) return reply(res,401,{error:'auth'});
  if(!['GET','POST'].includes(req.method)) {res.setHeader('Allow','GET, POST');return reply(res,405,{error:'method'});}
  if(req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return reply(res,403,{error:'origin'});
  if(req.method === 'POST' && req.headers.origin !== 'https://' + req.headers.host) return reply(res,403,{error:'origin'});
  if(req.method === 'POST' && !/^application\/json(?:$|;)/i.test(req.headers['content-type']||'')) return reply(res,415,{error:'format'});
  const origin=process.env.MONEYCRM_STORAGE_URL||'';
  const secret=process.env.MONEYCRM_STORAGE_SECRET||'';
  const apiKey=process.env.MONEYCRM_STORAGE_PUBLISHABLE||'';
  if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(origin)|| !/^[a-f0-9]{64}$/.test(secret)||!apiKey) return reply(res,503,{error:'unavailable'});
  const {capability,key}=cryptoKeys(secret);
  const input={p_token:capability,p_expected:null,p_payload:null};
  if(req.method==='POST') {
    let v;
    try{v=await readJson(req);}catch{return reply(res,400,{error:'format'});}
    if(!v || !Number.isSafeInteger(v.expected) || v.expected<0 || !validBudget(v.budget)) return reply(res,400,{error:'format'});
    input.p_expected=v.expected;
    input.p_payload=encryptBudget(v.budget,key);
  }
  try{
    const upstream=await fetch(origin+'/rest/v1/rpc/moneycrm_private_sync_v1',{
      method:'POST',headers:{apikey:apiKey,'content-type':'application/json'},
      body:JSON.stringify(input),redirect:'error',signal:AbortSignal.timeout(7000)
    });
    if(!upstream.ok) return reply(res,503,{error:'unavailable'});
    const result=await upstream.json();
    if(result?.status==='conflict') return reply(res,409,{error:'conflict'});
    if(result?.status!=='ok'||!Number.isSafeInteger(result.revision)||result.revision<0) return reply(res,503,{error:'unavailable'});
    const output={revision:result.revision};
    if(req.method==='GET'){
      output.budget=result.payload===null?null:decryptBudget(result.payload,key);
      if(output.budget!==null&&!validBudget(output.budget)) return reply(res,503,{error:'unavailable'});
    }
    return reply(res,200,output);
  }catch{return reply(res,503,{error:'unavailable'});}
}