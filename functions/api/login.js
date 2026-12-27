import {hashSecret,hashToken,studentCookie} from "./_student-auth.js";
import {isOfficialStudent} from "./_student-roster.js";
export async function onRequestPost({request,env}) {
  try {
    const d=await request.json();
    const firstName=String(d.firstName||"").trim().replace(/\s+/g," ");
    const lastName=String(d.lastName||"").trim().replace(/\s+/g," ");
    const secret=String(d.secret||"");
    if(!firstName||!lastName||!secret) return Response.json({error:"Saisis ton prénom, ton nom et ton mot de passe."},{status:400});
    const lookup=await env.DB.prepare("SELECT * FROM students WHERE lower(trim(first_name))=lower(?) AND lower(trim(last_name))=lower(?)").bind(firstName,lastName).all();
    let st=null;
    for(const candidate of lookup.results||[]) {
      if(candidate.secret_hash&&candidate.secret_salt&&await hashSecret(secret,candidate.secret_salt)===candidate.secret_hash){st=candidate;break;}
    }
    if(!st||st.class_name!=="5ème"||!isOfficialStudent(st.first_name,st.last_name)) return Response.json({error:"Prénom, nom ou mot de passe incorrect, ou compte non autorisé pour cette classe."},{status:401});
    const token=crypto.randomUUID()+crypto.randomUUID(),now=Date.now();
    await env.DB.prepare("INSERT INTO student_sessions(id_hash,student_id,expires_at,created_at) VALUES(?,?,?,?)").bind(await hashToken(token),st.id,now+604800000,now).run();
    return new Response(JSON.stringify({ok:true}),{headers:{"content-type":"application/json","set-cookie":studentCookie(token)}});
  } catch(e) {
    console.error("STUDENT_LOGIN",e);
    return Response.json({error:"Une erreur technique empêche la connexion. Réessaie dans quelques instants."},{status:500});
  }
}
export async function onRequestDelete({request,env}) {
  const m=(request.headers.get("Cookie")||"").match(/(?:^|;\s*)student_session=([A-Za-z0-9_-]+)/);
  if(m) await env.DB.prepare("DELETE FROM student_sessions WHERE id_hash=?").bind(await hashToken(m[1])).run();
  return new Response(JSON.stringify({ok:true}),{headers:{"content-type":"application/json","set-cookie":"student_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0"}});
}