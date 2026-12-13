import {currentStudent,noStudent} from "../_student-auth.js";
import {grade5Curriculum} from "./_curriculum.js";

function clean(value,max=700){return String(value??"").trim().slice(0,max)}
function findLesson(text){
 const q=text.toLowerCase();
 for(const theme of grade5Curriculum.themes){
  for(const lesson of theme.lessons){
   if(q.includes(lesson.title.toLowerCase())||q.includes("leçon "+lesson.number)||q.includes("lesson "+lesson.number)) return {theme,lesson};
  }
 }
 return null;
}
export async function onRequestPost({request,env}){
 const student=await currentStudent(request,env);
 if(!student)return noStudent();
 if(!env.AI)return Response.json({error:"Le service d'intelligence artificielle n'est pas disponible actuellement."},{status:503});
 try{
  const body=await request.json();
  const question=clean(body.question,900);
  if(question.length<3)return Response.json({error:"Écris une question un peu plus précise."},{status:400});
  if(student.className!=="5ème")return Response.json({error:"Le programme officiel actuellement chargé concerne la classe de 5ème. Le programme de ta classe n'est pas encore intégré."},{status:409});
  const match=findLesson(question);
  const scope=match?JSON.stringify({theme:match.theme.title,lesson:match.lesson}):"Aucune leçon précise n'a été identifiée. Repère la question dans le référentiel complet ci-dessous sans inventer de leçon.";
  const messages=[
   {role:"system",content:"Tu es l'assistant pédagogique d'English Challenge, professeur d'anglais pour les élèves de 5e au Togo. Réponds en français simple, avec exemples en anglais et traduction française. Référence pédagogique prioritaire (programme officiel d'anglais de 5e fourni par l'enseignant, août 2024) : "+JSON.stringify(grade5Curriculum)+". Respecte exactement les thèmes, leçons, capacités, vocabulaire et structures présents. Ne prétends pas qu'un élément est dans le programme si le référentiel ne le mentionne pas. Si une question dépasse le programme, dis-le clairement puis propose une explication complémentaire courte, étiquetée « Pour aller plus loin ». Ne donne pas simplement la réponse : explique progressivement, donne 1 à 3 exemples adaptés, puis une mini-question pour vérifier la compréhension. N'encourage jamais le partage d'informations personnelles. Sois bienveillant et adapté à un collégien."},
   {role:"user",content:"Classe : 5ème. Question de l'élève : "+question+". Leçon éventuellement repérée : "+scope+". Réponds de façon structurée et concise."}
  ];
  const out=await env.AI.run("@cf/google/gemma-4-26b-a4b-it",{messages,max_tokens:1100,temperature:0.2,chat_template_kwargs:{enable_thinking:false}});
  const answer=String(out?.response??out?.result?.response??out?.result?.choices?.[0]?.message?.content??out?.choices?.[0]?.message?.content??"").trim();
  if(!answer)return Response.json({error:"L'assistant n'a pas produit de réponse. Réessaie avec une question plus précise."},{status:502});
  return Response.json({ok:true,answer,source:grade5Curriculum.source,lesson:match?.lesson.title||null},{headers:{"cache-control":"no-store"}});
 }catch(e){console.error("AI_TUTOR_ERROR",e);return Response.json({error:"L'assistant n'a pas pu répondre pour le moment. Réessaie dans quelques instants."},{status:502})}
}
