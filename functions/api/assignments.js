import {requireTeacher,unauthorized} from "./_auth.js";
import {currentStudent,noStudent} from "./_student-auth.js";
const validClasses=["6ème","5ème","4ème","3ème","2nde","1ère","Terminale"];
const safeJSON=(value,fallback)=>{try{return JSON.parse(value)}catch{return fallback}};
function assignmentMeta(value){const p=safeJSON(value,null);return p&&p.__englishChallengeAssignment===1?p:null}
function assignmentDescription(value){const m=assignmentMeta(value);return m?String(m.instructions||""):String(value||"")}
function storedOptions(value){const parsed=safeJSON(value,{});return Array.isArray(parsed)?parsed:(Array.isArray(parsed?.options)?parsed.options:[])}
function storedExplanation(value){const parsed=safeJSON(value,{});return Array.isArray(parsed)?"":String(parsed?.explanation||"")}
function readSavedAnswers(value){const parsed=safeJSON(value,{});return parsed&&typeof parsed==="object"&&parsed._answers&&typeof parsed._answers==="object"?parsed._answers:parsed}
function readSavedExplanations(value){const parsed=safeJSON(value,{});return parsed&&typeof parsed==="object"&&parsed._explanations&&typeof parsed._explanations==="object"?parsed._explanations:{}}
async function makeAIExplanations(env,className,assignment,questions,answers){
  const fallback=questions.map(q=>({fr:"La bonne réponse est « "+q.options[q.answerIndex]+" ». Compare la phrase avec la règle travaillée en classe. Observe le sujet, le temps du verbe et la structure grammaticale avant de choisir. Exemple : relis la phrase, repère le mot qui indique le temps ou la condition, puis vérifie que le verbe respecte cette structure.",en:"The correct answer is “"+q.options[q.answerIndex]+"”. Compare the sentence with the grammar rule studied in class. Check the subject, the verb tense and the sentence structure. Example: identify the time or condition word, then make sure the verb follows the correct pattern."}));
  if(!env.AI)return fallback;
  try{
    const context=className==="5ème"?"Référentiel anglais 5ème Togo : pollution (Pollution): vocabulary includes pollution of the atmosphere, greenhouse effect, vehicular pollution, plastic products, rubbish, industrial wastes, noise, water pollution and sanitation. Grammar: advice expressions “I would advise you to…” and “It is advisable to…”, and negative future simple. Environment: must/should for obligation and advice; preserving forest: “It is no good + verb-ing”. If clause Type 1 is used for a real possible future condition.": "Utilise d'abord les consignes et le contenu de cours fournis par l'enseignant. Si une règle précise manque, explique seulement ce qui peut être déduit de la question sans inventer le programme officiel.";
    const payload=questions.map((q,i)=>({id:q.id,prompt:q.prompt,options:q.options,correct:q.answerIndex,student:answers[q.id]}));
    const prompt="Tu es un professeur d'anglais expérimenté. Après la remise d'un exercice, rédige une correction pédagogique approfondie pour chaque question, en FRANÇAIS puis en ANGLAIS. Classe : "+className+". Exercice : "+assignment.title+". Consignes et notes de cours fournies par le professeur : "+(assignment.description||"Aucune note supplémentaire fournie.")+". Référentiel utile : "+context+". Questions et réponses : "+JSON.stringify(payload)+". Pour chaque question, explique la règle grammaticale ou le vocabulaire, pourquoi la réponse correcte est juste, pourquoi la réponse de l'élève est correcte ou incorrecte, puis donne au moins deux exemples concrets en anglais avec leur traduction française. Ne dis jamais à l'élève de se référer au cours, de relire le cours ou de demander au professeur. Enseigne directement la règle de manière autonome, simple mais complète. N'invente pas de règle si la question ne permet pas de la déterminer. Réponds uniquement par un JSON valide de la forme {\\"ID_QUESTION\\":{\\"fr\\":\\"explication détaillée en français\\",\\"en\\":\\"detailed explanation in English\\"}}. Utilise les identifiants exacts.";
    const out=await env.AI.run("@cf/google/gemma-4-26b-a4b-it",{messages:[{role:"system",content:"Tu es un enseignant bilingue français-anglais. Tes explications sont autonomes, précises, progressives et illustrées par des exemples traduits."},{role:"user",content:prompt}],max_tokens:4096,temperature:0,chat_template_kwargs:{enable_thinking:false}});
    let raw=String(out?.response??out?.result?.response??out?.result?.choices?.[0]?.message?.content??out?.choices?.[0]?.message?.content??"").replace(/```(?:json)?/gi,"").replace(/```/g,"").trim();
    const start=raw.indexOf("{"),end=raw.lastIndexOf("}");
    if(start<0||end<=start)throw Error("Réponse IA incomplète");
    const parsed=JSON.parse(raw.slice(start,end+1));
    return questions.map((q,i)=>{const e=parsed[q.id]||parsed[String(i)]||{};return{fr:String(e.fr||fallback[i].fr).slice(0,5000),en:String(e.en||fallback[i].en).slice(0,5000)}})
  }catch(e){console.error("ASSIGNMENT_EXPLANATION_AI",e);return fallback}
}
export async function onRequestGet({request,env}){
  const u=new URL(request.url),assignmentId=u.searchParams.get("id"),teacherView=u.searchParams.get("teacher")==="1",now=Date.now();
  if(teacherView){
    if(!await requireTeacher(request,env))return unauthorized();
    const a=await env.DB.prepare("SELECT a.id,a.title,a.description,a.class_name AS className,a.created_at AS createdAt,a.due_at AS dueAt,a.status,(SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id=a.id) AS submissions FROM assignments a ORDER BY a.created_at DESC LIMIT 100").all();
    const submissions=await env.DB.prepare("SELECT s.assignment_id AS assignmentId,st.first_name AS firstName,st.last_name AS lastName,st.class_name AS className,s.score,s.total,s.answers_json AS answersJson,s.submitted_at AS submittedAt FROM assignment_submissions s JOIN students st ON st.id=s.student_id ORDER BY s.submitted_at DESC LIMIT 300").all();
    return Response.json({assignments:a.results||[],submissions:submissions.results||[]});
  }
  const st=await currentStudent(request,env);if(!st)return noStudent();
  if(assignmentId){
    const a=await env.DB.prepare("SELECT id,title,description,due_at AS dueAt FROM assignments WHERE id=? AND class_name=? AND status='published' AND (due_at IS NULL OR due_at>?)").bind(assignmentId,st.className,now).first();
    if(!a)return Response.json({error:"Cet exercice n'est plus disponible : sa date limite est dépassée ou il a été retiré."},{status:404});
    const qs=await env.DB.prepare("SELECT id,prompt,options_json,answer_index,points,position FROM assignment_questions WHERE assignment_id=? ORDER BY position").bind(assignmentId).all();
    const questionRows=qs.results||[];
    const meta=assignmentMeta(a.description),displayDescription=assignmentDescription(a.description);
    const questions=questionRows.map(q=>({id:q.id,prompt:q.prompt,options:storedOptions(q.options_json),points:q.points}));
    if(meta?.type==="writing"){const previous=await env.DB.prepare("SELECT answers_json AS answersJson,submitted_at AS submittedAt FROM assignment_submissions WHERE assignment_id=? AND student_id=?").bind(assignmentId,st.id).first();const saved=previous?safeJSON(previous.answersJson,{}):{};return Response.json({assignment:{...a,description:displayDescription,type:"writing",subject:meta.subject||questionRows[0]?.prompt||"",instructions:meta.instructions||""},questions:[],writing:{submitted:!!previous,text:saved._writingText||"",submittedAt:previous?.submittedAt||null}});}
    if(!questions.length)return Response.json({error:"Les questions de cet exercice sont introuvables. Préviens ton professeur."},{status:404});
    const previous=await env.DB.prepare("SELECT answers_json AS answersJson,score,total,submitted_at AS submittedAt FROM assignment_submissions WHERE assignment_id=? AND student_id=?").bind(assignmentId,st.id).first();
    let correction=null;
    if(previous){
      const answers=readSavedAnswers(previous.answersJson),savedExplanations=readSavedExplanations(previous.answersJson);
      correction={score:previous.score,total:previous.total,percentage:previous.total?Math.round(previous.score/previous.total*100):0,submittedAt:previous.submittedAt,questions:questionRows.map(q=>({id:q.id,prompt:q.prompt,options:storedOptions(q.options_json),chosenIndex:answers[q.id],answerIndex:q.answer_index,explanation:savedExplanations[q.id]||{fr:storedExplanation(q.options_json)||"La bonne réponse est « "+storedOptions(q.options_json)[q.answer_index]+" ». Compare la structure de la phrase, le sujet et le temps du verbe. Exemple : “She goes to school” signifie « Elle va à l'école » ; avec he/she/it au présent simple, on ajoute généralement -s au verbe.",en:"The correct answer is “"+storedOptions(q.options_json)[q.answer_index]+"”. Check the sentence structure, subject and verb tense. Example: “She goes to school”; in the present simple, we generally add -s to the verb with he/she/it."}}))};
    }
    return Response.json({assignment:{...a,description:displayDescription,type:meta?.type||"quiz"},questions,correction});
  }
  const a=await env.DB.prepare("SELECT a.id,a.title,a.description,a.due_at AS dueAt,(SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id=a.id AND s.student_id=?) AS submitted FROM assignments a WHERE a.class_name=? AND a.status='published' AND (a.due_at IS NULL OR a.due_at>?) ORDER BY a.created_at DESC LIMIT 100").bind(st.id,st.className,now).all();
  return Response.json({assignments:(a.results||[]).map(x=>({...x,type:assignmentMeta(x.description)?.type||"quiz",description:assignmentDescription(x.description)}))});
}
export async function onRequestPost({request,env}){
  let d;try{d=await request.json()}catch{return Response.json({error:"Données invalides."},{status:400})}
  if(d.action==="create"){
    if(!await requireTeacher(request,env))return unauthorized();
    const title=String(d.title||"").trim().slice(0,120),description=String(d.description||"").trim().slice(0,5000),className=String(d.className||"5ème"),type=d.type==="writing"?"writing":"quiz",questions=Array.isArray(d.questions)?d.questions:[];
    if(title.length<3||!validClasses.includes(className)||(type==="quiz"&&(questions.length<1||questions.length>30))||(type==="writing"&&(String(d.subject||"").trim().length<5||String(d.instructions||"").trim().length<3)))return Response.json({error:"Titre, classe, sujet ou contenu invalide."},{status:400});
    for(const q of questions){if(String(q.prompt||"").trim().length<3||!Array.isArray(q.options)||q.options.length<2||q.options.length>6||!Number.isInteger(q.answerIndex)||q.answerIndex<0||q.answerIndex>=q.options.length)return Response.json({error:"Chaque question doit avoir 2 à 6 choix et une bonne réponse valide."},{status:400})}
    const id=crypto.randomUUID(),now=Date.now(),dueAt=Number(d.dueAt)||null;
    if(dueAt!==null&&dueAt<=now)return Response.json({error:"La date limite doit être dans le futur."},{status:400});
    await env.DB.prepare("INSERT INTO assignments(id,title,description,class_name,created_by,created_at,due_at,status) VALUES(?,?,?,?,?,?,?,'published')").bind(id,title,type==="writing"?JSON.stringify({__englishChallengeAssignment:1,type:"writing",subject:String(d.subject).trim().slice(0,1000),instructions:String(d.instructions).trim().slice(0,5000)}):description,className,"teacher",now,dueAt).run();
    if(type==="writing"){await env.DB.prepare("INSERT INTO assignment_questions(id,assignment_id,prompt,options_json,answer_index,points,position) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),id,String(d.subject).trim().slice(0,1000),JSON.stringify({type:"writing"}),0,0,1).run();return Response.json({ok:true,id,type});}
    let pos=0;for(const q of questions){await env.DB.prepare("INSERT INTO assignment_questions(id,assignment_id,prompt,options_json,answer_index,points,position) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),id,String(q.prompt).trim().slice(0,1000),JSON.stringify({options:q.options.map(x=>String(x).slice(0,250)),explanation:String(q.explanation||"").trim().slice(0,1200)}),q.answerIndex,Math.max(1,Math.min(20,Number(q.points)||1)),++pos).run()}
    return Response.json({ok:true,id});
  }
  const st=await currentStudent(request,env);if(!st)return noStudent();
  if(d.action!=="submit")return Response.json({error:"Action inconnue."},{status:400});
  const assignmentId=String(d.assignmentId||"");
  const assignment=await env.DB.prepare("SELECT id,title,description,due_at AS dueAt FROM assignments WHERE id=? AND class_name=? AND status='published' AND (due_at IS NULL OR due_at>?)").bind(assignmentId,st.className,Date.now()).first();
  if(!assignment)return Response.json({error:"Cet exercice n'est plus disponible : sa date limite est dépassée."},{status:409});
  const existing=await env.DB.prepare("SELECT id FROM assignment_submissions WHERE assignment_id=? AND student_id=?").bind(assignmentId,st.id).first();
  if(existing)return Response.json({error:"Tu as déjà envoyé cet exercice."},{status:409});
  const meta=assignmentMeta(assignment.description);
  if(meta?.type==="writing"){
    const writing=String(d.writingText||"").trim(),events=Array.isArray(d.integrityEvents)?d.integrityEvents.slice(0,30):[];
    if(events.length)return Response.json({error:"Ton travail n’a pas été accepté : un événement interdit a été détecté ("+String(events[0]?.type||"activité suspecte")+"). Recommence en rédigeant directement dans l’espace prévu."},{status:409});
    if(writing.length<30)return Response.json({error:"Ta rédaction est trop courte. Développe davantage ton sujet avant de l’envoyer."},{status:400});
    if(writing.length>20000)return Response.json({error:"Ta rédaction dépasse la limite de 20 000 caractères."},{status:400});
    await env.DB.prepare("INSERT INTO assignment_submissions(id,assignment_id,student_id,answers_json,score,total,submitted_at) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),assignmentId,st.id,JSON.stringify({_writingText:writing,_integrityEvents:[]}),0,0,Date.now()).run();
    return Response.json({ok:true,type:"writing",message:"Ta rédaction a bien été envoyée au professeur."});
  }
  const meta=assignmentMeta(assignment.description);
  if(meta?.type==="writing"){
    const writing=String(d.writingText||"").trim(),events=Array.isArray(d.integrityEvents)?d.integrityEvents.slice(0,30):[];
    if(events.length)return Response.json({error:"Ton travail n’a pas été accepté : un événement interdit a été détecté ("+String(events[0]?.type||"activité suspecte")+"). Recommence en rédigeant directement dans l’espace prévu."},{status:409});
    if(writing.length<30)return Response.json({error:"Ta rédaction est trop courte. Développe davantage ton sujet avant de l’envoyer."},{status:400});
    if(writing.length>20000)return Response.json({error:"Ta rédaction dépasse la limite de 20 000 caractères."},{status:400});
    await env.DB.prepare("INSERT INTO assignment_submissions(id,assignment_id,student_id,answers_json,score,total,submitted_at) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),assignmentId,st.id,JSON.stringify({_writingText:writing,_integrityEvents:[]}),0,0,Date.now()).run();
    return Response.json({ok:true,type:"writing",message:"Ta rédaction a bien été envoyée au professeur."});
  }
  const qs=await env.DB.prepare("SELECT id,prompt,answer_index,points,options_json FROM assignment_questions WHERE assignment_id=? ORDER BY position").bind(assignmentId).all();
  const answers=d.answers&&typeof d.answers==="object"?d.answers:{};
  let score=0,total=0;const normalized={};
  for(const q of qs.results||[]){const value=Number(answers[q.id]),options=storedOptions(q.options_json);if(!Number.isInteger(value)||value<0||value>=options.length)return Response.json({error:"Réponse manquante ou invalide."},{status:400});normalized[q.id]=value;total+=q.points;if(value===q.answer_index)score+=q.points}
  const explanations=await makeAIExplanations(env,st.className,assignment,qs.results||[],normalized);
  const explanationMap={};(qs.results||[]).forEach((q,i)=>{explanationMap[q.id]=explanations[i]});
  const saved={_answers:normalized,_explanations:explanationMap};
  await env.DB.prepare("INSERT INTO assignment_submissions(id,assignment_id,student_id,answers_json,score,total,submitted_at) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),assignmentId,st.id,JSON.stringify(saved),score,total,Date.now()).run();
  const correction=(qs.results||[]).map((q,i)=>({id:q.id,prompt:q.prompt,options:storedOptions(q.options_json),chosenIndex:normalized[q.id],answerIndex:q.answer_index,explanation:explanations[i]}));
  return Response.json({ok:true,score,total,percentage:total?Math.round(score/total*100):0,correction});
}
export async function onRequestDelete({request,env}){
  if(!await requireTeacher(request,env))return unauthorized();
  const url=new URL(request.url),id=String(url.searchParams.get("id")||"").trim();
  if(!id)return Response.json({error:"Identifiant de l'exercice manquant."},{status:400});
  try{
    const result=await env.DB.prepare("UPDATE assignments SET status='deleted' WHERE id=? AND status!='deleted'").bind(id).run();
    if(!result.meta?.changes)return Response.json({error:"Exercice introuvable ou déjà supprimé."},{status:404});
    return Response.json({ok:true,message:"Exercice supprimé de l’espace des élèves. Son historique est conservé."});
  }catch(error){
    console.error("DELETE_ASSIGNMENT",error);
    return Response.json({error:"Impossible de supprimer cet exercice pour le moment."},{status:500});
  }
}
