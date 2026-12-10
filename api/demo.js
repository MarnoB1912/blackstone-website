// Free-demo form handler: emails the request to admin@ via Resend (domain already verified there).
const TO = 'admin@blackstone-tech.co.za';
const FROM = 'Blackstone Tech website <website@blackstone-tech.co.za>';
const FIELDS = ['Name', 'email', 'Business', 'Need', 'Link', 'Message'];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const raw = typeof req.body === 'string' ? req.body : await new Promise((ok, fail) => {
    let d = ''; req.on('data', c => { d += c; if (d.length > 1e5) req.destroy(); }); req.on('end', () => ok(d)); req.on('error', fail);
  });
  return Object.fromEntries(new URLSearchParams(raw));
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') { res.statusCode = 405; return res.end('Method not allowed'); }
  const back = (path) => { res.statusCode = 303; res.setHeader('Location', path); res.end(); };
  let b;
  try { b = await readBody(req); } catch { return back('/?form=error#contact'); }
  if (b._honey) return back('/thanks.html'); // bot filled the hidden field: pretend success
  const f = Object.fromEntries(FIELDS.map(k => [k, String(b[k] || '').trim().slice(0, 4000)]));
  if (!f.Name || !f.Business || !f.Message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) return back('/?form=invalid#contact');
  if (!process.env.RESEND_API_KEY) { console.error('RESEND_API_KEY missing'); return back('/?form=error#contact'); }

  const rows = FIELDS.map(k => `<tr><td style="padding:6px 12px 6px 0;color:#666;vertical-align:top">${k}</td><td style="padding:6px 0">${esc(f[k] || '-').replace(/\n/g, '<br>')}</td></tr>`).join('');
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM, to: [TO], reply_to: f.email,
        subject: `Free demo request: ${f.Business}`,
        html: `<h2 style="font-family:sans-serif">New free demo request</h2><table style="font-family:sans-serif;font-size:14px">${rows}</table>`,
        text: FIELDS.map(k => `${k}: ${f[k] || '-'}`).join('\n'),
      }),
    });
    if (!r.ok) { console.error('Resend error', r.status, await r.text()); return back('/?form=error#contact'); }
  } catch (e) { console.error('Resend fetch failed', e); return back('/?form=error#contact'); }
  return back('/thanks.html');
};
