const api=async(u,o={})=>{const r=await fetch(u,{credentials:"same-origin",headers:{"content-type":"application/json"},...o});let d={};try{d=await r.json()}catch{}if(!r.ok)throw Error(d.error||"Erreur serveur.");return d};
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
let seenKey="",seenIds=[];
async function load(){
 const root=document.querySelector("#list");
 try{
  const [d,me]=await Promise.all([api("/api/assignments"),api("/api/me")]);
  seenKey="english_challenge_seen_assignments_"+me.student.id;
  try{seenIds=JSON.parse(localStorage.getItem(seenKey)||"[]");if(!Array.isArray(seenIds))seenIds=[]}catch{seenIds=[]}
  const assignments=Array.isArray(d.assignments)?d.assignments:[];
  root.innerHTML=assignments.map(a=>{
   const isNew=!seenIds.includes(a.id),due=Number(a.dueAt)||0;
   return '<article class="card assignment-card" data-card="'+esc(a.id)+'" data-due="'+due+'" style="'+(isNew?'border:2px solid #dc2626':'')+'">'+(isNew?'<div class="new-tag" style="background:#fee2e2;color:#991b1b;border-radius:9px;padding:9px;font-weight:800;margin-bottom:10px">🔴 NOUVEL EXERCICE ENVOYÉ PAR LE PROFESSEUR</div>':'')+'<h2>'+esc(a.title)+'</h2><p>'+esc(a.description)+'</p>'+(due?'<p class="muted deadline" data-deadline="'+due+'">Date limite : '+new Date(due).toLocaleString()+'</p>':'')+'<button class="primary" data-open="'+esc(a.id)+'">'+(a.submitted?"Voir ma correction":"Commencer")+'</button><div id="work-'+esc(a.id)+'"></div></article>'
  }).join("")||'<div class="card"><h2>Aucun exercice disponible</h2><p class="muted">Ton professeur n’a pas encore publié d’exercice pour ta classe, ou les délais sont expirés.</p></div>';
  document.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>openAssignment(b.dataset.open));
  startDeadlineChecks();
 }catch(e){root.innerHTML='<div class="card"><h2>Impossible de charger les exercices</h2><p>'+esc(e.message)+'</p><button class="primary" id="retry">Réessayer</button></div>';document.querySelector("#retry")?.addEventListener("click",load)}
}
function startDeadlineChecks(){
 document.querySelectorAll(".assignment-card[data-due]").forEach(card=>{
  const due=Number(card.dataset.due);if(!due)return;
  const remaining=due-Date.now();
  if(remaining<=0){card.remove();return}
  if(card._deadlineTimer)clearTimeout(card._deadlineTimer);
  card._deadlineTimer=setTimeout(()=>{card.remove();if(!document.querySelector(".assignment-card"))document.querySelector("#list").innerHTML='<div class="card"><h2>Exercices terminés</h2><p class="muted">Tous les délais sont expirés. Les nouveaux exercices apparaîtront ici dès leur publication.</p></div>'},remaining+1000);
 }
}
function showCorrection(holder,c){
 const questions=Array.isArray(c.questions)?c.questions:[];
 holder.innerHTML='<section class="card"><h3>Correction de ton travail</h3><p><strong>Ta note : '+esc(c.score)+' / '+esc(c.total)+' ('+esc(c.percentage)+' %)</strong></p>'+questions.map((q,i)=>{
  const correct=q.chosenIndex===q.answerIndex,e=q.explanation||{},fr=typeof e==="string"?e:(e.fr||""),en=typeof e==="string"?"":(e.en||"");
  return '<div class="q"><strong>'+(i+1)+'. '+esc(q.prompt)+'</strong><p><strong style="color:'+(correct?'#15803d':'#b91c1c')+'">'+(correct?'Bonne réponse !':'Réponse incorrecte')+'</strong></p><p>Ta réponse : '+esc(q.options?.[q.chosenIndex]??"Non renseignée")+'</p><p>Bonne réponse : <strong>'+esc(q.options?.[q.answerIndex]??"")+'</strong></p><h4>Explication en français</h4><p style="white-space:pre-wrap">'+esc(fr||"La correction détaillée n'est pas disponible pour cette question.")+'</p>'+(en?'<h4>Explanation in English</h4><p style="white-space:pre-wrap">'+esc(en)+'</p>':'')+'</div>'
 }).join("")+'</section>'
}
async function openAssignment(id){
 try{
  if(seenKey&&!seenIds.includes(id)){seenIds.push(id);localStorage.setItem(seenKey,JSON.stringify(seenIds));const card=document.querySelector('[data-open="'+CSS.escape(id)+'"]')?.closest(".card");if(card){card.style.border="1px solid #dce5f1";card.querySelector(".new-tag")?.remove()}}
  const d=await api("/api/assignments?id="+encodeURIComponent(id));
  const holder=document.querySelector("#work-"+CSS.escape(id));
  if(!holder)return;
  if(d.correction){showCorrection(holder,d.correction);return}
  const questions=Array.isArray(d.questions)?d.questions:[];
  if(!questions.length){holder.innerHTML='<p class="muted">Cet exercice ne contient pas de questions disponibles.</p>';return}
  const due=Number(d.assignment?.dueAt)||0;
  holder.innerHTML='<form data-submit="'+esc(id)+'">'+questions.map((q,i)=>'<div class="q"><strong>'+(i+1)+'. '+esc(q.prompt)+'</strong>'+(Array.isArray(q.options)?q.options:[]).map((o,j)=>'<label class="opt"><input type="radio" name="'+esc(q.id)+'" value="'+j+'" required> '+esc(o)+'</label>').join("")+'</div>').join("")+'<button class="primary">Envoyer mes réponses</button><p class="muted" data-submit-note></p></form>';
  const form=holder.querySelector("form");
  form.onsubmit=async e=>{
   e.preventDefault();
   if(due&&Date.now()>=due){alert("Le délai de cet exercice est expiré.");document.querySelector('[data-card="'+CSS.escape(id)+'"]')?.remove();return}
   const answers={};
   for(const q of questions){const v=form.querySelector('input[name="'+CSS.escape(q.id)+'"]:checked');if(!v)return alert("Réponds à toutes les questions.");answers[q.id]=Number(v.value)}
   const btn=form.querySelector("button");btn.disabled=true;btn.textContent="Correction en cours…";form.querySelector("[data-submit-note]").textContent="L'IA prépare les explications en français et en anglais. Cela peut prendre quelques secondes.";
   try{
    const result=await api("/api/assignments",{method:"POST",body:JSON.stringify({action:"submit",assignmentId:id,answers})});
    showCorrection(holder,{...result,questions:Array.isArray(result.correction)?result.correction:[]});
    const card=document.querySelector('[data-card="'+CSS.escape(id)+'"]');card?.querySelector("[data-open]")?.remove();
   }catch(x){alert(x.message);btn.disabled=false;btn.textContent="Envoyer mes réponses";form.querySelector("[data-submit-note]").textContent=""}
  };
 }catch(e){alert(e.message)}
}
load();