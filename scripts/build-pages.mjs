import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
mkdirSync('docs/admin',{recursive:true});
const config=JSON.parse(readFileSync('supabase/public-config.json','utf8'));
if(config.url && config.key){
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.url)) throw new Error('Invalid Supabase project URL');
 if(config.key.startsWith('sb_secret_')) throw new Error('Secret keys must never be published');
 if(!config.key.startsWith('sb_publishable_')){
   let claims;try{claims=JSON.parse(Buffer.from(config.key.split('.')[1],'base64url').toString());}catch{throw new Error('Use a publishable or anon key');}
   if(claims.role!=='anon') throw new Error('Only an anon key can be published');
 }
 const shared='<script src="./supabase-config.js" defer></script><script src="./api-client.js" defer></script>';
 let page=readFileSync('public/index.html','utf8').replace('href="/style.css"','href="./style.css"').replace('<script src="/api-client.js" defer></script>',shared).replace('src="/app.js"','src="./app.js"').replaceAll('href="/"','href="./"').replaceAll('href="/admin"','href="./admin/"').replace('반납 즉시 또는 이용 종료 후 1분 이내 삭제됩니다.','반납 즉시 또는 이용 종료 후 다음 현황 조회 시 삭제됩니다.');
 let admin=readFileSync('public/admin.html','utf8').replace('href="/style.css"','href="../style.css"').replace('<script src="/api-client.js" defer></script>',shared.replaceAll('./','../')).replace('src="/admin.js"','src="../admin.js"').replaceAll('href="/"','href="../"');
 writeFileSync('docs/index.html',page);writeFileSync('docs/admin/index.html',admin);
 for(const file of ['style.css','app.js','admin.js','api-client.js'])copyFileSync('public/'+file,'docs/'+file);
 writeFileSync('docs/supabase-config.js','globalThis.NAP_SUPABASE='+JSON.stringify(config)+';\n');
 writeFileSync('docs/.nojekyll','');
 console.log('Supabase-connected Pages build generated in docs/');
 process.exit(0);
}
let html=readFileSync('public/index.html','utf8')
 .replace('<script src="/api-client.js" defer></script>','')
 .replace('href="/style.css"','href="./style.css"').replace('src="/app.js"','src="./pages.js"')
 .replaceAll('href="/"','href="./"').replaceAll('href="/admin"','href="./admin/"')
 .replace('<form id="inquiry-form">','<p class="payment-note">온라인 문의 연결 준비 중입니다.</p><form id="inquiry-form" inert>')
 .replace('<main>','<main><p class="connection" role="status"><strong>예약 서비스 준비 중</strong><br>현재는 이용 안내 화면입니다. 온라인 예약·실시간 현황·관리자 조회는 아직 지원하지 않습니다. 예약 확인 전 입금하지 마세요.</p>')
 .replace('연결 확인 중','현황 미연결').replace('현황을 불러오고 있습니다. <button id="retry">다시 확인</button>','실시간 사용 여부는 운영자에게 확인해주세요.')
 .replace('다른 이용자의 예약과 반납이 3초마다 반영됩니다.<br>사용 중인 키트는 종료 시간 이후 예약할 수 있어요.','현재 화면에는 실제 예약 현황이 표시되지 않습니다.')
 .replace('<form id="reservation-form">','<form id="reservation-form"><fieldset disabled style="border:0;padding:0;margin:0;min-width:0">')
 .replace('</form></div>','</fieldset></form></div>')
 .replace('현황 확인 중…','온라인 예약 준비 중')
 .replace('전화번호·학번은 관리자만 확인하며, 반납 즉시 또는 이용 종료 후 1분 이내 삭제됩니다. 내 예약은 예약한 브라우저에서 확인할 수 있어요.','이 안내 페이지에서는 전화번호·학번을 수집하거나 예약을 저장하지 않습니다.');
writeFileSync('docs/index.html',html);
copyFileSync('public/style.css','docs/style.css');
writeFileSync('docs/style.css',readFileSync('docs/style.css','utf8')+'\nfieldset>label{display:block;font-size:14px;font-weight:500;margin:17px 0 8px}');
writeFileSync('docs/.nojekyll','');
writeFileSync('docs/pages.js',`const kits=document.getElementById('kits');
for(let kit=1;kit<=3;kit++){const b=document.createElement('button');b.className='kit';b.disabled=true;b.innerHTML='<span class="kit-icon"><svg viewBox="0 0 60 44" aria-hidden="true"><path d="M9 5Q30 10 51 5Q46 22 51 39Q30 34 9 39Q14 22 9 5Z" fill="currentColor"/></svg></span><strong>'+kit+'번</strong><span class="kit-state">현황 미연결</span>';kits.append(b);}
document.getElementById('copy').onclick=async()=>{try{await navigator.clipboard.writeText('17130204031339');document.getElementById('copy').textContent='복사됨';}catch{document.getElementById('message').hidden=false;document.getElementById('message').textContent='계좌번호 17130204031339를 직접 복사해주세요.';}};
`);
writeFileSync('docs/admin/index.html',`<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>관리자 | 낮잠키트</title><link rel="stylesheet" href="../style.css"></head><body><header class="header"><a class="brand" href="../">낮잠키트</a></header><main><section class="booking admin-login"><h1>관리자 연결 준비 중</h1><p class="payment-note">현재 공개 페이지에서는 예약 데이터와 관리자 로그인 서버가 연결되어 있지 않습니다.</p><p class="payment-note">로컬 관리자 화면은 서버 실행 후 localhost:3000/admin에서 이용할 수 있습니다.</p><a class="secondary" href="../">이용 안내로 돌아가기</a></section></main></body></html>`);
console.log('GitHub Pages files generated in docs/');
