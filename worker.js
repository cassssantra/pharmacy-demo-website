const TTL=8*60*60, COOKIE="__Host-medora_session", LIMIT=10, WINDOW=900;
const enc=new TextEncoder();
const CFG={
 medicines:{fields:["name","category","form","quantity"],required:["name","category"]},
 licenses:{fields:["type","number","holder","authority","issue","expiry","address","status","document_key"],required:["type","number","holder","authority","issue","expiry","address","status"]},
 pharmacists:{fields:["name","qualification","registration","authority","status","hours","photo_key"],required:["name","qualification","registration","authority","status","hours"]},
 pharmacy_info:{fields:["address","hours","sunday","email","phone"],required:["address","hours","sunday","email","phone"]}
};
const now=()=>Math.floor(Date.now()/1000);
const json=(obj,status=200,headers={})=>Response.json(obj,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...headers}});
const fail=(message,status=400)=>json({success:false,error:message},status);
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
async function sha(s){return new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(s)))}
async function mac(password,s){const key=await crypto.subtle.importKey("raw",enc.encode(password),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return hex(await crypto.subtle.sign("HMAC",key,enc.encode(s)))}
function equal(a,b){let d=a.length^b.length;for(let i=0;i<a.length;i++)d|=a[i]^b[i];return d===0}
function setup(env){return typeof env.ADMIN_PASSWORD==="string"&&env.ADMIN_PASSWORD.length>=16}
function token(request){const match=(request.headers.get("Cookie")||"").match(/(?:^|;\s*)__Host-medora_session=([a-f0-9]{64})(?:;|$)/);return match?.[1]||null}
function cookie(t,age){return COOKIE+"="+t+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+age}
async function session(request,env){if(!setup(env))return null;const t=token(request);if(!t)return null;const h=await mac(env.ADMIN_PASSWORD,"session:"+t);const row=await env.DB.prepare("SELECT expires_at FROM admin_sessions WHERE token_hash=? AND expires_at>?").bind(h,now()).first();return row?h:null}
function sameOrigin(request){return request.headers.get("Origin")===new URL(request.url).origin}
async function body(request){const len=Number(request.headers.get("Content-Length")||0);if(len>500000)throw Error("Request too large");if(!request.headers.get("Content-Type")?.includes("application/json"))throw Error("Expected JSON");const text=await request.text();if(text.length>500000)throw Error("Request too large");return JSON.parse(text)}
function validate(type,data){
 if(!data||typeof data!=="object"||Array.isArray(data))throw Error("Invalid record");
 const {fields,required}=CFG[type];const row={};
 for(const f of fields){
  if(f==="quantity"){const q=data[f];if(!Number.isSafeInteger(q)||q<0||q>10000000)throw Error("Quantity must be a non-negative whole number (max 10000000)");row[f]=q;continue}
  const v=data[f]??"";if(typeof v!=="string")throw Error("Invalid "+f);row[f]=v.trim();if(row[f].length>2000)throw Error(f+" is too long");
  if(required.includes(f)&&!row[f])throw Error(f+" is required");
 }
 if(type==="licenses"){
  for(const f of ["issue","expiry"]){if(!/^\d{4}-\d{2}-\d{2}$/.test(row[f])||Number.isNaN(Date.parse(row[f]+"T00:00:00Z"))||new Date(row[f]+"T00:00:00Z").toISOString().slice(0,10)!==row[f])throw Error("Invalid "+f+" date")}
  if(row.expiry<row.issue)throw Error("Expiry must not precede issue date");
  if(row.document_key&&!/^documents\/[a-f0-9-]{36}\.pdf$/.test(row.document_key))throw Error("Invalid document key");
 }
 if(type==="pharmacists"){
  if(!["Appointed","Not appointed"].includes(row.status))throw Error("Invalid appointment status");
  if(row.photo_key&&!/^photos\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(row.photo_key))throw Error("Invalid photo key");
 }
 return row;
}
async function all(env,table){const {results}=await env.DB.prepare("SELECT * FROM "+table+" ORDER BY id").all();return results||[]}
function audit(env,action,entity,ref){return env.DB.prepare("INSERT INTO audit_logs(action,entity,record_ref) SELECT ?,?,? WHERE changes()>0").bind(action,entity,String(ref))}
async function login(request,env){
 if(!setup(env))return fail("Admin login not configured. Set ADMIN_PASSWORD in Cloudflare.",503);
 const data=await body(request);if(typeof data.username!=="string"||typeof data.password!=="string"||data.password.length>1024||data.username.length>100)return fail("Invalid credentials",401);
 const t=now(),key=await mac(env.ADMIN_PASSWORD,"rate:"+ (request.headers.get("CF-Connecting-IP")||"unknown"));
 await env.DB.prepare("DELETE FROM login_attempts WHERE window_start<?").bind(t-WINDOW*2).run();
 const attempt=await env.DB.prepare("INSERT INTO login_attempts(client_key,attempts,window_start) VALUES(?,1,?) ON CONFLICT(client_key) DO UPDATE SET attempts=CASE WHEN window_start<=? THEN 1 ELSE attempts+1 END, window_start=CASE WHEN window_start<=? THEN excluded.window_start ELSE window_start END RETURNING attempts").bind(key,t,t-WINDOW,t-WINDOW).first();
 if(attempt.attempts>LIMIT)return fail("Too many login attempts. Try again in 15 minutes.",429);
 const valid=equal(await sha(data.password),await sha(env.ADMIN_PASSWORD));
 if(!valid||data.username!=="admin")return fail("Invalid username or password",401);
 const raw=hex(crypto.getRandomValues(new Uint8Array(32))),h=await mac(env.ADMIN_PASSWORD,"session:"+raw);
 await env.DB.batch([env.DB.prepare("DELETE FROM admin_sessions WHERE expires_at<=?").bind(t),env.DB.prepare("DELETE FROM login_attempts WHERE client_key=?").bind(key),env.DB.prepare("INSERT INTO admin_sessions(token_hash,expires_at) VALUES(?,?)").bind(h,t+TTL)]);
 return json({success:true,username:"admin"},200,{"Set-Cookie":cookie(raw,TTL)});
}
async function publicSite(env){
 const [licenses,pharmacists,info]=await Promise.all([all(env,"licenses"),all(env,"pharmacists"),env.DB.prepare("SELECT * FROM pharmacy_info WHERE id=1").first()]);
 return json({success:true,licenses,pharmacists,contact:info});
}
async function change(env,type,id,method,data){
 const fields=CFG[type].fields;const row=method==="DELETE"?null:validate(type,data);
 if(type==="pharmacy_info"&&(method!=="PUT"||id!==1))return fail("Store settings require PUT /1",405);
 if(method==="POST"&&id===null){
  const sql="INSERT INTO "+type+"("+fields.join(",")+",updated_at) VALUES("+fields.map(()=>"?").join(",")+",CURRENT_TIMESTAMP)";
  const r=await env.DB.batch([env.DB.prepare(sql).bind(...fields.map(k=>row[k])),audit(env,"create",type,row.name||row.number||row.type||"record")]);return json({success:true,id:r[0].meta.last_row_id},201);
 }
 if(!id)return fail("Invalid record ID");
 if(method==="PUT"){
  const sql="UPDATE "+type+" SET "+fields.map(k=>k+"=?").join(",")+",updated_at=CURRENT_TIMESTAMP WHERE id=?";
  const r=await env.DB.batch([env.DB.prepare(sql).bind(...fields.map(k=>row[k]),id),audit(env,"update",type,id)]);
  return r[0].meta.changes?json({success:true}):fail("Record not found",404);
 }
 if(method==="DELETE"){
  const r=await env.DB.batch([env.DB.prepare("DELETE FROM "+type+" WHERE id=?").bind(id),audit(env,"delete",type,id)]);
  return r[0].meta.changes?json({success:true}):fail("Record not found",404);
 }
 return fail("Method not allowed",405);
}
async function bulk(env,data){
 if(!Array.isArray(data.records)||!data.records.length||data.records.length>200)return fail("Import 1–200 records per batch");
 const rows=data.records.map(r=>validate("medicines",r));const statements=[];
 for(let i=0;i<rows.length;i+=20){const chunk=rows.slice(i,i+20);statements.push(env.DB.prepare("INSERT INTO medicines(name,category,form,quantity) VALUES "+chunk.map(()=>"(?,?,?,?)").join(",")).bind(...chunk.flatMap(r=>[r.name,r.category,r.form,r.quantity])))}
 statements.push(env.DB.prepare("INSERT INTO audit_logs(action,entity,record_ref) VALUES('bulk_create','medicines',?)").bind(String(rows.length)));
 await env.DB.batch(statements);return json({success:true,count:rows.length},201);
}
function detect(bytes){
 const b=new Uint8Array(bytes);if(b.length>=5&&String.fromCharCode(...b.slice(0,5))==="%PDF-")return ["documents","pdf","application/pdf"];
 if(b.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v))return ["photos","png","image/png"];
 if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return ["photos","jpg","image/jpeg"];
 if(b.length>=12&&String.fromCharCode(...b.slice(0,4))==="RIFF"&&String.fromCharCode(...b.slice(8,12))==="WEBP")return ["photos","webp","image/webp"];
 return null;
}
async function upload(request,env){
 if(!env.FILES)return fail("R2 file storage is not configured",503);
 if(Number(request.headers.get("Content-Length")||0)>5*1024*1024)return fail("Maximum file size 5 MB",413);
 const bytes=await request.arrayBuffer();if(bytes.byteLength>5*1024*1024)return fail("Maximum file size 5 MB",413);
 const kind=detect(bytes);if(!kind)return fail("Upload a PDF, JPEG, PNG or WebP only");
 const [folder,ext,mime]=kind,key=folder+"/"+crypto.randomUUID()+"."+ext;
 await env.FILES.put(key,bytes,{httpMetadata:{contentType:mime}});return json({success:true,key},201);
}
async function getFile(env,key){
 if(!env.FILES||! /^(documents\/[a-f0-9-]{36}\.pdf|photos\/[a-f0-9-]{36}\.(png|jpg|webp))$/.test(key))return fail("File not found",404);
 const sql=key.startsWith("documents/")?"SELECT id FROM licenses WHERE document_key=?":"SELECT id FROM pharmacists WHERE photo_key=?";
 if(!await env.DB.prepare(sql).bind(key).first())return fail("File not found",404);
 const obj=await env.FILES.get(key);if(!obj)return fail("File not found",404);
 const headers=new Headers({"Cache-Control":"public, max-age=300","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox"});
 obj.writeHttpMetadata(headers);if(key.endsWith(".pdf"))headers.set("Content-Disposition",'attachment; filename="license.pdf"');
 return new Response(obj.body,{headers});
}
export default {async fetch(request,env){
 const url=new URL(request.url),p=url.pathname,m=request.method;
 if(!p.startsWith("/api/"))return env.ASSETS.fetch(request);
 try{
  if(p==="/api/health"&&m==="GET"){const r=await env.DB.prepare("SELECT 1 AS connected").first();return json({status:"ok",backend:"Cloudflare Worker",databaseBound:true,databaseConnected:r.connected===1})}
  if(p==="/api/medicines"&&m==="GET"){const medicines=await all(env,"medicines");return json({success:true,count:medicines.length,medicines})}
  if(p==="/api/site"&&m==="GET")return await publicSite(env);
  if(p.startsWith("/api/files/")&&m==="GET")return await getFile(env,p.slice(11));
  if(!p.startsWith("/api/admin/"))return fail("API route not found",404);
  if(m!=="GET"&&!sameOrigin(request))return fail("Invalid request origin",403);
  if(p==="/api/admin/login"&&m==="POST")return await login(request,env);
  const s=await session(request,env);
  if(p==="/api/admin/logout"&&m==="POST"){if(s)await env.DB.prepare("DELETE FROM admin_sessions WHERE token_hash=?").bind(s).run();return json({success:true},200,{"Set-Cookie":cookie("",0)})}
  if(!s)return fail("Sign in required",401);
  if(p==="/api/admin/session"&&m==="GET")return json({success:true,username:"admin",filesEnabled:!!env.FILES});
  if(p==="/api/admin/audit"&&m==="GET"){const {results}=await env.DB.prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 50").all();return json({success:true,records:results})}
  if(p==="/api/admin/import"&&m==="POST")return await bulk(env,await body(request));
  if(p==="/api/admin/upload"&&m==="POST")return await upload(request,env);
  const match=p.match(/^\/api\/admin\/(medicines|licenses|pharmacists|pharmacy_info)(?:\/(\d+))?$/);
  if(!match)return fail("API route not found",404);
  const type=match[1],id=match[2]?Number(match[2]):null;if(id!==null&&!Number.isSafeInteger(id))return fail("Invalid ID");
  if(m==="GET"&&id===null)return json({success:true,records:await all(env,type)});
  if(!["POST","PUT","DELETE"].includes(m))return fail("Method not allowed",405);
  return await change(env,type,id,m,m==="DELETE"?null:await body(request));
 }catch(e){console.error("API failure",p,e?.message);if(e instanceof SyntaxError)return fail("Invalid JSON");if(e?.message&&(/^(Invalid|Expected|Request too large|Quantity|Expiry|Import|Upload)/.test(e.message)||/ (is required|is too long)$/.test(e.message)))return fail(e.message);return fail("Server error. Check Worker logs and database setup.",500)}
}};
