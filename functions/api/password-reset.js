import {hashSecret,hashToken} from "./_student-auth.js";
import {isOfficialStudent} from "./_student-roster.js";
export async function onRequestPost({request,env}) {
  try {
    const d=await request.json();
    const firstName=String(d.firstName||"").trim().replace(/\\s+/g," ");
    const lastName=String(d.lastName||"").trim().replace(/\\s+/g," ");
    const code=String(d.code||"").trim().toUpperCase();
    const secret=String(d.secret||"");
    if(!firstName||!lastName||!code||secret.length<6||secret.length>100)
      return Response.json({error:"Renseigne ton prénom, ton nom, le code temporaire et un nouveau mot de passe de 6 caractères minimum."},{status:400});
    const lookup=await env.DB.prepare("SELECT id,first_name,last_name,class_name FROM students WHERE class_name=?").bind("5ème").all();
    const norm=v=>String(v||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toUpperCase().replace(/[^A-Z0-9]/g,"");
    const wanted=norm(firstName)+norm(lastName);
    const matches=(lookup.results||[]).filter(s=>(norm(s.first_name)+norm(s.last_name)===wanted||norm(s.last_name)+norm(s.first_name)===wanted));
    if(matches.length!==1||!isOfficialStudent(matches[0].first_name,matches[0].last_name))
      return Response.json({error:"Compte introuvable. Vérifie le prénom et le nom ou contacte le professeur."},{status:404});
    const student=matches[0],tokenHash=await hashToken(code),now=Date.now();
    const reset=await env.DB.prepare("SELECT token_hash FROM student_password_resets WHERE student_id=? AND token_hash=? AND expires_at>?").bind(student.id,tokenHash,now).first();
    if(!reset) return Response.json({error:"Code incorrect ou expiré. Demande un nouveau code au professeur."},{status:403});
    const salt=crypto.randomUUID(),secretHash=await hashSecret(secret,salt);
    await env.DB.batch([
      env.DB.prepare("UPDATE students SET secret_salt=?,secret_hash=?,approved=1,last_seen_at=? WHERE id=?").bind(salt,secretHash,now,student.id),
      env.DB.prepare("DELETE FROM student_password_resets WHERE student_id=?").bind(student.id),
      env.DB.prepare("DELETE FROM student_sessions WHERE student_id=?").bind(student.id)
    ]);
    return Response.json({ok:true,message:"Mot de passe modifié. Tu peux maintenant te connecter avec ton nouveau mot de passe."});
  } catch(e) {
    console.error("STUDENT_PASSWORD_RESET",e);
    return Response.json({error:"Une erreur technique empêche la réinitialisation. Réessaie ou contacte le professeur."},{status:500});
  }
}