'use strict';
const { app, shell, safeStorage } = require('electron');
const { google } = require('googleapis');
const { PassThrough } = require('stream');
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SCOPES = [
  'https://www.googleapis.com/auth/gmail.modify', // lire, marquer lu, corbeille
  'https://www.googleapis.com/auth/gmail.send'    // envoyer
];

const MAX_ATTACH_TOTAL = 18 * 1024 * 1024; // ~25 Mo une fois encodé en base64
const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;

let stored = null;      // { tokens, email }
let client = null;      // client OAuth authentifié
let connecting = false;

/* ============================================================
   IDENTIFIANTS GOOGLE (credentials.json)
   ============================================================ */
function loadCredentials() {
  const candidates = [
    path.join(app.getPath('userData'), 'credentials.json'),
    path.join(__dirname, 'credentials.json')
  ];
  for (const p of candidates) {
    if (!fs.existsSync(p)) continue;
    const json = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (json.web && !json.installed) {
      throw new Error('credentials.json est un client "Web" : crée un client de type "Application de bureau".');
    }
    const c = json.installed;
    if (c && c.client_id && c.client_secret) return c;
  }
  throw new Error('credentials.json introuvable (mets-le à côté de main.js).');
}

/* ============================================================
   STOCKAGE DU TOKEN (chiffré avec safeStorage si disponible)
   ============================================================ */
const tokenFile = () => path.join(app.getPath('userData'), 'gmail-token.bin');

function readStored() {
  if (stored) return stored;
  try {
    const raw = fs.readFileSync(tokenFile());
    const data = raw.subarray(1);
    const json = String.fromCharCode(raw[0]) === 'E'
      ? safeStorage.decryptString(data)
      : data.toString('utf8');
    stored = JSON.parse(json);
  } catch {
    stored = null;
  }
  return stored;
}

function writeStored(next) {
  stored = next;
  const json = JSON.stringify(next);
  const encrypted = safeStorage.isEncryptionAvailable();
  const data = encrypted ? safeStorage.encryptString(json) : Buffer.from(json, 'utf8');
  fs.mkdirSync(path.dirname(tokenFile()), { recursive: true });
  fs.writeFileSync(
    tokenFile(),
    Buffer.concat([Buffer.from(encrypted ? 'E' : 'P'), data]),
    { mode: 0o600 }
  );
}

function clearSession() {
  stored = null;
  client = null;
  try { fs.unlinkSync(tokenFile()); } catch {}
}

/* ============================================================
   CLIENT OAUTH
   ============================================================ */
function getClient() {
  if (client) return client;
  const s = readStored();
  if (!s) return null;

  const cred = loadCredentials();
  const c = new google.auth.OAuth2(cred.client_id, cred.client_secret);
  c.setCredentials(s.tokens);
  // Google renouvelle l'access token tout seul : on sauvegarde le nouveau
  c.on('tokens', (t) => {
    const cur = readStored();
    if (cur) writeStored({ ...cur, tokens: { ...cur.tokens, ...t } });
  });
  client = c;
  return c;
}

function api() {
  const c = getClient();
  if (!c) throw new Error('NOT_CONNECTED');
  return google.gmail({ version: 'v1', auth: c });
}

function status() {
  const s = readStored();
  return { connected: !!s, email: s ? s.email : '' };
}

/* ============================================================
   CONNEXION (OAuth "application de bureau" : PKCE + redirection locale)
   ============================================================ */
const page = (title, text) =>
  `<!doctype html><meta charset="utf-8"><title>GL Hub</title>` +
  `<body style="font-family:system-ui;background:#14141c;color:#fff;display:grid;place-items:center;height:100vh;margin:0">` +
  `<div style="text-align:center"><h2>${title}</h2><p style="opacity:.6">${text}</p></div></body>`;

function startLoopback(expectedState) {
  return new Promise((resolve, reject) => {
    let done;
    const result = new Promise((res, rej) => { done = { res, rej }; });

    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname !== '/') { res.writeHead(404).end(); return; }

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });

      if (url.searchParams.get('error')) {
        res.end(page('Connexion refusée', 'Tu peux fermer cet onglet.'));
        done.rej(new Error('Connexion refusée sur Google.'));
        return;
      }
      const code = url.searchParams.get('code');
      if (!code || url.searchParams.get('state') !== expectedState) {
        res.end(page('Requête invalide', ''));
        return; // on ignore les requêtes parasites
      }
      res.end(page('Connecté ✓', 'Tu peux fermer cet onglet et revenir au widget.'));
      done.res(code);
    });

    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({
        port: server.address().port,
        result,
        close: () => {
          server.close();
          if (server.closeAllConnections) server.closeAllConnections();
        }
      });
    });
  });
}

function withTimeout(promise, ms, message) {
  let t;
  const timeout = new Promise((_, rej) => { t = setTimeout(() => rej(new Error(message)), ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(t));
}

async function connect() {
  if (connecting) throw new Error('Connexion déjà en cours');
  connecting = true;
  let loop = null;

  try {
    const cred = loadCredentials();
    const state = crypto.randomBytes(16).toString('hex');
    loop = await startLoopback(state);

    const oauth = new google.auth.OAuth2(
      cred.client_id,
      cred.client_secret,
      `http://127.0.0.1:${loop.port}`
    );
    const { codeVerifier, codeChallenge } = await oauth.generateCodeVerifierAsync();

    const url = oauth.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',            // force l'envoi d'un refresh token
      scope: SCOPES,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256'
    });

    await shell.openExternal(url);
    const code = await withTimeout(loop.result, 3 * 60 * 1000, 'Connexion expirée (3 min).');
    const { tokens } = await oauth.getToken({ code, codeVerifier });

    if (!tokens.refresh_token) {
      throw new Error("Google n'a pas renvoyé de refresh token : révoque l'accès sur myaccount.google.com/permissions puis réessaie.");
    }
    if (!String(tokens.scope || '').includes('gmail.modify')) {
      throw new Error('Autorisations Gmail insuffisantes : coche toutes les cases demandées.');
    }

    oauth.setCredentials(tokens);
    const { data } = await google.gmail({ version: 'v1', auth: oauth })
      .users.getProfile({ userId: 'me' });

    writeStored({ tokens, email: data.emailAddress });
    client = null; // recréé depuis le stockage (avec l'écouteur de tokens)
    return data.emailAddress;
  } finally {
    connecting = false;
    if (loop) loop.close();
  }
}

async function disconnect() {
  const s = readStored();
  try {
    if (s && s.tokens && s.tokens.refresh_token) {
      await getClient().revokeToken(s.tokens.refresh_token);
    }
  } catch {}
  clearSession();
}

/* ============================================================
   OUTILS DE DÉCODAGE
   ============================================================ */
function decodeEntities(s) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try { return String.fromCodePoint(n); } catch { return m; }
    }
    const v = named[e.toLowerCase()];
    return v !== undefined ? v : m;
  });
}

// En-têtes encodés (=?UTF-8?B?...?=)
function decodeWords(s) {
  return String(s)
    .replace(/\?=\s+=\?/g, '?==?')
    .replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (_, cs, enc, txt) => {
      try {
        const bytes = enc.toUpperCase() === 'B'
          ? Buffer.from(txt, 'base64')
          : Buffer.from(
              txt.replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16))),
              'latin1'
            );
        return new TextDecoder(cs).decode(bytes);
      } catch { return txt; }
    });
}

function htmlToText(html) {
  return decodeEntities(
    html
      .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|tr|li|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  ).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function extractBody(payload) {
  let plain = '';
  let html = '';
  (function walk(p) {
    if (!p) return;
    if (p.body && p.body.data && !p.filename) {
      const text = Buffer.from(p.body.data, 'base64url').toString('utf8');
      if (p.mimeType === 'text/plain' && !plain) plain = text;
      else if (p.mimeType === 'text/html' && !html) html = text;
    }
    (p.parts || []).forEach(walk);
  })(payload);

  const out = plain || htmlToText(html);
  return out.length > 100000 ? out.slice(0, 100000) + '\n…' : out;
}

function parseFrom(raw) {
  const v = decodeWords(raw || '').trim();
  const m = v.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].trim(), email: m[2].trim() } : { name: '', email: v };
}

function fmtTime(d) {
  const sod = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((sod(new Date()) - sod(d)) / 86400000);
  if (days <= 0) return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (days === 1) return 'Hier';
  if (days < 7) {
    const w = d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

function toMail(msg) {
  const headers = (msg.payload && msg.payload.headers) || [];
  const h = (name) => {
    const f = headers.find((x) => x.name.toLowerCase() === name);
    return f ? f.value : '';
  };
  const from = parseFrom(h('from'));
  const date = new Date(Number(msg.internalDate));
  const snippet = decodeEntities(msg.snippet || '');

  return {
    id: msg.id,
    threadId: msg.threadId,
    messageId: h('message-id'),
    references: h('references'),
    from: from.name || from.email,
    email: from.email,
    subject: decodeWords(h('subject')) || '(sans objet)',
    preview: snippet,
    body: extractBody(msg.payload) || snippet,
    time: fmtTime(date),
    date: date.toLocaleString('fr-FR'),
    unread: (msg.labelIds || []).includes('UNREAD')
  };
}

/* ============================================================
   LECTURE / ACTIONS
   ============================================================ */
async function listInbox(max = 25) {
  const gmail = api();
  const { data } = await gmail.users.messages.list({
    userId: 'me',
    labelIds: ['INBOX'],
    maxResults: max
  });
  const ids = (data.messages || []).map((m) => m.id);
  const full = await Promise.all(
    ids.map((id) =>
      gmail.users.messages.get({ userId: 'me', id, format: 'full' }).then((r) => r.data)
    )
  );
  return full.map(toMail);
}

async function markRead(id) {
  await api().users.messages.modify({
    userId: 'me',
    id,
    requestBody: { removeLabelIds: ['UNREAD'] }
  });
}

// Corbeille (restaurable 30 jours dans Gmail)
async function trash(ids) {
  if (!ids.length) return;
  await api().users.messages.batchModify({
    userId: 'me',
    requestBody: { ids, addLabelIds: ['TRASH'], removeLabelIds: ['INBOX'] }
  });
}

/* ============================================================
   ENVOI (message MIME avec pièces jointes)
   ============================================================ */
const clean = (s) => String(s || '').replace(/[\r\n]+/g, ' ').trim(); // anti injection d'en-têtes

function encodeHeader(value) {
  const s = clean(value);
  if (/^[\x20-\x7e]*$/.test(s)) return s;

  const chunks = [];
  let cur = '';
  for (const ch of Array.from(s)) {
    if (Buffer.byteLength(cur + ch) > 45) { chunks.push(cur); cur = ''; }
    cur += ch;
  }
  if (cur) chunks.push(cur);
  return chunks.map((c) => `=?UTF-8?B?${Buffer.from(c).toString('base64')}?=`).join('\r\n ');
}

const wrap64 = (buf) => buf.toString('base64').replace(/.{76}/g, '$&\r\n');

const MIME_TYPES = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', txt: 'text/plain', csv: 'text/csv',
  zip: 'application/zip', json: 'application/json',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  mp3: 'audio/mpeg', mp4: 'video/mp4'
};

async function sendMail(m) {
  const gmail = api();

  const list = (s) => String(s || '').split(/[,;]/).map((x) => x.trim()).filter(Boolean);
  const to = list(m.to);
  const cc = list(m.cc);
  const bcc = list(m.bcc);

  if (!to.length) throw new Error('Destinataire manquant');
  for (const a of [...to, ...cc, ...bcc]) {
    if (!EMAIL_RE.test(a)) throw new Error('Adresse invalide : ' + a);
  }

  // Pièces jointes
  let total = 0;
  const files = [];
  for (const p of m.attachments || []) {
    const st = await fs.promises.stat(p);
    if (!st.isFile()) throw new Error('Pièce jointe invalide');
    total += st.size;
    if (total > MAX_ATTACH_TOTAL) throw new Error('Pièces jointes limitées à 18 Mo au total.');
    files.push({ name: path.basename(p), data: await fs.promises.readFile(p) });
  }

  const boundary = 'gl_' + crypto.randomBytes(12).toString('hex');
  const lines = [
    `To: ${to.join(', ')}`,
    cc.length ? `Cc: ${cc.join(', ')}` : null,
    bcc.length ? `Bcc: ${bcc.join(', ')}` : null,
    `Subject: ${encodeHeader(m.subject)}`,
    m.inReplyTo ? `In-Reply-To: ${clean(m.inReplyTo)}` : null,
    m.references ? `References: ${clean(m.references)}` : null,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrap64(Buffer.from(String(m.body || '').replace(/\r?\n/g, '\r\n'), 'utf8'))
  ].filter((l) => l !== null);

  for (const f of files) {
    const safe = f.name.replace(/[\r\n"]/g, '');
    const ascii = safe.replace(/[^\x20-\x7e]/g, '_');
    const utf8 = encodeURIComponent(safe).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    const ext = path.extname(safe).slice(1).toLowerCase();

    lines.push(
      `--${boundary}`,
      `Content-Type: ${MIME_TYPES[ext] || 'application/octet-stream'}; name="${ascii}"`,
      `Content-Disposition: attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`,
      'Content-Transfer-Encoding: base64',
      '',
      wrap64(f.data)
    );
  }
  lines.push(`--${boundary}--`, '');

  const raw = Buffer.from(lines.join('\r\n'), 'utf8');
  const stream = new PassThrough();
  stream.end(raw);

  await gmail.users.messages.send({
    userId: 'me',
    requestBody: m.threadId ? { threadId: String(m.threadId) } : {},
    media: { mimeType: 'message/rfc822', body: stream }
  });
}

module.exports = { status, connect, disconnect, clearSession, listInbox, markRead, trash, sendMail };