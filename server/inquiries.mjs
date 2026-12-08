const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function submitInquiry(request,db){
 if(request.method!=='POST')return reply({error:'지원하지 않는 요청입니다.'},405);
 if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'허용되지 않은 요청입니다.'},403);
 let body;try{body=await request.json();}catch{return reply({error:'올바른 요청 형식이 아닙니다.'},400);}
 const phone=typeof body?.phone==='string'?body.phone.replace(/[\s-]/g,''):'';
 const message=typeof body?.message==='string'?body.message.trim():'';
 if(!/^01[016789]\d{7,8}$/.test(phone)||message.length<5||message.length>2000||body?.consent!==true)return reply({error:'전화번호·문의 내용(5~2,000자)·동의 여부를 확인해주세요.'},400);
 const now=Date.now();db.prepare('DELETE FROM inquiries WHERE created_at <= ?').run(now-30*86400000);
 if(db.prepare('SELECT 1 FROM inquiries WHERE phone=? AND created_at>?').get(phone,now-60000))return reply({error:'문의를 접수했습니다. 추가 문의는 1분 후 보내주세요.'},429);
 db.prepare('INSERT INTO inquiries(phone,message,created_at) VALUES(?,?,?)').run(phone,message,now);
 return reply({ok:true},201);
}
