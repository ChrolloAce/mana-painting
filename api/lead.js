const LABELS = {
  source: 'Source', first: 'First Name', last: 'Last Name', name: 'Name',
  email: 'Email', phone: 'Phone', meeting: 'Preferred Meeting', message: 'Message', page: 'Page'
};

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const data = req.body || {};
    const lines = Object.entries(data)
      .filter(([, v]) => v !== undefined && String(v).trim() !== '')
      .map(([k, v]) => `${LABELS[k] || k}: ${String(v).slice(0, 2000)}`);
    if (!lines.length) return res.status(400).json({ error: 'Empty submission' });

    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Mana Painting Website <leads@maktubworkspace.com>',
        to: [process.env.LEAD_TO || 'office@manapaintingservices.com'],
        subject: 'New Lead ⚠️',
        text: `You have a new lead from the website:\n\n${lines.join('\n')}\n\n— Sent automatically by mana-painting.vercel.app`
      })
    });
    const out = await r.json();
    if (!r.ok) return res.status(502).json({ error: 'Email send failed', detail: out });
    return res.status(200).json({ ok: true, id: out.id });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
};
