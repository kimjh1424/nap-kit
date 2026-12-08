import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { submitInquiry } from './inquiries.mjs';
import { GET, POST } from './api.mjs';
import { initializeDatabase } from './database.mjs';
import { createAdmin, loadAdminPassword } from './admin.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
export function createApp({databasePath=join(process.env.DATA_DIR||join(root,'data'),'nap-kit.sqlite')}={}) {
 if(databasePath!==':memory:')mkdirSync(dirname(databasePath),{recursive:true});
 const db=new DatabaseSync(databasePath);db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');initializeDatabase(db);
 const admin=createAdmin({db,password:loadAdminPassword(join(process.env.DATA_DIR||join(root,'data'),'admin-password.txt'))});
 const DB={prepare(sql){let args=[];return {bind(...values){args=values;return this;},async all(){return {results:db.prepare(sql).all(...args)};},async run(){const result=db.prepare(sql).run(...args);return {meta:{changes:Number(result.changes)}};}};}};
 const cleanup=setInterval(()=>db.prepare('DELETE FROM rentals WHERE ends_at <= ?').run(Date.now()),60000);cleanup.unref();
 const server=createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,process.env.PUBLIC_ORIGIN||process.env.RENDER_EXTERNAL_URL||('http://'+(req.headers.host||'localhost')));
   if(url.pathname==='/api/inquiries'||url.pathname==='/api/kits'||url.pathname.startsWith('/api/admin/')){
    if(!['GET','POST'].includes(req.method)){res.writeHead(405,{'Allow':'GET, POST'});res.end();return;}
    let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>16384){res.writeHead(413);res.end();return;}}
    const request=new Request(url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body}:{})});
    const response=await(url.pathname==='/api/inquiries'?submitInquiry(request,db):url.pathname.startsWith('/api/admin/')?admin(request):(req.method==='GET'?GET:POST)(request,{DB}));
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return;
   }
   if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
   const files={'/api-client.js':['api-client.js','text/javascript; charset=utf-8'],'/admin/':['admin.html','text/html; charset=utf-8'],'/admin':['admin.html','text/html; charset=utf-8'],'/admin.js':['admin.js','text/javascript; charset=utf-8'],'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
   const file=files[url.pathname];if(!file){res.writeHead(404);res.end('Not found');return;}
   res.writeHead(200,{'Content-Type':file[1],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'});res.end(req.method==='HEAD'?undefined:readFileSync(join(root,'public',file[0])));
  }catch(error){console.error('Request failed:',error.message);res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.'}));}
 });
 server.on('close',()=>{clearInterval(cleanup);db.close();});
 return {server,db};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const port=Number(process.env.PORT)||3000;const {server}=createApp();
 server.on('error',error=>{console.error(error.code==='EADDRINUSE'?`포트 ${port}가 사용 중입니다. PORT=3001 npm run dev 로 실행해주세요.`:error.message);process.exitCode=1;});
 server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log(`\n  낮잠키트\n  Local: http://localhost:${port}\n  예약 데이터: data/nap-kit.sqlite\n  관리자: /admin (비밀번호: ADMIN_PASSWORD 환경변수 또는 data/admin-password.txt)\n`));
}
