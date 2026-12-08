import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source=readFileSync(new URL('../public/api-client.js',import.meta.url),'utf8');
const storage=()=>{const data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};};
function setup(config={url:'https://example.supabase.co',key:'sb_publishable_test'}){
 const state={NAP_SUPABASE:config},requests=[];let result={ok:true};
 const local=storage(),session=storage();
 const fetch=async(url,options)=>{requests.push({url,options});return Response.json(result);};
 new Function('globalThis','localStorage','sessionStorage','crypto','Response','fetch','AbortSignal',source)(state,local,session,globalThis.crypto,Response,fetch,AbortSignal);
 return {api:state.NapApi,requests,setResult:r=>{result=r;}};
}
test('cloud reservation stores one ownership token and sends no administrator secret',async()=>{
 const {api,requests}=setup();await api.fetch('/api/kits');await api.fetch('/api/kits',{method:'POST',body:JSON.stringify({kit:1,hours:1,phone:'01012345678',student:'20260001',consent:true})});
 const first=JSON.parse(requests[0].options.body),second=JSON.parse(requests[1].options.body);
 assert.equal(first.p_action,'status');assert.equal(second.p_action,'reserve');assert.match(first.p_payload.token,/^[a-f0-9]{64}$/);assert.equal(first.p_payload.token,second.p_payload.token);assert.equal(requests[1].url,'https://example.supabase.co/rest/v1/rpc/nap_api');assert.equal(requests[1].options.headers.apikey,'sb_publishable_test');
});
test('admin requires login, uses issued token, logout clears it',async()=>{
 const {api,requests,setResult}=setup();assert.equal((await api.fetch('/api/admin/rentals')).status,401);assert.equal(requests.length,0);
 setResult({ok:true,token:'a'.repeat(64)});await api.fetch('/api/admin/login',{method:'POST',body:JSON.stringify({password:'test-password'})});
 setResult({rentals:[]});await api.fetch('/api/admin/rentals');assert.equal(JSON.parse(requests.at(-1).options.body).p_payload.token,'a'.repeat(64));
 setResult({ok:true});await api.fetch('/api/admin/logout',{method:'POST',body:'{}'});assert.equal((await api.fetch('/api/admin/rentals')).status,401);
});
test('cloud conflict is preserved and local installation keeps same-origin API',async()=>{
 const cloud=setup();cloud.setResult({error:'conflict',status:409});assert.equal((await cloud.api.fetch('/api/kits')).status,409);
 const local=setup(null);await local.api.fetch('/api/kits');assert.equal(local.requests[0].url,'/api/kits');
});
test('cloud inquiry maps to inquiry RPC without admin token',async()=>{
 const {api,requests}=setup();await api.fetch('/api/inquiries',{method:'POST',body:JSON.stringify({phone:'01012345678',message:'문의 내용입니다.',consent:true})});
 const data=JSON.parse(requests[0].options.body);assert.equal(data.p_action,'inquiry');assert.equal(data.p_payload.message,'문의 내용입니다.');assert.equal(data.p_payload.token,undefined);
});
