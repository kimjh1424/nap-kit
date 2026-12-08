import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { initializeDatabase } from '../server/database.mjs';
import { createAdmin } from '../server/admin.mjs';
const origin='http://localhost:3000';
function req(path,body,cookie='',source=origin){return new Request(origin+'/api/admin/'+path,{method:body?'POST':'GET',headers:{origin:source,cookie},...(body?{body:JSON.stringify(body)}:{})});}
test('admin authentication protects identities, logout and expiry revoke access',async()=>{
 const db=new DatabaseSync(':memory:');initializeDatabase(db);let now=Date.now();
 db.prepare('INSERT INTO rentals VALUES (?,?,?,?,?,?,?,?,?)').run(1,'01012345678','20261234','ph','sh','th',now,now+3600000,2000);
 const admin=createAdmin({password:'test-password',db,now:()=>now});
 assert.equal((await admin(req('rentals'))).status,401);
 assert.equal((await admin(req('login',{password:'wrong'}))).status,401);
 assert.equal((await admin(req('login',{password:'test-password'},'','https://other.example'))).status,403);
 const login=await admin(req('login',{password:'test-password'}));assert.equal(login.status,200);assert.match(login.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
 const cookie=login.headers.get('set-cookie').split(';')[0];const data=await(await admin(req('rentals',null,cookie))).json();assert.equal(data.rentals[0].phone,'01012345678');assert.equal(data.rentals[0].student,'20261234');assert.ok(!JSON.stringify(data).includes('token_hash'));
 assert.equal((await admin(req('logout',{},cookie))).status,200);assert.equal((await admin(req('rentals',null,cookie))).status,401);
 const again=await admin(req('login',{password:'test-password'}));const second=again.headers.get('set-cookie').split(';')[0];now+=8*3600000;assert.equal((await admin(req('rentals',null,second))).status,401);db.close();
});
test('existing database upgrade preserves active rental and is repeatable',()=>{
 const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE rentals (kit INTEGER PRIMARY KEY,phone_hash TEXT,student_hash TEXT,token_hash TEXT,started_at INTEGER,ends_at INTEGER,amount INTEGER)');db.prepare('INSERT INTO rentals VALUES (1,?,?,?,?,?,?)').run('ph','sh','th',1,9999999999999,2000);initializeDatabase(db);initializeDatabase(db);const row=db.prepare('SELECT * FROM rentals').get();assert.equal(row.kit,1);assert.equal(row.phone,null);assert.equal(row.student,null);db.close();
});
test('repeated failed login is throttled',async()=>{const db=new DatabaseSync(':memory:');initializeDatabase(db);let now=Date.now();const admin=createAdmin({password:'test-password',db,now:()=>now});for(let i=0;i<5;i++)assert.equal((await admin(req('login',{password:'wrong'}))).status,401);assert.equal((await admin(req('login',{password:'test-password'}))).status,429);now+=60001;assert.equal((await admin(req('login',{password:'test-password'}))).status,200);db.close();});
