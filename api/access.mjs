import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import app from '../server/private-app.mjs';
import { syncBudget } from '../server/budget-sync.mjs';

const COOKIE='__Host-moneycrm-session';
const TTL=365*24*60*60;
const digest=value=>createHash('sha256').update(value,'utf8').digest();
const equals=(a,b)=>a.length===b.length&&timingSafeEqual(a,b);
function sign(value,password){return createHmac('sha256',digest(password)).update('moneycrm-session-v1:'+value).digest('base64url')}
function issue(password){const payload=String(Math.floor(Date.now()/1000)+TTL)+'.'+randomBytes(24).toString('base64url');return payload+'.'+sign(payload,password)}
function valid(req,password){
 const token=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
 if(!token||!/^\d{10}\.[A-Za-z0-9_-]{32}\.[A-Za-z0-9_-]{43}$/.test(token))return false;
 const [expiry,nonce,signature]=token.split('.');
 const time=Number(expiry),now=Math.floor(Date.now()/1000);
 return time>now&&time<=now+TTL&&equals(Buffer.from(signature),Buffer.from(sign(expiry+'.'+nonce,password)));
}
function cookie(value,maxAge){return COOKIE+'='+value+'; Path=/; Max-Age='+maxAge+'; HttpOnly; Secure; SameSite=Strict'}
function send(res,status,body){res.statusCode=status;res.setHeader('Content-Type','text/html; charset=utf-8');res.end(body)}
function redirect(res){res.statusCode=303;res.setHeader('Location','/api/access');res.end()}
function login(message='',disabled=false){
 return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#e1e3e7"><meta name="apple-mobile-web-app-capable" content="yes"><title>Мои финансы · Вход</title><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/moneycrm-icon.svg"><style>
 *{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;padding:24px;display:grid;place-items:center;background:#e1e3e7;color:#151619;font:16px/1.45 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}main{width:min(100%,400px);background:#fff;border-radius:34px;padding:30px;box-shadow:0 12px 40px #30374410}.mark{width:63px;height:63px;background:#d7ff00;border-radius:23px;display:grid;place-items:center;margin-bottom:25px}h1{font-size:32px;line-height:1.04;letter-spacing:-1.5px;margin:0 0 12px}p{color:#626976;font-size:14px;margin:0 0 25px}label{font-size:13px;font-weight:650;display:block;margin:0 0 7px}input{width:100%;height:54px;border:1px solid #e0e2e6;border-radius:18px;background:#f0f1f3;padding:0 15px;color:#151619;font-size:16px;outline:none}input:focus{border-color:#7885dc}button{width:100%;height:54px;margin-top:13px;border:0;border-radius:18px;background:#d7ff00;color:#111;font-size:16px;font-weight:800;cursor:pointer}.error{font-size:13px;background:#f1f2f4;padding:12px;border-radius:16px;margin-bottom:16px;color:#444}small{display:block;color:#626976;text-align:center;margin-top:18px;font-size:12px}</style></head><body><main><div class="mark"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3"/></svg></div><h1>Мои финансы</h1><p>Личное пространство. Введи пароль один раз на этом устройстве.</p>${message?'<div class="error" role="alert">'+message+'</div>':''}${disabled?'': '<form method="post" action="/api/access"><label for="password">Пароль</label><input id="password" name="password" type="password" autocomplete="current-password" maxlength="256" required><button type="submit">Войти</button></form><small>Без регистрации · вход сохраняется на устройстве</small>'}</main><script>if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').then(r=>r.update()).catch(()=>{});</script></body></html>`;
}
async function form(req){
 if(req.body&&typeof req.body==='object'&&!Buffer.isBuffer(req.body))return req.body;
 if(typeof req.body==='string'||Buffer.isBuffer(req.body))return Object.fromEntries(new URLSearchParams(req.body.toString()));
 let raw='';for await(const chunk of req){raw+=chunk.toString();if(raw.length>4096)throw Error('Request too large')};return Object.fromEntries(new URLSearchParams(raw))
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0, must-revalidate');
 res.setHeader('Pragma','no-cache');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','same-origin');
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'");
 const password=process.env.MONEYCRM_PASSWORD;
 if(!password||password.length<16||password.length>256)return send(res,503,login('Доступ ещё не настроен владельцем.',true));
 if(new URL(req.url||'/api/access','https://moneycrm.invalid').searchParams.get('sync')==='1') return syncBudget(req,res,valid(req,password));
 if(req.method==='GET'){
  if(!valid(req,password))return send(res,200,login());
  return send(res,200,app);
 }
 if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return send(res,405,'Метод не поддерживается')}
 const origin=req.headers.origin;
 const host=req.headers.host;
 if(!origin||origin!=='https://'+host)return send(res,403,login('Запрос отклонён. Открой приложение напрямую.'));
 if(!String(req.headers['content-type']||'').startsWith('application/x-www-form-urlencoded'))return send(res,415,login('Некорректный запрос.'));
 let data;try{data=await form(req)}catch{return send(res,400,login('Некорректный запрос.'))}
 if(data.action==='logout'){res.setHeader('Set-Cookie',cookie('',0));return redirect(res)}
 const candidate=typeof data.password==='string'?data.password:'';
 if(candidate.length>256||!equals(digest(candidate),digest(password))){
  await new Promise(resolve=>setTimeout(resolve,700));
  return send(res,401,login('Неверный пароль. Попробуй ещё раз.'));
 }
 res.setHeader('Set-Cookie',cookie(issue(password),TTL));
 return redirect(res);
}
