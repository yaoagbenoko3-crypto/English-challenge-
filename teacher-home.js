const logout=document.querySelector("#teacher-logout");
logout.onclick=async()=>{await fetch("/api/admin/login",{method:"DELETE",credentials:"same-origin"});location.href="/"};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtDate=v=>v?new Date(Number(v)).toLocaleString("fr-FR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}):"—";
async function refreshOnline(){
 try{
  const r=await fetch("/api/online",{credentials:"same-origin"});if(!r.ok)throw Error("Impossible de charger la présence.");
  const d=await r.json(),students=Array.isArray(d.students)?d.students:[],online=students.filter(s=>s.online);
  const count=document.querySelector("#online-count"),list=document.querySelector("#teacher-online-list");
  if(count)count.textContent=online.length+" / "+students.length+" en ligne";
  if(list)list.innerHTML=students.length?students.map(s=>'<div class="group-member" style="display:flex;align-items:center;gap:10px"><span class="'+(s.online?"online-dot":"offline-dot")+'"></span><strong>'+esc(s.firstName+" "+s.lastName)+'</strong><span class="muted">'+esc(s.className)+'</span><span style="margin-left:auto;color:'+(s.online?"#15803d":"#64748b")+'">'+(s.online?"En ligne":"Hors ligne")+'</span></div>').join(""):"Aucun élève inscrit.";
 }catch(e){const list=document.querySelector("#teacher-online-list");if(list)list.textContent=e.message}
}
function renderMetrics(s){
 const items=[["👩‍🎓","Élèves inscrits",s.students],["🟢","En ligne",s.online],["📝","Exercices publiés",s.assignments],["📨","Travaux remis",s.submissions],["🎯","Moyenne générale",s.average+" %"]];
 document.querySelector("#metric-grid").innerHTML=items.map(x=>'<article class="metric"><div class="metric-icon">'+x[0]+'</div><div class="metric-label">'+x[1]+'</div><div class="metric-value">'+esc(x[2])+'</div></article>').join("");
}
function renderRanking(rows){
 const box=document.querySelector("#teacher-ranking"),leaders=Array.isArray(rows)?rows:[];
 box.innerHTML=leaders.length?leaders.map((s,i)=>'<div class="rank-row"><div class="rank-num">#'+(i+1)+'</div><div><strong>'+esc(s.firstName+" "+s.lastName)+'</strong><div class="muted">'+esc(s.className)+' · '+esc(s.submitted)+' travail(s)</div><div class="bar-track"><div class="bar-fill" style="width:'+Math.max(0,Math.min(100,Number(s.percentage)||0))+'%"></div></div></div><strong>'+esc(s.percentage)+'%</strong></div>').join(""):"Aucun résultat enregistré pour le moment.";
}
function renderEvolution(rows){
 const box=document.querySelector("#teacher-evolution"),days=Array.isArray(rows)?rows:[];
 if(!days.length){box.innerHTML='<p class="muted">Les statistiques apparaîtront après les premières remises d’exercices.</p>';return}
 const max=Math.max(100,...days.map(d=>Number(d.average)||0));
 box.innerHTML='<div class="chart-bars">'+days.map(d=>{const v=Number(d.average)||0,h=Math.max(3,v/max*100);return '<div class="chart-day"><div class="chart-col"><div class="chart-bar" title="'+v+'%" style="height:'+h+'%"></div></div>'+esc(String(d.day||"").slice(5))+'<br><strong>'+v+'%</strong></div>'}).join("")+'</div>';
}
async function refreshDashboard(){
 try{
  const r=await fetch("/api/teacher-dashboard",{credentials:"same-origin"}),d=await r.json();if(!r.ok)throw Error(d.error||"Erreur de chargement.");
  renderMetrics(d.stats||{});renderRanking(d.leaders);renderEvolution(d.daily);
  const classes=Array.isArray(d.classes)?d.classes:[];
  document.querySelector("#class-stats").innerHTML=classes.length?classes.map(c=>'<span class="class-pill">'+esc(c.className)+' · '+esc(c.students)+' élève(s)</span>').join(""):"Aucune classe inscrite.";
  const recent=Array.isArray(d.recent)?d.recent:[];
  document.querySelector("#recent-activity").innerHTML=recent.length?recent.map(x=>'<div class="activity-row"><div><strong>'+esc(x.firstName+" "+x.lastName)+'</strong><div class="muted">'+esc(x.title)+' · '+esc(x.className)+'</div><small class="muted">'+fmtDate(x.submittedAt)+'</small></div><strong>'+esc(x.score)+'/'+esc(x.total)+'</strong></div>').join(""):"Aucun devoir remis.";
  document.querySelector("#last-refresh").textContent="Dernière actualisation : "+new Date().toLocaleTimeString("fr-FR");
 }catch(e){document.querySelector("#last-refresh").textContent=e.message}
}
fetch("/api/admin/session",{credentials:"same-origin"}).then(r=>{if(!r.ok)location.href="/"}).catch(()=>location.href="/");
refreshOnline();refreshDashboard();setInterval(()=>{refreshOnline();refreshDashboard()},30000);