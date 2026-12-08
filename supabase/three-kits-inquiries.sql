-- Run AFTER the existing nap_kit migration. Preserves existing rentals and admin configuration.
BEGIN;
create table if not exists nap_private.inquiries (
 id bigint generated always as identity primary key,
 phone text not null,
 message text not null check (length(message) between 5 and 2000),
 created_at bigint not null
);
create index if not exists inquiries_created_at on nap_private.inquiries(created_at);
alter table nap_private.inquiries enable row level security;
revoke all on nap_private.inquiries from public, anon, authenticated;
revoke all on sequence nap_private.inquiries_id_seq from public, anon, authenticated;
create or replace function public.nap_api(p_action text, p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 t bigint; token text; v_token_hash text; v_phone text; v_student text;
 v_kit integer; v_hours integer; result jsonb; mine jsonb; session_token text;
 v_message text; inquiries jsonb;
 cfg nap_private.admin_config%rowtype;
begin
 -- All writes share this transaction lock, including same-user/different-kit requests.
 perform pg_catalog.pg_advisory_xact_lock(1713020403);
 t := floor(extract(epoch from clock_timestamp())*1000)::bigint;
 delete from nap_private.rentals where ends_at <= t;
 delete from nap_private.admin_sessions where expires_at <= clock_timestamp();
 delete from nap_private.inquiries where created_at <= t-2592000000;
 token := coalesce(p_payload->>'token','');
 v_token_hash := encode(extensions.digest(token,'sha256'),'hex');
 if p_action = 'status' then
   select jsonb_agg(jsonb_build_object('kit',n,'busy',r.kit is not null,'endsAt',r.ends_at) order by n)
   into result from generate_series(1,3) n left join nap_private.rentals r on r.kit=n;
   select jsonb_build_object('kit',r.kit,'startedAt',r.started_at,'endsAt',r.ends_at,'amount',r.amount)
   into mine from nap_private.rentals r where r.token_hash=v_token_hash and length(token)>=32;
   return jsonb_build_object('kits',result,'mine',mine,'now',t);
 elsif p_action = 'inquiry' then
   v_phone := regexp_replace(coalesce(p_payload->>'phone',''),'[[:space:]-]','','g');
   v_message := btrim(coalesce(p_payload->>'message',''));
   if v_phone !~ '^01[016789][0-9]{7,8}$' or length(v_message) not between 5 and 2000
      or coalesce(p_payload->>'consent','') <> 'true' then
     return jsonb_build_object('error','전화번호·문의 내용(5~2,000자)·동의 여부를 확인해주세요.','status',400);
   end if;
   if exists(select 1 from nap_private.inquiries i where i.phone=v_phone and i.created_at>t-60000) then
     return jsonb_build_object('error','문의를 접수했습니다. 추가 문의는 1분 후 보내주세요.','status',429);
   end if;
   insert into nap_private.inquiries(phone,message,created_at) values(v_phone,v_message,t);
   return jsonb_build_object('ok',true);
 elsif p_action = 'reserve' then
   v_phone := regexp_replace(coalesce(p_payload->>'phone',''),'[[:space:]-]','','g');
   v_student := btrim(coalesce(p_payload->>'student',''));
   if v_phone !~ '^01[016789][0-9]{7,8}$' or v_student !~ '^[0-9]{5,12}$'
      or coalesce(p_payload->>'kit','') !~ '^[1-3]$' or coalesce(p_payload->>'hours','') !~ '^[1-6]$'
      or coalesce(p_payload->>'consent','') <> 'true' or token !~ '^[a-f0-9]{64}$' then
     return jsonb_build_object('error','전화번호·학번·이용 시간과 동의 여부를 확인해주세요.','status',400);
   end if;
   v_kit := (p_payload->>'kit')::integer; v_hours := (p_payload->>'hours')::integer;
   if exists(select 1 from nap_private.rentals r where r.kit=v_kit or r.phone=v_phone or r.student=v_student or r.token_hash=v_token_hash) then
     return jsonb_build_object('error','이미 사용 중인 키트이거나 진행 중인 예약이 있습니다.','status',409);
   end if;
   insert into nap_private.rentals values(v_kit,v_phone,v_student,v_token_hash,t,t+v_hours*3600000,v_hours*2000);
   return jsonb_build_object('ok',true);
 elsif p_action = 'return' then
   if token !~ '^[a-f0-9]{64}$' then return jsonb_build_object('error','예약 확인이 필요합니다.','status',401); end if;
   delete from nap_private.rentals r where r.token_hash=v_token_hash;
   if not found then return jsonb_build_object('error','진행 중인 예약이 없습니다.','status',404); end if;
   return jsonb_build_object('ok',true);
 elsif p_action = 'admin/login' then
   select * into cfg from nap_private.admin_config where id=true;
   if not found then return jsonb_build_object('error','관리자 설정이 아직 완료되지 않았습니다.','status',503); end if;
   if cfg.window_start <= clock_timestamp()-interval '1 minute' then
     update nap_private.admin_config set attempts=0,window_start=clock_timestamp() where id=true;
     cfg.attempts := 0;
   end if;
   if cfg.attempts >= 10 then return jsonb_build_object('error','로그인 시도가 많습니다. 1분 후 다시 시도해주세요.','status',429); end if;
   update nap_private.admin_config set attempts=attempts+1 where id=true;
   if length(coalesce(p_payload->>'password','')) not between 8 and 72
      or extensions.crypt(p_payload->>'password',cfg.password_hash) is distinct from cfg.password_hash then
     return jsonb_build_object('error','관리자 로그인 코드가 일치하지 않습니다.','status',401);
   end if;
   session_token := encode(extensions.gen_random_bytes(32),'hex');
   insert into nap_private.admin_sessions values(encode(extensions.digest(session_token,'sha256'),'hex'),clock_timestamp()+interval '8 hours');
   return jsonb_build_object('ok',true,'token',session_token);
 elsif p_action in ('admin/rentals','admin/logout') then
   if token !~ '^[a-f0-9]{64}$' or not exists(select 1 from nap_private.admin_sessions s where s.token_hash=v_token_hash) then
     return jsonb_build_object('error','관리자 로그인이 필요합니다.','status',401);
   end if;
   if p_action='admin/logout' then
     delete from nap_private.admin_sessions s where s.token_hash=v_token_hash;
     return jsonb_build_object('ok',true);
   end if;
   select coalesce(jsonb_agg(jsonb_build_object('kit',r.kit,'phone',r.phone,'student',r.student,'startedAt',r.started_at,'endsAt',r.ends_at,'amount',r.amount) order by r.kit),'[]'::jsonb)
     into result from nap_private.rentals r;
   select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'phone',i.phone,'message',i.message,'createdAt',i.created_at) order by i.created_at desc,i.id desc),'[]'::jsonb)
     into inquiries from (select * from nap_private.inquiries order by created_at desc,id desc limit 100) i;
   return jsonb_build_object('rentals',result,'inquiries',inquiries,'now',t);
 end if;
 return jsonb_build_object('error','지원하지 않는 요청입니다.','status',404);
end;
$$;
revoke all on function public.nap_api(text,jsonb) from public;
grant execute on function public.nap_api(text,jsonb) to anon, authenticated;

COMMIT;
