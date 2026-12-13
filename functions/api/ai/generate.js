import {requireTeacher,unauthorized} from "../_auth.js";

const classes=["6ème","5ème","4ème","3ème","2nde","1ère","Terminale"];

export async function onRequestPost({request,env}) {
  if(!await requireTeacher(request,env)) return unauthorized();
  if(!env.AI) return Response.json({error:"L'IA n'est pas encore reliée. Configure la liaison Workers AI nommée AI dans Cloudflare."},{status:503});
  try {
    const d=await request.json();
    const theme=String(d.theme||"").slice(0,180);
    const className=String(d.className||"5ème");
    const count=Math.max(3,Math.min(20,Number(d.count)||10));
    if(!theme||!classes.includes(className)) return Response.json({error:"Indique un thème et une classe valide."},{status:400});
    const prompt="Génère exactement "+count+" QCM d'anglais pour la classe "+className+" sur le thème "+theme+". Utilise un anglais adapté au niveau. Réponds uniquement par un tableau JSON valide. Chaque objet doit avoir prompt (texte), options (exactement quatre réponses), answerIndex (entier de 0 à 3) et points (nombre). N'ajoute aucun commentaire ni balisage Markdown.";
    const out=await env.AI.run("@cf/meta/llama-3.1-8b-instruct",{
      messages:[
        {role:"system",content:"Tu es un professeur d'anglais. Retourne exclusivement un tableau JSON valide."},
        {role:"user",content:prompt}
      ],
      max_tokens:4096,
      temperature:0.1
    });
    let raw=out.response??out.result??out;
    if(Array.isArray(raw)) raw=JSON.stringify(raw);
    else if(typeof raw!=="string") raw=out.choices?.[0]?.message?.content??JSON.stringify(raw);
    raw=String(raw).replace(/```(?:json)?/gi,"").replace(/```/g,"").trim();
    const start=raw.indexOf("[");
    const end=raw.lastIndexOf("]");
    if(start<0||end<=start) throw new Error("Réponse IA sans tableau JSON");
    const questions=JSON.parse(raw.slice(start,end+1));
    if(!Array.isArray(questions)||questions.length!==count) throw new Error("Format IA invalide");
    for(const q of questions) {
      if(typeof q.prompt!=="string"||!Array.isArray(q.options)||q.options.length!==4||!Number.isInteger(q.answerIndex)||q.answerIndex<0||q.answerIndex>3) throw new Error("Question IA invalide");
      q.points=Math.max(1,Number(q.points)||1);
    }
    return Response.json({ok:true,questions});
  } catch(e) {
    console.error("AI_QUIZ",e);
    return Response.json({error:"La génération IA a échoué. Réessaie avec un thème plus précis."},{status:502});
  }
}
