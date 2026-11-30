
'use strict';

/* ============================================================
   STATUT GMAIL
   ============================================================ */

const statusEl = document.getElementById('status');
const statusText = document.getElementById('status-text');
const mailList = document.getElementById('mail-list');

let mails = [];
let gmailConnected = false;
let gmailEmail = '';

function setConnected(connected, email = '') {
  gmailConnected = connected;
  gmailEmail = email;

  statusEl.classList.toggle('connected', connected);
  statusEl.classList.toggle('disconnected', !connected);

  statusText.textContent = connected
    ? `Connected${email ? ' · ' + email : ''}`
    : 'Disconnected';
}

/* ============================================================
   CONNEXION GMAIL
   ============================================================ */

async function checkGmailStatus() {
  try {
    const result = await window.api.gmail.status();

    setConnected(result.connected, result.email);

    if (result.connected) {
      await loadMails();
    }
  } catch (error) {
    console.error('Gmail status error:', error);
    setConnected(false);
  }
}

statusEl.addEventListener('click', async () => {
  if (gmailConnected) return;

  statusText.textContent = 'Connecting...';

  try {
    await window.api.gmail.connect();
    await checkGmailStatus();
  } catch (error) {
    console.error('Gmail connection error:', error);
    setConnected(false);
    statusText.textContent = 'Connection failed';
  }
});

/* ============================================================
   LISTE DES MAILS
   ============================================================ */

function renderMails(list) {
  mailList.innerHTML = '';

  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'mail-empty';
    empty.textContent = 'Aucun mail';
    mailList.appendChild(empty);
    return;
  }

  list.forEach((m, i) => {
    const el = document.createElement('div');

    el.className = 'mail' + (m.unread ? ' unread' : '');
    el.style.setProperty('--i', i);

    el.innerHTML = `
      <span class="mail-dot"></span>
      <div class="mail-body">
        <div class="mail-top">
          <span class="mail-from"></span>
          <span class="mail-time"></span>
        </div>
        <div class="mail-subject"></div>
        <div class="mail-preview"></div>
      </div>
    `;

    el.querySelector('.mail-from').textContent = m.from;
    el.querySelector('.mail-time').textContent = m.time;
    el.querySelector('.mail-subject').textContent = m.subject;
    el.querySelector('.mail-preview').textContent = m.preview;

    el.addEventListener('click', async () => {
      try {
        if (m.unread) {
          await window.api.gmail.markRead(m.id);
          m.unread = false;
          el.classList.remove('unread');
        }

        window.api.openMail(m);
      } catch (error) {
        console.error('Mark read error:', error);
      }
    });

    mailList.appendChild(el);
  });
}

/* ============================================================
   CHARGEMENT GMAIL
   ============================================================ */

async function loadMails() {
  if (!gmailConnected) return;

  try {
    const result = await window.api.gmail.list();

    mails = result || [];
    renderMails(mails);

  } catch (error) {
    console.error('Gmail loading error:', error);
    mailList.innerHTML = '<div class="mail-empty">Erreur de chargement</div>';
  }
}

/* ============================================================
   BARRE D'OUTILS
   ============================================================ */

document.getElementById('btn-compose').addEventListener('click', () => {
  window.api.openCompose({});
});

const btnRefresh = document.getElementById('btn-refresh');

btnRefresh.addEventListener('click', async () => {
  btnRefresh.classList.add('spinning');

  try {
    await checkGmailStatus();
  } finally {
    btnRefresh.classList.remove('spinning');
  }
});

document.getElementById('btn-clear').addEventListener('click', async () => {
  if (!gmailConnected || !mails.length) return;

  try {
    const ids = mails.map(m => m.id);
    await window.api.gmail.trash(ids);
    await loadMails();
  } catch (error) {
    console.error('Gmail trash error:', error);
  }
});

document.getElementById('btn-open').addEventListener('click', () => {
  window.api.openExternal('https://mail.google.com');
});

/* ============================================================
   INITIALISATION
   ============================================================ */

checkGmailStatus();
// Actualisation automatique des mails toutes les 30 secondes
const AUTO_REFRESH_INTERVAL = 20_000;

setInterval(async () => {
  try {
    const status = await window.api.gmail.status();

    if (status.connected) {
      await loadMails();
    }
  } catch (error) {
    console.error('Erreur actualisation automatique :', error);
  }
}, AUTO_REFRESH_INTERVAL);