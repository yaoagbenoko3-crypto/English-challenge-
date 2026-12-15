import {requireTeacher,unauthorized} from "./_auth.js";
export async function onRequestGet({request,env}){
 if(!await requireTeacher(request,env))return unauthorized();
 try{
  const [students,assignments,submissions,leaders,daily,recent,classes]=await Promise.all([
   env.DB.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN approved=1 THEN 1 ELSE 0 END) AS approved, SUM(CASE WHEN last_seen_at>=? THEN 1 ELSE 0 END) AS online FROM students").bind(Date.now()-90000).first(),
   env.DB.prepare("SELECT COUNT(*) AS total FROM assignments WHERE status='published'").first(),
   env.DB.prepare("SELECT COUNT(*) AS total, COALESCE(ROUND(AVG(CASE WHEN total>0 THEN score*100.0/total END),1),0) AS average FROM assignment_submissions").first(),
   env.DB.prepare("SELECT st.id,st.first_name AS firstName,st.last_name AS lastName,st.class_name AS className,COUNT(s.id) AS submitted,COALESCE(SUM(s.score),0) AS score,COALESCE(SUM(s.total),0) AS total,CASE WHEN SUM(s.total)>0 THEN ROUND(SUM(s.score)*100.0/SUM(s.total),1) ELSE 0 END AS percentage,MAX(s.submitted_at) AS lastSubmission FROM students st LEFT JOIN assignment_submissions s ON s.student_id=st.id WHERE st.approved=1 GROUP BY st.id ORDER BY percentage DESC,submitted DESC,lastSubmission DESC LIMIT 10").all(),
   env.DB.prepare("SELECT strftime('%Y-%m-%d',submitted_at/1000,'unixepoch') AS day,ROUND(AVG(CASE WHEN total>0 THEN score*100.0/total END),1) AS average,COUNT(*) AS count FROM assignment_submissions WHERE submitted_at>=? GROUP BY day ORDER BY day").bind(Date.now()-6*86400000).all(),
   env.DB.prepare("SELECT st.first_name AS firstName,st.last_name AS lastName,st.class_name AS className,a.title,s.score,s.total,s.submitted_at AS submittedAt FROM assignment_submissions s JOIN students st ON st.id=s.student_id JOIN assignments a ON a.id=s.assignment_id ORDER BY s.submitted_at DESC LIMIT 8").all(),
   env.DB.prepare("SELECT class_name AS className,COUNT(*) AS students FROM students WHERE approved=1 GROUP BY class_name ORDER BY class_name").all()
  ]);
  return Response.json({stats:{students:Number(students?.approved||0),pending:Math.max(0,Number(students?.total||0)-Number(students?.approved||0)),online:Number(students?.online||0),assignments:Number(assignments?.total||0),submissions:Number(submissions?.total||0),average:Number(submissions?.average||0)},leaders:leaders.results||[],daily:daily.results||[],recent:recent.results||[],classes:classes.results||[]},{headers:{"cache-control":"no-store"}});
 }catch(e){console.error("TEACHER_DASHBOARD",e);return Response.json({error:"Impossible de charger les statistiques du tableau de bord."},{status:500})}
}