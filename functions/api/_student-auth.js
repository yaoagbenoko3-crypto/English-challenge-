const enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("");
export async function hashSecret(secret,salt){const key=await crypto.subtle.importKey("raw",enc.encode(secret),"PBKDF2",false,["deriveBits"]);return hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode(salt),iterations:100000,hash:"SHA-256"},key,256))}
export async function hashToken(token){return hex(await crypto.subtle.digest("SHA-256",enc.encode(token)))}
export async function currentStudent(request,env){const cookie=request.headers.get("Cookie")||"",m=cookie.match(/(?:^|;\s*)student_session=([A-Za-z0-9_-]+)/);if(!m)return null;const idHash=await hashToken(m[1]);const row=await env.DB.prepare("SELECT st.id,st.first_name AS firstName,st.last_name AS lastName,st.class_name AS className FROM student_sessions ss JOIN students st ON st.id=ss.student_id WHERE ss.id_hash=? AND ss.expires_at>?").bind(idHash,Date.now()).first();if(row){const now=Date.now();await env.DB.prepare("UPDATE students SET last_seen_at=? WHERE id=? AND (last_seen_at IS NULL OR last_seen_at<?)").bind(now,row.id,now-60000).run();}return row}
export function noStudent(){return Response.json({error:"Connecte-toi à ton compte élève."},{status:401})}
export function studentCookie(token){return "student_session="+token+"; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800"}
