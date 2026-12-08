import { reserveSql, validate } from './reservations.mjs';
const json = (body, status=200, headers={}) => Response.json(body, {status,headers:{'Cache-Control':'no-store',...headers}});
async function hash(text) {return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');}
function token(request) {return request.headers.get('cookie')?.match(/(?:^|;\s*)nap_session=([a-f0-9-]{36})/)?.[1] ?? '';}
export async function GET(request, env) {
  try {
    const now=Date.now();
    const {results}=await env.DB.prepare('SELECT kit,started_at,ends_at,amount,token_hash FROM rentals WHERE ends_at > ?').bind(now).all();
    const session=token(request), digest=session?await hash(session):'';
    return json({now,kits:Array.from({length:3},(_,i)=>{const r=results.find(r=>r.kit===i+1);return {kit:i+1,busy:!!r,endsAt:r?.ends_at??null};}),mine:results.filter(r=>r.token_hash===digest).map(r=>({kit:r.kit,startedAt:r.started_at,endsAt:r.ends_at,amount:r.amount}))[0]??null});
  } catch {return json({error:'현황을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.'},503);}
}
export async function POST(request, env) {
  if (request.headers.get('origin') !== new URL(request.url).origin) return json({error:'허용되지 않은 요청입니다.'},403);
  try {
    let body; try {body=await request.json();} catch {return json({error:'올바른 요청 형식이 아닙니다.'},400);}
    if(!body || typeof body!=='object') return json({error:'올바른 요청 형식이 아닙니다.'},400);
    await env.DB.prepare('DELETE FROM rentals WHERE ends_at <= ?').bind(Date.now()).run();
    if(body.action==='return') {
      const session=token(request);
      if(!session) return json({error:'이 브라우저의 예약을 찾을 수 없습니다.'},401);
      const result=await env.DB.prepare('DELETE FROM rentals WHERE token_hash = ? AND ends_at > ?').bind(await hash(session),Date.now()).run();
      if(!result.meta.changes) return json({error:'진행 중인 예약이 없습니다.'},404);
      return json({ok:true});
    }
    let data; try {data=validate(body);} catch(error) {return json({error:error.message},400);}
    const {phone,student,kit,hours}=data, now=Date.now(), session=token(request)||crypto.randomUUID();
    const [ph,sh,th]=await Promise.all([hash('phone:'+phone),hash('student:'+student),hash(session)]);
    const result=await env.DB.prepare(reserveSql).bind(kit,ph,sh,th,now,now+hours*3600000,hours*2000,phone,student,now,ph,sh,th).run();
    if(!result.meta.changes) return json({error:'이미 사용 중인 키트이거나 진행 중인 예약이 있습니다. 현황을 확인해주세요.'},409);
    return json({ok:true},201,{'Set-Cookie':`nap_session=${session}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${new URL(request.url).protocol==='https:'?'; Secure':''}`});
  } catch {return json({error:'예약 처리에 실패했습니다. 잠시 후 다시 시도해주세요.'},503);}
}
