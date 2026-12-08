const $=id=>document.getElementById(id);
let status=null,selected=1,hours=1,online=false,pending=false,polling=false;
const time=n=>new Date(n).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Seoul'});
const money=n=>n.toLocaleString('ko-KR')+'원';
function message(text){$('message').textContent=text;$('message').hidden=!text;}
const kitButtons=Array.from({length:3},(_,i)=>{const b=document.createElement('button');b.type='button';b.innerHTML='<span class="kit-icon"><svg viewBox="0 0 60 44" fill="none" aria-hidden="true"><path d="M9 5Q30 10 51 5Q46 22 51 39Q30 34 9 39Q14 22 9 5Z" fill="currentColor"/><path d="M16 11Q30 14 44 11M15 32Q30 29 45 32" stroke="white" stroke-opacity=".5" stroke-width="1.5"/></svg></span><strong>'+ (i+1)+'번</strong><span class="kit-state"></span><small></small>';b.onclick=()=>{selected=i+1;message('');render();};$('kits').append(b);return b;});
function render(){
 const available=status?.kits.filter(k=>k.kit<=3&&!k.busy).length??0,mine=status?.mine;
 $('available').textContent=online?available:'–';$('live').className='live '+(online?'':'offline');$('live').lastElementChild.textContent=online?'실시간 현황':'연결 확인 중';$('connection').hidden=online;
 kitButtons.forEach((b,i)=>{const k=status?.kits[i];b.className='kit '+(k?.busy?'occupied':selected===i+1?'selected':'');b.disabled=!online||!!k?.busy||!!mine||pending;b.setAttribute('aria-pressed',String(selected===i+1&&!k?.busy));b.setAttribute('aria-label',`${i+1}번 ${!online?'확인 중':k?.busy?'사용중':'예약 가능'}`);b.querySelector('.kit-state').textContent=!online?'확인 중':k?.busy?'사용중':'예약 가능';b.querySelector('small').textContent=k?.busy?time(k.endsAt)+' 종료 예정':selected===i+1&&online?'선택한 키트':' ';});
 $('new-booking').hidden=!!mine;$('my-booking').hidden=!mine;$('selected-kit').textContent=selected+'번 키트';$('hours').textContent=hours+'시간';$('amount').textContent=money(hours*2000);$('decrease').disabled=hours===1||pending;$('increase').disabled=hours===6||pending;
 const unavailable=status?.kits[selected-1]?.busy;
 $('reserve').disabled=pending||!online||!available||unavailable;$('reserve').textContent=pending?'예약 중…':!online?'현황 확인 중…':!available?'모든 키트가 사용 중이에요':unavailable?'다른 키트를 선택해주세요':'예약 내용 확인';
 $('finish').disabled=pending||!online;
 if(mine){$('my-kit').textContent=mine.kit+'번 키트 사용중';$('my-time').textContent=time(mine.startedAt)+' — '+time(mine.endsAt);$('my-amount').textContent=money(mine.amount);$('return-deadline').textContent=time(mine.endsAt-5*60000)+'까지 반납해주세요. (이용 종료 5분 전)';}
}
async function refresh(){if(polling)return;polling=true;try{const r=await NapApi.fetch('/api/kits',{cache:'no-store',signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error();status=await r.json();online=true;}catch{online=false;}finally{polling=false;render();}}
async function post(body){const r=await NapApi.fetch('/api/kits',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Error(d.error||'요청을 처리하지 못했습니다.');return d;}
let draft=null;
$('reservation-form').onsubmit=e=>{e.preventDefault();if(pending||!online)return;const values=new FormData(e.currentTarget);draft={kit:selected,hours,phone:values.get('phone'),student:values.get('student'),consent:values.get('consent')==='on'};$('confirm-summary').textContent=selected+'번 키트 · '+hours+'시간';$('confirm-amount').textContent=money(hours*2000);$('confirm-error').hidden=true;$('booking-confirm').showModal();};
$('cancel-reserve').onclick=()=>{if(!pending)$('booking-confirm').close();};
$('booking-confirm').addEventListener('cancel',e=>{if(pending)e.preventDefault();});
$('booking-confirm').addEventListener('close',()=>{draft=null;});
$('confirm-reserve').onclick=async()=>{if(pending||!draft)return;pending=true;render();$('confirm-reserve').disabled=true;$('cancel-reserve').disabled=true;try{await post(draft);$('reservation-form').reset();$('booking-confirm').close();message('예약되었습니다. 아래 계좌로 이용 금액을 입금해주세요.');}catch(error){$('confirm-error').textContent=error.message||'예약을 처리하지 못했습니다. 다시 시도해주세요.';$('confirm-error').hidden=false;}finally{pending=false;$('confirm-reserve').disabled=false;$('cancel-reserve').disabled=false;await refresh();render();}};
$('decrease').onclick=()=>{hours=Math.max(1,hours-1);render();};$('increase').onclick=()=>{hours=Math.min(6,hours+1);render();};
$('retry').onclick=refresh;$('return').onclick=()=>{$('return-confirm').hidden=false;$('return').hidden=true;};$('keep').onclick=()=>{$('return-confirm').hidden=true;$('return').hidden=false;};
$('finish').onclick=async()=>{if(pending)return;pending=true;render();try{await post({action:'return'});message('반납이 완료되었습니다. 오늘의 남은 시간도 가볍게 보내세요.');$('keep').click();}catch(error){message(error.message);}finally{pending=false;await refresh();render();}};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText('17130204031339');$('copy').textContent='복사됨';setTimeout(()=>$('copy').textContent='복사',2500);}catch{message('계좌번호 17130204031339를 직접 복사해주세요.');}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});window.addEventListener('online',refresh);window.addEventListener('offline',()=>{online=false;render();});
render();refresh();setInterval(()=>{if(!document.hidden)refresh();},3000);

$('inquiry-form').onsubmit=async e=>{e.preventDefault();const button=$('send-inquiry');if(button.disabled)return;button.disabled=true;const values=new FormData(e.currentTarget);const result=$('inquiry-result');try{const r=await NapApi.fetch('/api/inquiries',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:values.get('phone'),message:values.get('message'),consent:values.get('consent')==='on'})});const data=await r.json();if(!r.ok)throw Error(data.error||'문의를 보내지 못했습니다.');e.target.reset();result.textContent='문의가 접수되었습니다. 관리자가 확인 후 연락드리겠습니다.';}catch(error){result.textContent=error.message||'연결을 확인하고 다시 시도해주세요.';}finally{result.hidden=false;button.disabled=false;}};
