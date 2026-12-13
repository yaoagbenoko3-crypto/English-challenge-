const logout=document.querySelector("#teacher-logout");
logout.onclick=async()=>{await fetch("/api/admin/login",{method:"DELETE",credentials:"same-origin"});location.href="/"};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function refreshOnline(){
 try{
  const r=await fetch("/api/online",{credentials:"same-origin"});
  if(!r.ok)throw Error("Impossible de charger la présence.");
  const d=await r.json(),students=d.students||[],online=students.filter(s=>s.online);
  const count=document.querySelector("#online-count"),list=document.querySelector("#teacher-online-list");
  if(count)count.textContent=online.length+" / "+students.length+" en ligne";
  if(list)list.innerHTML=students.length?students.map(s=>'<div class="group-member" style="display:flex;align-items:center;gap:10px"><span class="'+(s.online?"online-dot":"offline-dot")+'"></span><strong>'+esc(s.firstName+" "+s.lastName)+'</strong><span class="meta">'+esc(s.className)+'</span><span style="margin-left:auto;color:'+(s.online?"#15803d":"#64748b")+'">'+(s.online?"En ligne":"Hors ligne")+'</span></div>').join(""):"Aucun élève inscrit.";
 }catch(e){const list=document.querySelector("#teacher-online-list");if(list)list.textContent=e.message}
}
fetch("/api/admin/session",{credentials:"same-origin"}).then(r=>{if(!r.ok)location.href="/"}).catch(()=>location.href="/");
refreshOnline();setInterval(refreshOnline,15000);
