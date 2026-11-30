const $ = (id) => document.getElementById(id);

const els = {
  title: $('title'), to: $('to'), cc: $('cc'), bcc: $('bcc'),
  subject: $('subject'), message: $('message'),
  fieldCc: $('field-cc'), fieldBcc: $('field-bcc'),
  attachments: $('attachments'), count: $('attach-count'),
  hint: $('hint'), send: $('btn-send'), discard: $('btn-discard')
};

const MAX_TOTAL = 18 * 1024 * 1024;
const DRAFT_KEY = 'gl-draft';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let attachments = [];
let isReply = false;
let replyMeta = null;

/* ---------- Utilitaires ---------- */
function fmtSize(n) {
  if (n < 1024) return n + ' o';
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' Ko';
  return (n / 1024 / 1024).toFixed(1) + ' Mo';
}

function showHint(text, isError = true) {
  els.hint.textContent = text;
  els.hint.classList.toggle('error', isError);
}

function parseAddresses(str) {
  return str.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
}

function showCcBcc() {
  els.fieldCc.hidden = false;
  els.fieldBcc.hidden = false;
}

/* ---------- Brouillon (gardé si on ferme la fenêtre) ---------- */
function saveDraft() {
  if (isReply) return;
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({
      to: els.to.value, cc: els.cc.value, bcc: els.bcc.value,
      subject: els.subject.value, message: els.message.value
    }));
  } catch (e) {}
}

function clearDraft() {
  try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
}

function loadDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    if (!d) return;
    els.to.value = d.to || '';
    els.cc.value = d.cc || '';
    els.bcc.value = d.bcc || '';
    els.subject.value = d.subject || '';
    els.message.value = d.message || '';
    if (d.cc || d.bcc) showCcBcc();
  } catch (e) {}
}

['to', 'cc', 'bcc', 'subject', 'message'].forEach((k) =>
  els[k].addEventListener('input', saveDraft)
);

/* ---------- Pièces jointes ---------- */
function renderAttachments() {
  els.attachments.innerHTML = '';
  els.attachments.hidden = attachments.length === 0;
  els.count.hidden = attachments.length === 0;
  els.count.textContent = attachments.length;

  attachments.forEach((f, i) => {
    const chip = document.createElement('div');
    chip.className = 'chip';

    const name = document.createElement('span');
    name.className = 'chip-name';
    name.textContent = f.name;
    name.title = f.path;

    const size = document.createElement('span');
    size.className = 'chip-size';
    size.textContent = fmtSize(f.size);

    const remove = document.createElement('button');
    remove.className = 'chip-remove';
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Retirer ' + f.name);
    remove.textContent = '✕';
    remove.addEventListener('click', () => {
      attachments.splice(i, 1);
      showHint('');
      renderAttachments();
    });

    chip.append(name, size, remove);
    els.attachments.appendChild(chip);
  });
}

$('btn-attach').addEventListener('click', async () => {
  const files = await window.api.pickFiles(); // ouvre le gestionnaire de fichiers
  let total = attachments.reduce((s, a) => s + a.size, 0);
  showHint('');

  for (const f of files) {
    if (attachments.some((a) => a.path === f.path)) continue;
    if (total + f.size > MAX_TOTAL) {
      showHint('Pièces jointes limitées à 18 Mo au total.');
      break;
    }
    total += f.size;
    attachments.push(f);
  }
  renderAttachments();
});

/* ---------- Cc / Cci ---------- */
$('btn-ccbcc').addEventListener('click', () => {
  const hidden = els.fieldCc.hidden;
  els.fieldCc.hidden = !hidden;
  els.fieldBcc.hidden = !hidden;
  if (hidden) els.cc.focus();
});

/* ---------- Fermer / supprimer ---------- */
$('btn-close').addEventListener('click', () => window.api.closeSide());

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') window.api.closeSide();
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send();
});

// Double clic de sécurité (pas de popup) : 1er clic = rouge, 2e = supprime
let discardArmed = false;
let discardTimer = null;
els.discard.addEventListener('click', () => {
  if (!discardArmed) {
    discardArmed = true;
    els.discard.classList.add('armed');
    showHint('Clique encore pour supprimer le brouillon.', false);
    discardTimer = setTimeout(() => {
      discardArmed = false;
      els.discard.classList.remove('armed');
      showHint('');
    }, 3000);
    return;
  }
  clearTimeout(discardTimer);
  clearDraft();
  window.api.closeSide();
});

/* ---------- Envoi ---------- */
async function send() {
  const to = parseAddresses(els.to.value);
  const cc = parseAddresses(els.cc.value);
  const bcc = parseAddresses(els.bcc.value);

  if (to.length === 0) {
    showHint('Ajoute au moins un destinataire.');
    els.to.focus();
    return;
  }
  const bad = [...to, ...cc, ...bcc].find((a) => !EMAIL_RE.test(a));
  if (bad) {
    showHint('Adresse invalide : ' + bad);
    return;
  }

  els.send.disabled = true;
  showHint('Envoi...', false);

  try {
    const res = await window.api.sendMail({
      to: to.join(', '),
      cc: cc.join(', '),
      bcc: bcc.join(', '),
      subject: els.subject.value.trim(),
      body: els.message.value,
      attachments: attachments.map((a) => a.path),
      ...(replyMeta || {})
    });

    if (!res.ok) throw new Error(res.error || 'Échec');
    clearDraft();
    window.api.closeSide();
  } catch (err) {
    showHint("Échec de l'envoi : " + err.message);
    els.send.disabled = false;
  }
}

els.send.addEventListener('click', send);

/* ---------- Données reçues du main ---------- */
window.api.onInit((data) => {
  isReply = !!data.reply;
  replyMeta = isReply
    ? { threadId: data.threadId, inReplyTo: data.inReplyTo, references: data.references }
    : null;

  if (isReply) {
    els.title.textContent = 'Répondre';
    els.to.value = data.to || '';
    els.subject.value = data.subject || '';
    els.message.value = data.body || '';
    els.message.focus();
    els.message.setSelectionRange(0, 0); // curseur avant la citation
  } else {
    loadDraft();
    (els.to.value ? els.message : els.to).focus();
  }
});