import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
export function loadAdminPassword(file) {
  if(process.env.ADMIN_PASSWORD) {
    if(process.env.ADMIN_PASSWORD.length<8) throw new Error('ADMIN_PASSWORD는 8자 이상이어야 합니다.');
    return process.env.ADMIN_PASSWORD;
  }
  if(!existsSync(file)) {
    mkdirSync(dirname(file),{recursive:true});
    writeFileSync(file,randomBytes(24).toString('base64url')+'\n',{mode:0o600,flag:'wx'});
  }
  const password=readFileSync(file,'utf8').trim();
  if(password.length<8) throw new Error('관리자 비밀번호 파일에는 8자 이상 비밀번호가 필요합니다.');
  return password;
}
const reply=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}});
export function createAdmin({password,db,now=Date.now}) {
  const salt=randomBytes(16), key=scryptSync(password,salt,64), sessions=new Map();
  let failures=0,blockedUntil=0;
  const session=request=>request.headers.get('cookie')?.match(/(?:^|;\s*)nap_admin=([a-f0-9]{64})(?:;|$)/)?.[1];
  const cookie=(request,value,age)=>`nap_admin=${value}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${age}${new URL(request.url).protocol==='https:'?'; Secure':''}`;
  return async function handle(request) {
    const path=new URL(request.url).pathname;
    for(const [id,expiry] of sessions) if(expiry<=now()) sessions.delete(id);
    if(request.method==='POST'&&request.headers.get('origin')!==new URL(request.url).origin) return reply({error:'허용되지 않은 요청입니다.'},403);
    if(path==='/api/admin/login'&&request.method==='POST') {
      if(now()<blockedUntil) return reply({error:'로그인 시도가 많습니다. 1분 후 다시 시도해주세요.'},429);
      let body;try{body=await request.json();}catch{return reply({error:'올바른 요청 형식이 아닙니다.'},400);}
      const value=body?.password;
      if(typeof value!=='string'||value.length>256) return reply({error:'비밀번호를 입력해주세요.'},400);
      if(!timingSafeEqual(key,scryptSync(value,salt,64))) {
        if(++failures>=5){blockedUntil=now()+60000;failures=0;}
        return reply({error:'관리자 비밀번호가 일치하지 않습니다.'},401);
      }
      failures=0;
      const previous=session(request);if(previous)sessions.delete(previous);
      if(sessions.size>=100) sessions.delete(sessions.keys().next().value);
      const id=randomBytes(32).toString('hex');sessions.set(id,now()+8*3600000);
      return reply({ok:true},200,{'Set-Cookie':cookie(request,id,8*3600)});
    }
    if(!sessions.has(session(request))) return reply({error:'관리자 로그인이 필요합니다.'},401);
    if(path==='/api/admin/logout'&&request.method==='POST') {
      sessions.delete(session(request));return reply({ok:true},200,{'Set-Cookie':cookie(request,'',0)});
    }
    if(path==='/api/admin/rentals'&&request.method==='GET') {
      const rentals=db.prepare('SELECT kit,phone,student,started_at AS startedAt,ends_at AS endsAt,amount FROM rentals WHERE ends_at > ? ORDER BY kit').all(now());
      db.prepare('DELETE FROM inquiries WHERE created_at <= ?').run(now()-30*86400000);
      const inquiries=db.prepare('SELECT id,phone,message,created_at AS createdAt FROM inquiries ORDER BY created_at DESC,id DESC LIMIT 100').all();
      return reply({rentals,inquiries,now:now()});
    }
    return reply({error:'지원하지 않는 요청입니다.'},404);
  };
}
