import {requireTeacher,unauthorized} from "../_auth.js";
import {grade5Curriculum} from "./_curriculum.js";

const classes=["6ème","5ème","4ème","3ème","2nde","1ère","Terminale"];

function extractQuestions(out) {
  let value=out?.response??out?.result?.response??out?.result?.choices?.[0]?.message?.content??out?.choices?.[0]?.message?.content??out;
  if(Array.isArray(value)) return value;
  if(value&&typeof value==="object") {
    if(Array.isArray(value.questions)) return value.questions;
    if(Array.isArray(value.response)) return value.response;
    value=JSON.stringify(value);
  }
  const raw=String(value??"").replace(/```(?:json)?/gi,"").replace(/```/g,"").trim();
  const start=raw.indexOf("[");
  const end=raw.lastIndexOf("]");
  if(start<0||end<=start) throw new Error("Le modèle n'a pas renvoyé une liste JSON complète.");
  const parsed=JSON.parse(raw.slice(start,end+1));
  return Array.isArray(parsed)?parsed:parsed.questions;
}

export async function onRequestPost({request,env}) {
  if(!await requireTeacher(request,env)) return unauthorized();
  if(!env.AI) return Response.json({error:"La liaison Workers AI nommée AI est absente de l'environnement de production."},{status:503});
  try {
    const d=await request.json();
    const theme=String(d.theme||"").trim().slice(0,180);
    const className=String(d.className||"5ème");
    const count=Math.max(3,Math.min(12,Number(d.count)||10));
    if(!theme||!classes.includes(className)) return Response.json({error:"Indique un thème et une classe valide."},{status:400});
    const programme=className==="5ème"?JSON.stringify(grade5Curriculum):"Aucun référentiel détaillé de cette classe n’est actuellement chargé."; 
    const prompt="Crée exactement "+count+" QCM d’anglais pour la classe "+className+" sur le thème : "+theme+". Pour la 5ème, respecte le programme officiel fourni ci-dessous et considère les notions explicitement listées comme au programme, notamment If clause – Type 1 / Conditional Type 1 dans la leçon At the bank. Ne rejette pas une notion du programme. Si le thème ne correspond pas à une leçon du référentiel 5ème, ne prétends pas qu’il est officiel. Référentiel 5ème : "+programme+". Niveau scolaire adapté. Réponds uniquement par un tableau JSON valide, sans Markdown. Format exact de chaque élément : {\"prompt\":\"question\",\"options\":[\"choix A\",\"choix B\",\"choix C\",\"choix D\"],\"answerIndex\":0,\"explanation\":\"explication pédagogique simple en français de la règle et du choix correct\",\"points\":1}. answerIndex doit être un entier entre 0 et 3."
    let questions, lastError;
    for(let attempt=0;attempt<2;attempt++) {
      try {
        const out=await env.AI.run("@cf/google/gemma-4-26b-a4b-it",{
          messages:[
            {role:"system",content:"Tu es un professeur d'anglais. Tu produis des exercices fiables. Réponds seulement avec le JSON demandé."},
            {role:"user",content:attempt===0?prompt:prompt+" Vérifie le nombre d'éléments et ferme correctement le tableau JSON. Ne coupe pas la réponse."}
          ],
          max_tokens:4096,
          temperature:0,
          chat_template_kwargs:{enable_thinking:false}
        });
        questions=extractQuestions(out);
        if(!Array.isArray(questions)||questions.length!==count) throw new Error("Le modèle a renvoyé "+(questions?.length??0)+" question(s) au lieu de "+count+".");
        for(const q of questions) {
          if(typeof q.prompt!=="string"||!q.prompt.trim()||!Array.isArray(q.options)||q.options.length!==4||q.options.some(x=>typeof x!=="string"||!x.trim())||!Number.isInteger(q.answerIndex)||q.answerIndex<0||q.answerIndex>3) throw new Error("Une question générée ne respecte pas le format attendu.");
          q.explanation=typeof q.explanation==="string"?q.explanation.slice(0,1200):"";\n          q.points=Math.max(1,Number(q.points)||1);
        }
        break;
      } catch(e) { lastError=e; questions=null; }
    }
    if(!questions) throw lastError||new Error("Aucune question produite.");
    return Response.json({ok:true,questions});
  } catch(e) {
    console.error("AI_QUIZ_GENERATION_FAILED",e);
    return Response.json({error:"Échec de génération : "+String(e?.message||"erreur inconnue").slice(0,220)},{status:502,headers:{"cache-control":"no-store"}});
  }
}
