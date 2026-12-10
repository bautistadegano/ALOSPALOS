// Despertador: Vercel lo llama una vez por día (ver "crons" en vercel.json).
// Hace una escritura chiquita en Supabase para que el proyecto gratis no se pause
// por 7 días sin actividad. Usa la clave pública (anon), la misma que ya va en la app.
const URL = process.env.VITE_SUPABASE_URL || 'https://semhedzprjqbpmmhnyou.supabase.co'
const KEY =
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNlbWhlZHpwcmpxYnBtbWhueW91Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI0MzE0MDgsImV4cCI6MjEwODAwNzQwOH0.k6ox-o-iJ8geKtbmgv3Ns-izRpjwoOO2WbKcAwNMUkA'

export default async function handler(req, res) {
  // Si hay CRON_SECRET cargado en Vercel, solo el cron de Vercel puede llamarlo
  const secret = process.env.CRON_SECRET
  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    res.status(401).json({ ok: false, error: 'No autorizado' })
    return
  }
  try {
    const r = await fetch(`${URL}/rest/v1/rpc/despertar`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
    const body = await r.text()
    if (!r.ok) {
      res.status(502).json({ ok: false, status: r.status, error: body.slice(0, 300) })
      return
    }
    res.status(200).json({ ok: true, ultima: JSON.parse(body) })
  } catch (e) {
    res.status(502).json({ ok: false, error: String(e) })
  }
}
