'use strict';
// Public stock is read from Cloudflare D1 via the same-origin Worker API.
let publicMedicines = [];
let medicineLoading = false;
let medicineError = "";
let medicineRequest = 0;

async function loadMedicines() {
    const requestId = ++medicineRequest;
    medicineLoading = true;
    medicineError = "";
    publicMedicines = [];
    try {
        const response = await fetch("/api/medicines", { cache: "no-store" });
        if (!response.ok) throw new Error("Medicine API request failed");
        const data = await response.json();
        if (data.success !== true || !Array.isArray(data.medicines)) {
            throw new Error("Unexpected medicine API response");
        }
        const rows = data.medicines.map(m => {
            const quantity = Number(m.quantity);
            if (m.quantity == null || !Number.isSafeInteger(quantity) || quantity < 0) {
                throw new Error("Invalid medicine quantity");
            }
            const updated = typeof m.updated_at === "string" ? m.updated_at.slice(0, 10) : "";
            return {
                id: String(m.id),
                name: String(m.name ?? ""),
                category: String(m.category ?? ""),
                form: String(m.form ?? ""),
                quantity,
                updated: /^\d{4}-\d{2}-\d{2}$/.test(updated) ? updated : ""
            };
        });
        if (requestId !== medicineRequest) return;
        publicMedicines = rows;
        if (filters.category !== "All categories" && !rows.some(m => m.category === filters.category)) {
            filters.category = "All categories";
        }
    } catch (error) {
        if (requestId !== medicineRequest) return;
        publicMedicines = [];
        medicineError = "Unable to load medicine inventory. Please refresh and try again.";
        console.error("Medicine API:", error.message);
    } finally {
        if (requestId === medicineRequest) medicineLoading = false;
    }
}
let db={licenses:[],pharmacists:[],contact:{address:'Not supplied',hours:'Not supplied',sunday:'Not supplied',email:'Not supplied',phone:'Not supplied'},updated:''};
let authenticated=false, tab='overview', filters={q:'',category:'All categories',stock:'All availability'},timer;
let routeId=0,siteError='',siteLoading=false,adminBusy=false,adminError='',adminRecords=[],filesEnabled=false,importRows=[];

const app=document.getElementById('app'),modal=document.getElementById('modal'),mc=document.getElementById('modal-content');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=s=>s?new Date(s+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'Not supplied';const today=()=>new Date().toLocaleDateString('en-CA');const stock=m=>m.quantity===0?'Out of stock':m.quantity<=5?'Low stock':'In stock';const tag=(s,cl='')=>'<span class="badge '+cl+'">'+esc(s)+'</span>';const field=(k,v,wide=false)=>'<div class="field '+(wide?'wide':'')+'"><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>';const icon=s=>'<div class="tile-icon" aria-hidden="true">'+s+'</div>';const head=(title,sub)=>'<section class="page-head"><div class="container"><div class="crumb"><a href="#home">Home</a> / '+esc(title)+'</div><h1>'+esc(title)+'</h1><p>'+esc(sub)+'</p></div></section>';const demoNote='<div class="notice">Demonstration data only. This is not an operating pharmacy, a real license, or evidence of regulatory compliance.</div>';
function toast(msg){const el=document.getElementById('toast');el.textContent=msg;el.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('show'),3000)}
function licenseCard(l){return '<article class="record"><div class="record-top"><div><span class="eyebrow">Pharmacy license</span><h3>'+esc(l.type)+'</h3><p>'+esc(l.number)+'</p></div>'+tag(l.status,'gray')+'</div><div class="fields">'+field('License holder',l.holder)+field('Issuing authority',l.authority)+field('Issue date',date(l.issue))+field('Valid until',date(l.expiry))+field('Licensed premises',l.address,true)+'</div><div class="buttons" style="margin-top:22px">'+(l.document_key?'<a class="btn outline small" href="/api/files/'+esc(l.document_key)+'">Download uploaded PDF</a>':'<button class="btn outline small" data-doc="'+esc(l.id)+'">View sample record</button>')+'</div></article>'}
function home(){const l=db.licenses[0];return '<section class="hero"><div class="container hero-grid"><div class="hero-copy"><div class="eyebrow">Your neighbourhood pharmacy</div><h1>Care you can trust.<br><span>Clarity you deserve.</span></h1><p>Get to know your pharmacy. Explore license information, pharmacist credentials and medicine availability in one convenient place.</p><div class="buttons"><a class="btn" href="#medicines">Check medicine availability</a><a class="btn outline" href="#licenses">View license details</a></div></div><div class="hero-photo"><img src="assets/pharmacy.webp" alt="Illustrative modern community pharmacy and pharmacist" onerror="this.style.display=\'none\'"><div class="photo-label">'+icon('✚')+'<div><strong>Healthcare, made transparent</strong><p>Illustrative pharmacy · Cassantra demo</p></div></div></div></div></section><div class="container info-strip"><div class="metric">'+icon('▤')+'<div><small>Primary license</small><strong>'+esc(l?.number||'No sample record')+'</strong></div></div><div class="metric">'+icon('♙')+'<div><small>Appointed pharmacists</small><strong>'+db.pharmacists.filter(p=>p.status==='Appointed').length+' sample profiles</strong></div></div><div class="metric">'+icon('◷')+'<div><small>Information updated</small><strong>'+date(db.updated)+'</strong></div></div></div><section class="section"><div class="container"><div class="section-head"><div><div class="eyebrow">Pharmacy information</div><h2>What would you like to find?</h2><p>Access the key information about our pharmacy, wherever you are.</p></div></div><div class="card-grid"><article class="card">'+icon('▤')+'<h3>License information</h3><p>Review sample retail pharmacy licenses, dates and issuing authority details.</p><a class="textlink" href="#licenses">Explore license records</a></article><article class="card">'+icon('♙')+'<h3>Meet our pharmacists</h3><p>See registered pharmacist profiles, qualifications and appointment details.</p><a class="textlink" href="#pharmacists">View pharmacist profiles</a></article><article class="card">'+icon('✚')+'<h3>Medicine availability</h3><p>Search our illustrative inventory and check what is in stock before visiting.</p><a class="textlink" href="#medicines">Browse medicines</a></article></div></div></section><section class="section soft"><div class="container license-preview"><div class="preview-panel"><div class="eyebrow" style="color:#b7e5ce">Information at your fingertips</div><h2>Know who is behind your care.</h2><p>View the pharmacy’s sample credentials and records. All information in this demonstration is fictional.</p><a class="btn" href="#licenses">All license records</a></div>'+(l?licenseCard(l):'<div class="record">No license records have been added.</div>')+'</div></section><section class="section"><div class="container section-head"><div><h2>Questions before your visit?</h2><p>Find sample store hours and location information.</p></div><a class="btn outline" href="#contact">Contact information</a></div></section>'}
function licenses(){return head('Pharmacy license details','Explore sample license records and associated pharmacy information.')+'<section class="section"><div class="container">'+demoNote+'<div class="two-col">'+(db.licenses.map(licenseCard).join('')||'<p>No license records available.</p>')+'</div></div></section>'}
function pharmacists(){return head('Registered pharmacists','Meet the illustrative pharmacy team and view their qualifications and registration details.')+'<section class="section"><div class="container">'+demoNote+'<div class="two-col">'+(db.pharmacists.map(p=>'<article class="record"><div class="profile-top">'+(p.photo_key?'<img class="avatar" style="object-fit:cover" src="/api/files/'+esc(p.photo_key)+'" alt="Pharmacist profile photo">':'<div class="avatar">'+esc(p.name.split(' ').map(x=>x[0]).slice(0,2).join(''))+'</div>')+'<div><h3>'+esc(p.name)+'</h3><p>'+esc(p.qualification)+'</p>'+tag(p.status,p.status==='Appointed'?'':'gray')+'</div></div><div class="fields">'+field('Registration number',p.registration)+field('Registration authority',p.authority)+field('Availability',p.hours,true)+'</div></article>').join('')||'<p>No pharmacist profiles available.</p>')+'</div></div></section>'}
function medicineRows(){if(medicineLoading)return '<div class="empty" role="status">Loading medicines…</div>';if(medicineError)return '<div class="notice" role="alert">'+esc(medicineError)+'</div>';const q=filters.q.toLowerCase().trim();const a=publicMedicines.filter(m=>(m.name+' '+m.category+' '+m.form).toLowerCase().includes(q)&&(filters.category==='All categories'||filters.category===m.category)&&(filters.stock==='All availability'||filters.stock===stock(m)));return '<div class="table-wrap"><table><thead><tr><th>Medicine / item</th><th>Category</th><th>Form</th><th>Availability</th><th>Last updated</th></tr></thead><tbody>'+(a.map(m=>'<tr><td><strong>'+esc(m.name)+'</strong></td><td>'+esc(m.category)+'</td><td>'+esc(m.form)+'</td><td>'+tag(stock(m),m.quantity===0?'gray':m.quantity<=5?'warn':'')+'</td><td>'+date(m.updated)+'</td></tr>').join('')||'<tr><td colspan="5" class="empty">No matching items found. Try changing your search or filters.</td></tr>')+'</tbody></table></div><p class="table-summary">Showing '+a.length+' of '+publicMedicines.length+' sample items</p>'}
function medicines(){return head('Medicine availability','Search the database-backed sample inventory to see listed availability. No medicines are sold or reserved online.')+'<section class="section"><div class="container"><div class="notice">Illustrative stock only. Availability is not medical advice; prescription medicines require an appropriate prescription and pharmacist review.</div><div class="controls"><input id="search" type="search" placeholder="Search medicines or healthcare items" aria-label="Search medicine" value="'+esc(filters.q)+'"><select id="category" aria-label="Filter category">'+['All categories',...new Set(publicMedicines.map(m=>m.category))].map(x=>'<option '+(x===filters.category?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select><select id="stock" aria-label="Filter availability">'+['All availability','In stock','Low stock','Out of stock'].map(x=>'<option '+(x===filters.stock?'selected':'')+'>'+x+'</option>').join('')+'</select><button class="btn outline" id="clear">Clear filters</button></div><div id="medicine-results">'+medicineRows()+'</div></div></section>'}
function contact(){let c=db.contact;return head('Contact & store hours','Plan a sample visit or explore how a real pharmacy could present its contact information.')+'<section class="section"><div class="container">'+demoNote+'<div class="contact-grid"><div class="contact-card"><h3>Medora Pharmacy</h3>'+field('Store address',c.address)+field('Business hours',c.hours)+field('Sunday',c.sunday)+field('Telephone',c.phone)+field('Email',c.email)+'</div><div class="location">'+icon('⌖')+'<h3>Greater Noida, Uttar Pradesh</h3><p>Illustrative service area. No physical Medora store location is claimed.</p><a class="btn outline" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=Greater+Noida+Uttar+Pradesh">Explore area on Google Maps</a></div></div></div></section>'}
function showDialog(title,body){mc.innerHTML='<div class="dialog-h"><h3>'+esc(title)+'</h3><button class="close" aria-label="Close dialog" data-close>×</button></div>'+body;modal.showModal()}
function doc(id){const l=db.licenses.find(x=>String(x.id)===String(id));if(!l)return;showDialog('Sample license record','<div class="document"><div class="watermark">DEMO ONLY — NOT A LICENSE</div><h3>'+esc(l.type)+'</h3><div class="fields">'+field('Number',l.number)+field('Holder',l.holder)+field('Issue date',date(l.issue))+field('Expiry date',date(l.expiry))+field('Authority',l.authority,true)+field('Premises',l.address,true)+'</div><p class="doc-note">Fictional illustrative record. Not issued, approved, or verified by any government agency.</p></div><div class="form-actions"><button class="btn outline" data-close>Close</button><button class="btn" id="print">Print sample</button></div>')}
const configs={
 medicines:{title:'Medicine inventory',singular:'medicine',cols:[['name','Name'],['category','Category'],['form','Form'],['quantity','Quantity']],fields:[['name','Item name'],['category','Category'],['form','Form'],['quantity','Stock quantity','number']]},
 licenses:{title:'License records',singular:'license',cols:[['type','License type'],['number','Number'],['expiry','Valid until']],fields:[['type','License type'],['number','License number'],['holder','License holder'],['authority','Issuing authority'],['issue','Issue date','date'],['expiry','Expiry date','date'],['address','Premises address'],['status','Record status']]},
 pharmacists:{title:'Pharmacist profiles',singular:'pharmacist',cols:[['name','Name'],['registration','Registration'],['status','Status']],fields:[['name','Name'],['qualification','Qualification'],['registration','Registration number'],['authority','Registration authority'],['status','Appointment status','select',['Appointed','Not appointed']],['hours','Availability / hours']]},
 pharmacy_info:{title:'Store information',singular:'store',fields:[['address','Store address'],['hours','Business hours'],['sunday','Sunday hours'],['email','Email'],['phone','Phone']]}
};
const adminTabs=[['overview','Overview'],['medicines','Medicines'],['licenses','License records'],['pharmacists','Pharmacists'],['pharmacy_info','Store info'],['audit','Audit history']];
async function api(path,method='GET',data){
 const opts={method,cache:'no-store',credentials:'same-origin'};
 if(data!==undefined){if(data instanceof Blob){opts.body=data;opts.headers={'Content-Type':data.type||'application/octet-stream'}}else{opts.headers={'Content-Type':'application/json'};opts.body=JSON.stringify(data)}}
 const res=await fetch(path,opts);let v;try{v=await res.json()}catch{throw Error('Unexpected server response. Verify Worker deployment.')}
 if(!res.ok||v.success!==true){let e=Error(v.error||'Request failed');e.status=res.status;throw e}return v;
}
function stamp(x){return typeof x==='string'?x.slice(0,10):''}
async function loadSite(){
 const current=await api('/api/site');
 const contactRow=current.contact||{};
 const updated=[...current.licenses,...current.pharmacists,contactRow].map(x=>stamp(x.updated_at)).filter(Boolean).sort().pop()||'';
 db={licenses:current.licenses,pharmacists:current.pharmacists,contact:{address:contactRow.address||'Not supplied',hours:contactRow.hours||'Not supplied',sunday:contactRow.sunday||'Not supplied',email:contactRow.email||'Not supplied',phone:contactRow.phone||'Not supplied'},updated};
}
function admin(){
 if(adminBusy&&!authenticated)return head('Pharmacy admin','Manage pharmacy records.')+'<section class="section"><div class="container"><p role="status">Checking secure session…</p></div></section>';
 if(!authenticated)return head('Pharmacy admin','Sign in to manage the shared database.')+'<section class="section soft"><div class="container"><form class="card login" id="login"><div class="tile-icon">⚿</div><h2>Admin sign in</h2><p>Use the password configured by the pharmacy owner. Your session is stored in a secure browser cookie.</p><label>Username<input autocomplete="username" name="username" required value="admin"></label><label>Password<input autocomplete="current-password" name="password" type="password" required></label><button class="btn">Sign in</button><p id="login-error" role="alert" style="color:#a34242;margin-top:10px">'+esc(adminError)+'</p></form></div></section>';
 return head('Admin dashboard','Manage records shared with all website visitors.')+'<section class="section"><div class="container">'+demoNote+'<div class="admin-grid"><aside class="admin-side">'+adminTabs.map(([t,n])=>'<button data-tab="'+t+'" class="'+(tab===t?'selected':'')+'">'+n+'</button>').join('')+'<button id="logout">Sign out</button></aside><div class="admin-main">'+(adminBusy?'<p role="status">Loading records…</p>':adminError?'<div class="notice" role="alert">'+esc(adminError)+'</div><button class="btn outline" data-tab="'+tab+'">Retry</button>':adminContent())+'</div></div></div></section>';
}
function adminContent(){
 if(tab==='overview'){
  const rows=adminRecords;return '<div class="section-head"><h2>Inventory overview</h2><a class="btn outline small" href="#home">Open public website</a></div><div class="admin-stats">'+[['Medicine items',rows.length],['In stock',rows.filter(m=>m.quantity>0).length],['Out of stock',rows.filter(m=>m.quantity===0).length]].map(([k,v])=>'<div class="card"><small>'+k+'</small><strong>'+v+'</strong></div>').join('')+'</div><div class="card"><h3 style="margin-top:0">Manage pharmacy records</h3><p>Changes are stored in Cloudflare D1 and are visible to visitors on their next page load.</p><button class="btn small" data-tab="medicines">Manage medicines</button></div>';
 }
 if(tab==='audit')return '<h2 style="margin-bottom:18px">Recent updates</h2><div class="table-wrap"><table><thead><tr><th>Action</th><th>Entity</th><th>Record</th><th>Time (UTC)</th></tr></thead><tbody>'+(adminRecords.map(r=>'<tr><td>'+esc(r.action)+'</td><td>'+esc(r.entity)+'</td><td>'+esc(r.record_ref)+'</td><td>'+esc(r.created_at)+'</td></tr>').join('')||'<tr><td colspan="4" class="empty">No updates recorded.</td></tr>')+'</tbody></table></div>';
 if(tab==='pharmacy_info'){const row=adminRecords[0]||{};return '<div class="record"><h2>Store information</h2><form id="store-form" style="margin-top:20px"><div class="form-grid">'+fieldsHTML(configs[tab].fields,row)+'</div><div class="form-actions"><button class="btn">Save store information</button></div></form></div>'}
 const cfg=configs[tab];
 const bulkButton=tab==='medicines'?'<button class="btn outline small" id="import">Import CSV</button><a class="btn outline small" href="medicine-import-template.csv" download>CSV template</a>':'';
 return '<div class="section-head"><h2>'+cfg.title+'</h2><div class="buttons">'+bulkButton+'<button class="btn small" data-edit="new">+ Add '+cfg.singular+'</button></div></div>'+((tab==='licenses'||tab==='pharmacists')&&!filesEnabled?'<div class="notice">Optional file uploads require an R2 FILES binding. You can still edit text records.</div>':'')+'<div class="table-wrap"><table><thead><tr>'+cfg.cols.map(c=>'<th>'+c[1]+'</th>').join('')+'<th>Actions</th></tr></thead><tbody>'+(adminRecords.map(r=>'<tr>'+cfg.cols.map(([k])=>'<td>'+esc(r[k])+'</td>').join('')+'<td><div class="buttons"><button class="btn outline small" data-edit="'+esc(r.id)+'">Edit</button><button class="btn danger small" data-delete="'+esc(r.id)+'">Delete</button></div></td></tr>').join('')||'<tr><td colspan="5" class="empty">No records yet.</td></tr>')+'</tbody></table></div>';
}
function fieldsHTML(fields,row){return fields.map(([k,title,t='text',opts])=>'<label>'+esc(title)+(t==='select'?'<select name="'+k+'">'+opts.map(o=>'<option '+(o===row[k]?'selected':'')+'>'+esc(o)+'</option>').join('')+'</select>':'<input '+(k==='form'?'':'required ')+'name="'+k+'" type="'+t+'" '+(t==='number'?'min="0" max="10000000" step="1"':'')+' value="'+esc(row[k]??(k==='status'?'Sample record':k==='quantity'?0:''))+'">')+'</label>').join('')}
async function loadAdmin(nextTab=tab){
 tab=nextTab;adminBusy=true;adminError='';render(false);
 try{const x=await api('/api/admin/'+(tab==='overview'?'medicines':tab));adminRecords=x.records}
 catch(e){if(e.status===401)authenticated=false;adminError=e.message}
 finally{adminBusy=false;if(location.hash==='#admin')render(false)}
}
function edit(id){
 const type=tab,cfg=configs[type],item=id==='new'?{}:adminRecords.find(x=>String(x.id)===String(id));if(!cfg||!item)return;
 const key=type==='licenses'?'document_key':type==='pharmacists'?'photo_key':null;
 const fileField=key&&filesEnabled?'<label class="wide">'+(type==='licenses'?'License PDF':'Profile image')+' (optional)<input name="attachment" type="file" accept="'+(type==='licenses'?'application/pdf': 'image/jpeg,image/png,image/webp')+'">'+(item[key]?'<span class="footnote" style="color:#50616b">Existing attachment will be retained unless replaced.</span><label><input type="checkbox" name="remove_file" style="width:auto"> Remove existing attachment</label>':'')+'</label>':'';
 showDialog((id==='new'?'Add ':'Edit ')+cfg.singular,'<form id="edit-form"><div class="form-grid">'+fieldsHTML(cfg.fields,item)+fileField+'</div><p id="edit-error" role="alert" style="color:#a34242"></p><div class="form-actions"><button type="button" class="btn outline" data-close>Cancel</button><button class="btn">Save record</button></div></form>');
 const form=document.getElementById('edit-form');form.onsubmit=async e=>{e.preventDefault();const submit=form.querySelector('button[type="submit"],button:not([type])');submit.disabled=true;const error=document.getElementById('edit-error');error.textContent='';try{
  const data=Object.fromEntries(new FormData(form));const file=data.attachment;delete data.attachment;delete data.remove_file;
  if(type==='medicines')data.quantity=Number(data.quantity);
  if(key){data[key]=form.elements.remove_file?.checked?'':(item[key]||'');if(file instanceof File&&file.size){const upload=await api('/api/admin/upload','POST',file);if((type==='licenses'&&!upload.key.startsWith('documents/'))||(type==='pharmacists'&&!upload.key.startsWith('photos/')))throw Error('Incorrect attachment type');data[key]=upload.key}}
  await api('/api/admin/'+type+(id==='new'?'':'/'+id),id==='new'?'POST':'PUT',data);modal.close();await loadAdmin(type);toast('Record saved to database');
 }catch(err){error.textContent=err.message;if(err.status===401){authenticated=false}}finally{submit.disabled=false}};
}
function parseCSV(text){
 const rows=[];let row=[],field='',quoted=false;for(let i=0;i<text.length;i++){
  const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++}else if(c==='"')quoted=false;else field+=c}
  else if(c==='"'&&field==='')quoted=true;else if(c===','){row.push(field);field=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(x=>x.trim()))rows.push(row);row=[];field=''}else field+=c;
 }
 if(quoted)throw Error('Unclosed quote in CSV');row.push(field);if(row.some(x=>x.trim()))rows.push(row);
 const header=(rows.shift()||[]).map(x=>x.replace(/^\uFEFF/,'').trim().toLowerCase());const keys=['name','category','form','quantity'];if(header.length!==4||keys.some(k=>!header.includes(k))||new Set(header).size!==4)throw Error('Required columns: name, category, form, quantity');
 if(!rows.length||rows.length>200)throw Error('CSV must contain 1–200 items. Split larger files.');
 return rows.map((r,i)=>{if(r.length!==4)throw Error('Wrong column count on data row '+(i+1));const o=Object.fromEntries(header.map((k,j)=>[k,r[j].trim()]));if(!o.name||!o.category||!/^\d+$/.test(o.quantity)||Number(o.quantity)>10000000)throw Error('Invalid data row '+(i+1));o.quantity=Number(o.quantity);return o});
}
function importDialog(){
 importRows=[];showDialog('Import medicine CSV','<p>Append medicine rows from Excel saved as CSV. Up to 200 records per import. Existing rows are not overwritten; check for duplicates before importing.</p><label>CSV file<input id="csv-file" type="file" accept=".csv,text/csv"></label><p id="csv-preview" role="status" style="white-space:pre-line;margin-top:12px"></p><div class="form-actions"><button class="btn outline" data-close>Cancel</button><button id="csv-submit" class="btn" disabled>Import records</button></div>');
 const f=document.getElementById('csv-file'),out=document.getElementById('csv-preview'),submit=document.getElementById('csv-submit');
 f.onchange=async()=>{submit.disabled=true;importRows=[];try{if(!f.files[0])return;if(f.files[0].size>500000)throw Error('CSV is too large');importRows=parseCSV(await f.files[0].text());out.textContent=importRows.length+' rows ready. Preview:\n'+importRows.slice(0,8).map(r=>r.name+' · '+r.quantity).join('\n');submit.disabled=false}catch(err){out.textContent=err.message}};
 submit.onclick=async()=>{submit.disabled=true;try{const result=await api('/api/admin/import','POST',{records:importRows});modal.close();await loadAdmin('medicines');toast(result.count+' records imported')}catch(err){out.textContent=err.message;submit.disabled=false}};
}
const pages={home,licenses,pharmacists,medicines,contact,admin};
function render(scroll=true){
 const p=pages[location.hash.slice(1)]?location.hash.slice(1):'home';
 app.innerHTML=(siteLoading&&['home','licenses','pharmacists','contact'].includes(p))?head('Medora Pharmacy','Loading pharmacy records…'):(siteError&&['home','licenses','pharmacists','contact'].includes(p))?head('Medora Pharmacy',siteError)+'<section class="section"><div class="container"><button class="btn" id="retry-site">Retry</button></div></section>':pages[p]();
 document.querySelectorAll('#navlinks a').forEach(a=>{const active=a.hash==='#'+p;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});document.title=(p==='home'?'Medora Pharmacy':({licenses:'License details',pharmacists:'Pharmacists',medicines:'Medicine availability',contact:'Contact',admin:'Admin portal'})[p]+' | Medora Pharmacy');document.getElementById('navlinks').classList.remove('open');document.getElementById('menu').setAttribute('aria-expanded','false');if(scroll)window.scrollTo(0,0);
 if(p==='medicines'){['search','category','stock'].forEach((id,i)=>document.getElementById(id).addEventListener(i===0?'input':'change',e=>{filters[['q','category','stock'][i]]=e.target.value;document.getElementById('medicine-results').innerHTML=medicineRows()}));document.getElementById('clear').onclick=()=>{filters={q:'',category:'All categories',stock:'All availability'};render(false)}}
 const retry=document.getElementById('retry-site');if(retry)retry.onclick=navigate;
 if(p==='admin'){
  const login=document.getElementById('login');if(login)login.onsubmit=async e=>{e.preventDefault();const button=login.querySelector('button');button.disabled=true;const error=document.getElementById('login-error');error.textContent='';try{const data=Object.fromEntries(new FormData(login));await api('/api/admin/login','POST',data);authenticated=true;const info=await api('/api/admin/session');filesEnabled=info.filesEnabled;await loadAdmin('overview');toast('Signed in')}catch(err){authenticated=false;error.textContent=err.message;button.disabled=false}};
  const store=document.getElementById('store-form');if(store)store.onsubmit=async e=>{e.preventDefault();try{await api('/api/admin/pharmacy_info/1','PUT',Object.fromEntries(new FormData(store)));await loadAdmin('pharmacy_info');toast('Store information saved')}catch(err){toast(err.message)}};
 }
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-doc'))doc(b.dataset.doc);
 if(b.hasAttribute('data-close'))modal.close();
 if(b.id==='print')window.print();
 if(b.id==='menu'){const nav=document.getElementById('navlinks'),open=nav.classList.toggle('open');b.setAttribute('aria-expanded',open)}
 if(!authenticated)return;
 if(b.dataset.tab&&!adminBusy)return loadAdmin(b.dataset.tab);
 if(b.dataset.edit)return edit(b.dataset.edit);
 if(b.id==='import')return importDialog();
 if(b.dataset.delete){const type=tab,id=b.dataset.delete;showDialog('Delete record?','<p>This record will be removed from the database and public website.</p><div class="form-actions"><button class="btn outline" data-close>Cancel</button><button class="btn danger" id="confirm-delete">Delete</button></div>');document.getElementById('confirm-delete').onclick=async ev=>{ev.target.disabled=true;try{await api('/api/admin/'+type+'/'+id,'DELETE');modal.close();await loadAdmin(type);toast('Record deleted')}catch(err){toast(err.message);ev.target.disabled=false}}}
 if(b.id==='logout'){try{await api('/api/admin/logout','POST');authenticated=false;adminRecords=[];adminError='';render(false);toast('Signed out')}catch(err){toast(err.message)}}
});
async function navigate(){
 const rid=++routeId,page=location.hash.slice(1)||'home';
 if(page==='medicines'){const loading=loadMedicines();render();await loading;if(rid===routeId)render(false);return}
 if(page==='admin'){adminBusy=true;adminError='';authenticated=false;render();try{const r=await api('/api/admin/session');if(rid!==routeId)return;authenticated=true;filesEnabled=r.filesEnabled;await loadAdmin('overview')}catch(err){if(rid!==routeId)return;authenticated=false;adminBusy=false;adminError=err.status===401?'':err.message;render(false)}return}
 if(!['home','licenses','pharmacists','contact'].includes(page)){location.hash='#home';return}
 siteLoading=true;siteError='';render();
 try{await loadSite()}catch{siteError='Unable to load pharmacy information. Please try again.'}
 finally{siteLoading=false;if(rid===routeId)render(false)}
}
window.addEventListener('hashchange',navigate);navigate();
