export async function onRequestGet({env}) {
  const checks = { database: false, ai: Boolean(env.AI), audioStorage: Boolean(env.AUDIO_BUCKET) };
  try {
    await env.DB.prepare("SELECT 1 AS ok").first();
    checks.database = true;
  } catch (error) {
    console.error("HEALTH_DATABASE", error);
  }
  const ok = checks.database;
  return Response.json(
    { ok, service: "English Challenge", checks, status: ok ? "operational" : "degraded" },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } }
  );
}
