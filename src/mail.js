const $ = (id) => document.getElementById(id);
let current = null;

$('btn-close').addEventListener('click', () => window.api.closeSide());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') window.api.closeSide();
});

window.api.onInit((m) => {
  current = m;
  $('subject').textContent = m.subject || '(sans objet)';
  $('from').textContent = m.from || '';
  $('email').textContent = m.email || '';
  $('time').textContent = m.time || '';
  $('avatar').textContent = (m.from || '?').trim().charAt(0).toUpperCase();
  $('body').textContent = m.body || m.preview || ''; // textContent : pas d'injection HTML
});

$('btn-reply').addEventListener('click', () => {
  if (!current) return;

  const subject = /^re:/i.test(current.subject)
    ? current.subject
    : 'Re: ' + current.subject;

  const quoted = (current.body || current.preview || '')
    .split('\n')
    .map((l) => '> ' + l)
    .join('\n');

  window.api.openCompose({
    reply: true,
    to: current.email,
    subject,
    body: `\n\nLe ${current.date || current.time}, ${current.from} a écrit :\n${quoted}`,
    threadId: current.threadId,
    inReplyTo: current.messageId,
    references: `${current.references || ''} ${current.messageId || ''}`.trim()
  });
});