import {requireTeacher,unauthorized} from "../_auth.js";
import {hashToken} from "../_student-auth.js";
import {isOfficialStudent} from "../_student-roster.js";
export async function onRequestGet({request,env}) {
  if(!await requireTeacher(request,env)) return unauthorized();
  const rows=await env.DB.prepare("SELECT id,first_name AS firstName,last_name AS lastName,class_name AS className,created_at AS createdAt,last_seen_at AS lastSeenAt FROM students WHERE class_name=? ORDER BY last_name COLLATE NOCASE,first_name COLLATE NOCASE").bind("5ème").all();
  return Response.json({students:(rows.results||[]).filter(s=>isOfficialStudent(s.firstName,s.lastName))});
}
export async function onRequestPost({request,env}) {
  if(!await requireTeacher(request,env)) return unauthorized();
  try {
    const {studentId}=await request.json();
    if(typeof studentId!=="string"||!studentId.trim()) return Response.json({error:"Élève non sélectionné."},{status:400});
    const student=await env.DB.prepare("SELECT id,first_name,last_name,class_name FROM students WHERE id=?").bind(studentId).first();
    if(!student||student.class_name!=="5ème"||!isOfficialStudent(student.first_name,student.last_name)) return Response.json({error:"Ce compte élève ne figure pas dans la liste officielle."},{status:404});
    const code=String(crypto.randomUUID()).replace(/-/g,"").slice(0,12).toUpperCase();
    const now=Date.now(),expires=now+30*60*1000,tokenHash=await hashToken(code);
    await env.DB.prepare("DELETE FROM student_password_resets WHERE student_id=?").bind(studentId).run();
    await env.DB.prepare("INSERT INTO student_password_resets(token_hash,student_id,expires_at,created_at) VALUES(?,?,?,?)").bind(tokenHash,studentId,expires,now).run();
    return Response.json({ok:true,code,expiresAt:expires,student:{firstName:student.first_name,lastName:student.last_name}});
  } catch(e) {
    console.error("ADMIN_PASSWORD_RESET",e);
    return Response.json({error:"Impossible de créer le code. Vérifie que la migration de récupération des mots de passe a été appliquée."},{status:500});
  }
}