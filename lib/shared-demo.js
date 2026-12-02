import {createHmac, randomUUID, timingSafeEqual} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {createStudioRouter} from './studio-router.js';

const same=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);};
const failure=(message,status=429)=>Object.assign(new Error(message),{status,code:'demo_limit'});

// Shared mode is opt-in; local mode retains its existing records and input API.
export function createSharedDemo(provider,directory,options={}){
 const {password,secret,secureCookies=true,maxVisitors=100,maxRecords=30,visitorCalls=20,totalCalls=100,windowMs=3600000,now=Date.now}=options;
 if(!password||password.length<12||!secret||secret.length<32)throw new Error('Shared mode requires a 12+ character DEMO_PASSWORD and a 32+ character DEMO_SESSION_SECRET.');
 const routers=new Map(),budgets=new Map(),attempts=new Map();
 const sign=value=>createHmac('sha256',secret).update(value).digest('hex');
 const cookieName='fold_demo';
 function take(map,key,limit,period){
  const t=now();for(const [k,v] of map)if(v.reset<=t)map.delete(k);
  let entry=map.get(key);if(!entry){entry={n:0,reset:t+period};map.set(key,entry);}
  if(entry.n>=limit)throw failure('Demo request limit reached. Please try again later.');
  entry.n++;
 }
 function auth(req,res,next){
  res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN','Referrer-Policy':'same-origin','Cache-Control':'no-store'});
  const raw=req.get('Authorization')??'';
  let supplied='';if(raw.startsWith('Basic ')){const value=Buffer.from(raw.slice(6),'base64').toString();const i=value.indexOf(':');if(value.slice(0,i)==='demo')supplied=value.slice(i+1);}
  if(!same(supplied,password)){
   try{take(attempts,req.socket.remoteAddress??'unknown',30,300000);}catch(e){return res.status(e.status).send(e.message);}
   return res.status(401).set('WWW-Authenticate','Basic realm="Foldable Thinking demo", charset="UTF-8"').send('Use the demo username and password supplied by the host.');
  }
  let id;const cookie=(req.get('Cookie')??'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  if(cookie){const parts=cookie.split('.');if(parts.length===3){const [candidate,expiry,sig]=parts;const value=candidate+'.'+expiry;if(/^[a-f0-9-]{36}$/.test(candidate)&&/^\d+$/.test(expiry)&&Number(expiry)>now()&&same(sign(value),sig))id=candidate;}}
  if(!id){id=randomUUID();const value=id+'.'+(now()+7*86400000);res.append('Set-Cookie',`${cookieName}=${value}.${sign(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${secureCookies?'; Secure':''}`);}
  req.demoVisitor=id;next();
 }
 function studio(req,res,next){
  const id=req.demoVisitor;if(!id)return res.status(401).json({message:'Open the demo homepage first.'});
  if(!routers.has(id)){
   if(routers.size>=maxVisitors)return res.status(503).json({message:'This demo has reached its visitor capacity. Contact the host.'});
   const dir=path.join(directory,'visitors',id);
   const limited={runStructured:async request=>{
    take(budgets,'visitor:'+id,visitorCalls,windowMs);take(budgets,'all',totalCalls,windowMs);
    return provider.runStructured(request);
   }};
   routers.set(id,{dir,router:createStudioRouter(limited,dir)});
  }
  const item=routers.get(id);
  if(req.method==='POST'&&req.path==='/records'&&fs.readdirSync(item.dir).filter(n=>n.endsWith('.json')).length>=maxRecords)return res.status(429).json({message:'Paper limit reached. Export your existing papers.'});
  item.router(req,res,next);
 }
 return {auth,studio};
}
