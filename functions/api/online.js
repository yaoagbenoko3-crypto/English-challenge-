import {currentStudent,noStudent} from "./_student-auth.js";
import {requireTeacher,unauthorized} from "./_auth.js";
export async function onRequestGet({request,env}){
 const now=Date.now();
 if(await requireTeacher(request,env)){
  const {results}=await env.DB.prepare("SELECT id,first_name AS firstName,last_name AS lastName,class_name AS className,last_seen_at AS lastSeenAt FROM students WHERE approved=1 ORDER BY class_name,first_name,last_name").all();
  const students=results.map(x=>({...x,online:!!x.lastSeenAt&&now-x.lastSeenAt<90000}));
  return Response.json({students,onlineCount:students.filter(x=>x.online).length});
 }
 const st=await currentStudent(request,env);if(!st)return noStudent();
 const {results}=await env.DB.prepare("SELECT id,first_name AS firstName,last_name AS lastName,last_seen_at AS lastSeenAt FROM students WHERE approved=1 AND class_name=? AND id<>? ORDER BY first_name,last_name").bind(st.className,st.id).all();
 return Response.json({students:results.map(x=>({...x,online:!!x.lastSeenAt&&now-x.lastSeenAt<90000}))});
}
