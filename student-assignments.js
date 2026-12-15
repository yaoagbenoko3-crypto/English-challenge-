const api=async(url,options={})=>{const response=await fetch(url,{credentials:"same-origin",headers:{"content-type":"application/json"},...options});let data={};try{data=await response.json()}catch{}if(!response.ok)throw Error(data.error||"Erreur serveur.");return data};
const esc=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
let seenKey="",seenIds=[];
async function load(){
 const root=document.querySelector("#list");
 try{
  const results=await Promise.all([api("/api/assignments"),api("/api/me")]);
  const data=results[0],me=results[1];
  seenKey="english_challenge_seen_assignments_"+me.student.id;
  try{seenIds=JSON.parse(localStorage.getItem(seenKey)||"[]");if(!Array.isArray(seenIds))seenIds=[]}catch{seenIds=[]}
  const assignments=Array.isArray(data.assignments)?data.assignments:[];
  if(!assignments.length){root.innerHTML='<div class="card"><h2>Aucun exercice disponible</h2><p class="muted">Ton professeur n’a pas encore publié d’exercice pour ta classe, ou les délais sont expirés.</p></div>';return}
  root.innerHTML=assignments.map(a=>{
   const fresh=!seenIds.includes(a.id),due=Number(a.dueAt)||0;
   const alert=fresh?'<div class="new-tag" style="background:#fee2e2;color:#991b1b;border-radius:9px;padding:9px;font-weight:800;margin-bottom:10px">🔴 NOUVEL EXERCICE ENVOYÉ PAR LE PROFESSEUR</div>':"";
   const deadline=due?'<p class="muted">Date limite : '+new Date(due).toLocaleString()+'</p>':"";
   return '<article class="card assignment-card" data-card="'+esc(a.id)+'" data-due="'+due+'">'+alert+'<h2>'+esc(a.title)+'</h2><p>'+esc(a.description)+'</p>'+deadline+'<button class="primary" data-open="'+esc(a.id)+'">'+(a.submitted?"Voir ma correction":"Commencer")+'</button><div id="work-'+esc(a.id)+'"></div></article>';
  }).join("");
  document.querySelectorAll("[data-open]").forEach(button=>button.addEventListener("click",()=>openAssignment(button.dataset.open)));
  startDeadlineChecks();
 }catch(error){
  root.innerHTML='<div class="card"><h2>Impossible de charger les exercices</h2><p>'+esc(error.message)+'</p><button class="primary" id="retry">Réessayer</button></div>';
  document.querySelector("#retry")?.addEventListener("click",load);
 }
}
function startDeadlineChecks(){
 document.querySelectorAll(".assignment-card[data-due]").forEach(card=>{
  const due=Number(card.dataset.due);
  if(!due)return;
  const remaining=due-Date.now();
  if(remaining<=0){card.remove();return}
  card._deadlineTimer=setTimeout(()=>{
   card.remove();
   if(!document.querySelector(".assignment-card"))document.querySelector("#list").innerHTML='<div class="card"><h2>Exercices terminés</h2><p class="muted">Tous les délais sont expirés. Les nouveaux exercices apparaîtront ici dès leur publication.</p></div>';
  },remaining+1000);
 });
}
function showCorrection(holder,correction){
 const questions=Array.isArray(correction.questions)?correction.questions:[];
 let html='<section class="card"><h3>Correction de ton travail</h3><p><strong>Ta note : '+esc(correction.score)+' / '+esc(correction.total)+' ('+esc(correction.percentage)+' %)</strong></p>';
 questions.forEach((question,index)=>{
  const correct=question.chosenIndex===question.answerIndex;
  const explanation=question.explanation||{};
  const french=typeof explanation==="string"?explanation:(explanation.fr||"");
  const english=typeof explanation==="string"?"":(explanation.en||"");
  html+='<div class="q"><strong>'+(index+1)+'. '+esc(question.prompt)+'</strong>';
  html+='<p><strong style="color:'+(correct?"#15803d":"#b91c1c")+'">'+(correct?"Bonne réponse !":"Réponse incorrecte")+'</strong></p>';
  html+='<p>Ta réponse : '+esc(question.options?.[question.chosenIndex]??"Non renseignée")+'</p>';
  html+='<p>Bonne réponse : <strong>'+esc(question.options?.[question.answerIndex]??"")+'</strong></p>';
  html+='<h4>Explication en français</h4><p style="white-space:pre-wrap">'+esc(french||"La correction détaillée n'est pas disponible pour cette question.")+'</p>';
  if(english)html+='<h4>Explanation in English</h4><p style="white-space:pre-wrap">'+esc(english)+'</p>';
  html+='</div>';
 });
 holder.innerHTML=html+'</section>';
}
async function openAssignment(id){
 try{
  if(seenKey&&!seenIds.includes(id)){
   seenIds.push(id);localStorage.setItem(seenKey,JSON.stringify(seenIds));
   const card=document.querySelector('[data-open="'+CSS.escape(id)+'"]')?.closest(".card");
   if(card){card.style.border="1px solid #dce5f1";card.querySelector(".new-tag")?.remove()}
  }
  const data=await api("/api/assignments?id="+encodeURIComponent(id));
  const holder=document.querySelector("#work-"+CSS.escape(id));
  if(!holder)return;
  if(data.correction){showCorrection(holder,data.correction);return}
  const questions=Array.isArray(data.questions)?data.questions:[];
  if(!questions.length){holder.innerHTML='<p class="muted">Cet exercice ne contient pas de questions disponibles.</p>';return}
  const due=Number(data.assignment?.dueAt)||0;
  let formHtml='<form data-submit="'+esc(id)+'">';
  questions.forEach((question,index)=>{
   formHtml+='<div class="q"><strong>'+(index+1)+'. '+esc(question.prompt)+'</strong>';
   const options=Array.isArray(question.options)?question.options:[];
   options.forEach((option,choice)=>{formHtml+='<label class="opt"><input type="radio" name="'+esc(question.id)+'" value="'+choice+'" required> '+esc(option)+'</label>'});
   formHtml+='</div>';
  });
  formHtml+='<button class="primary">Envoyer mes réponses</button><p class="muted" data-submit-note></p></form>';
  holder.innerHTML=formHtml;
  const form=holder.querySelector("form");
  form.addEventListener("submit",async event=>{
   event.preventDefault();
   if(due&&Date.now()>=due){alert("Le délai de cet exercice est expiré.");document.querySelector('[data-card="'+CSS.escape(id)+'"]')?.remove();return}
   const answers={};
   for(const question of questions){
    const input=form.querySelector('input[name="'+CSS.escape(question.id)+'"]:checked');
    if(!input){alert("Réponds à toutes les questions.");return}
    answers[question.id]=Number(input.value);
   }
   const button=form.querySelector("button");
   button.disabled=true;button.textContent="Correction en cours…";
   form.querySelector("[data-submit-note]").textContent="L’IA prépare les explications en français et en anglais. Cela peut prendre quelques secondes.";
   try{
    const result=await api("/api/assignments",{method:"POST",body:JSON.stringify({action:"submit",assignmentId:id,answers})});
    showCorrection(holder,{...result,questions:Array.isArray(result.correction)?result.correction:[]});
    document.querySelector('[data-card="'+CSS.escape(id)+'"] [data-open]')?.remove();
   }catch(error){
    alert(error.message);button.disabled=false;button.textContent="Envoyer mes réponses";
    form.querySelector("[data-submit-note]").textContent="";
   }
  });
 }catch(error){alert(error.message)}
}
load();