import {requireTeacher,unauthorized} from "../_auth.js";
import {grade5Curriculum} from "./_curriculum.js";

function clean(value,max=700){return String(value??"").trim().slice(0,max)}
function findLesson(text){
 const q=text.toLowerCase();
 for(const theme of grade5Curriculum.themes){
  for(const lesson of theme.lessons){
   if(q.includes(lesson.title.toLowerCase())||q.includes("leçon "+lesson.number)||q.includes("lesson "+lesson.number)||(lesson.title.toLowerCase().includes("banque")&&/(if clause|conditional|conditionnel|condition type 1|type 1)/i.test(text))) return {theme,lesson};
  }
 }
 return null;
}
export async function onRequestPost({request,env}){
 if(!await requireTeacher(request,env))return unauthorized();
 if(!env.AI)return Response.json({error:"Le service d'intelligence artificielle n'est pas disponible actuellement."},{status:503});
 try{
  const body=await request.json();
  const question=clean(body.question,900);
  if(question.length<3)return Response.json({error:"Écris une question un peu plus précise."},{status:400});

  const match=findLesson(question);
  const scope=match?JSON.stringify({theme:match.theme.title,lesson:match.lesson}):"Aucune leçon précise n'a été identifiée. Repère la question dans le référentiel complet ci-dessous sans inventer de leçon.";
  const messages=[
   {role:"system",content:"Tu es l'assistant pédagogique d'English Challenge, assistant du professeur d'anglais au Togo. Réponds en français simple, avec exemples en anglais et traduction française. Référence pédagogique prioritaire (programme officiel d'anglais de 5e fourni par l'enseignant, août 2024) : "+JSON.stringify(grade5Curriculum)+". Respecte exactement les thèmes, leçons, capacités, vocabulaire et structures présents. Ne déclare jamais qu’une notion est hors programme simplement parce qu’elle n’apparaît pas dans un résumé abrégé. Vérifie les formulations grammaticales anglaises équivalentes, notamment If clause – Type 1 et Conditional Type 1. Pour la leçon At the bank en 5e, If clause – Type 1 est explicitement au programme. Si une notion n’est pas clairement repérée dans le référentiel disponible, indique « à vérifier dans le document complet » plutôt que d’affirmer qu’elle est absente. Ne donne pas simplement la réponse : explique progressivement, donne 1 à 3 exemples adaptés, puis une mini-question pour vérifier la compréhension. N'encourage jamais le partage d'informations personnelles. Sois bienveillant et adapté à un collégien."},
   {role:"user",content:"Question du professeur : "+question+". Leçon éventuellement repérée : "+scope+". Réponds de façon structurée et concise."}
  ];
  const out=await env.AI.run("@cf/google/gemma-4-26b-a4b-it",{messages,max_tokens:1100,temperature:0.2,chat_template_kwargs:{enable_thinking:false}});
  const answer=String(out?.response??out?.result?.response??out?.result?.choices?.[0]?.message?.content??out?.choices?.[0]?.message?.content??"").trim();
  if(!answer)return Response.json({error:"L'assistant n'a pas produit de réponse. Réessaie avec une question plus précise."},{status:502});
  return Response.json({ok:true,answer,source:grade5Curriculum.source,lesson:match?.lesson.title||null},{headers:{"cache-control":"no-store"}});
 }catch(e){console.error("AI_TUTOR_ERROR",e);return Response.json({error:"L'assistant n'a pas pu répondre pour le moment. Réessaie dans quelques instants."},{status:502})}
}
