import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
for(const file of ['server/inquiries.mjs','server/index.mjs','server/api.mjs','server/reservations.mjs','public/api-client.js','public/app.js','public/admin.js','server/admin.mjs','server/database.mjs']){
 const result=spawnSync(process.execPath,['--check',file],{stdio:'inherit'});
 if(result.status!==0)process.exit(result.status||1);
}
mkdirSync('dist',{recursive:true});
cpSync('public','dist/public',{recursive:true});cpSync('server','dist/server',{recursive:true});
const pkg=JSON.parse(readFileSync('package.json','utf8'));pkg.scripts={start:'node --experimental-sqlite server/index.mjs'};
writeFileSync('dist/package.json',JSON.stringify(pkg,null,2)+'\n');
console.log('Build complete: dist/ (run npm start inside dist)');
