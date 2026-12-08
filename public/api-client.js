// The only browser credential is the Supabase publishable/anon key.
// Password checks and access to personal data happen inside the database RPC.
(() => {
  const config=globalThis.NAP_SUPABASE;
  if(!config?.url||!config?.key){globalThis.NapApi={fetch:(url,options)=>fetch(url,options)};return;}
  const prefix='nap-kit:'+config.url;
  function getBookingToken(){
    let token=localStorage.getItem(prefix+':booking');
    if(!/^[a-f0-9]{64}$/.test(token||'')){
      token=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
      localStorage.setItem(prefix+':booking',token);
    }
    return token;
  }
  globalThis.NapApi={async fetch(path,options={}){
    let payload=options.body?JSON.parse(options.body):{};
    let action;
    if(path==='/api/kits'){
      action=options.method==='POST'?(payload.action==='return'?'return':'reserve'):'status';
      try{payload.token=getBookingToken();}catch{return Response.json({error:'예약 확인을 위해 브라우저 저장소 사용을 허용해주세요.'},{status:400});}
    }else if(path==='/api/inquiries'){
      action='inquiry';
    }else if(path.startsWith('/api/admin/')){
      action=path.slice('/api/'.length);
      try{payload.token=sessionStorage.getItem(prefix+':admin')||'';}catch{return Response.json({error:'관리자 로그인을 위해 브라우저 저장소 사용을 허용해주세요.'},{status:400});}
      if(action!=='admin/login'&&!payload.token)return Response.json({error:'관리자 로그인이 필요합니다.'},{status:401});
    }else{return Response.json({error:'지원하지 않는 요청입니다.'},{status:404});}
    const response=await fetch(config.url.replace(/\/$/,'')+'/rest/v1/rpc/nap_api',{
      method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},
      body:JSON.stringify({p_action:action,p_payload:payload}),
      signal:options.signal||AbortSignal.timeout(10000),cache:'no-store'
    });
    if(!response.ok)return Response.json({error:'예약 서버에 연결하지 못했습니다. 잠시 후 다시 시도해주세요.'},{status:response.status});
    const result=await response.json();
    if(result.error){if(result.status===401&&action.startsWith('admin/')&&action!=='admin/login')sessionStorage.removeItem(prefix+':admin');return Response.json(result,{status:result.status||400});}
    if(action==='admin/login')sessionStorage.setItem(prefix+':admin',result.token);
    if(action==='admin/logout')sessionStorage.removeItem(prefix+':admin');
    return Response.json(result);
  }};
})();
