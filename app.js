// ============================================================
// PDKS — App Logic
// ============================================================

// ── Config ── BURAYA KENDİ APPS SCRIPT URL'NİZİ GİRİN ───────

const CONFIG = {
  WEBHOOK_URL: 'https://script.google.com/macros/s/AKfycbwdp6DXCyGMyD-OtJFcHmbObjVqEXd2FqQPHtANrZDjLfnpqOZCeFbO6NNoeKutvqxEaA/exec',
  ADMIN_PIN:   '2208',  // Boş bırakırsanız PIN sorulmaz
};

// ── State ────────────────────────────────────────────────────

const LS_KEY = 'pdks_identity';

let state = {
  identity:  null,   // localStorage'dan gelen isim
  direction: 'IN',   // URL parametresinden
  members:   [],
};

// ── DOM Helpers ──────────────────────────────────────────────

const $ = (id) => document.getElementById(id);

function showScreen(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = $('screen-' + name);
  if (el) el.classList.add('active');
}

// ── Boot ─────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  registerServiceWorker();
  readUrlParams();
  wireAdminNavigation();
  wireModalEvents();
  wireAdminFormEvents();

  const saved = localStorage.getItem(LS_KEY);
  if (saved) {
    state.identity = saved;
    submitLog();
  } else {
    loadPickerScreen();
  }
});

// ── Service Worker ───────────────────────────────────────────

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

// ── URL Params ───────────────────────────────────────────────

function readUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const dir    = (params.get('dir') || 'in').toUpperCase();
  state.direction = (dir === 'OUT') ? 'OUT' : 'IN';

  if (params.get('screen') === 'admin') {
    openAdminScreen();
  }
}

// ── Picker Screen ─────────────────────────────────────────────

async function loadPickerScreen() {
  showScreen('loading');
  try {
    const res     = await apiFetch(CONFIG.WEBHOOK_URL + '?action=getMembers');
    state.members = res.members || [];
    renderPicker(state.members);
    showScreen('picker');
  } catch (err) {
    showError(
      navigator.onLine
        ? 'Üye listesi yüklenemedi. Sunucu hatası olabilir.'
        : 'İnternet bağlantısı yok. Lütfen bağlandıktan sonra tekrar deneyin.',
      loadPickerScreen
    );
  }
}

function renderPicker(members) {
  const grid = $('member-grid');
  grid.innerHTML = '';

  if (members.length === 0) {
    grid.innerHTML = '<p class="text-muted" style="grid-column:1/-1;text-align:center;padding:20px">Henüz ekip üyesi eklenmemiş.<br>Admin ekranından üye ekleyin.</p>';
    return;
  }

  members.forEach(name => {
    const btn = document.createElement('button');
    btn.className   = 'member-btn';
    btn.textContent = name;
    btn.addEventListener('click', () => selectMember(name));
    grid.appendChild(btn);
  });
}

async function selectMember(name) {
  localStorage.setItem(LS_KEY, name);
  state.identity = name;
  await submitLog();
}

// ── Log Submission ────────────────────────────────────────────

async function submitLog() {
  showScreen('loading');

  if (!navigator.onLine) {
    showError('İnternet bağlantısı yok. Lütfen bağlandıktan sonra tekrar deneyin.', submitLog);
    return;
  }

  try {
    await apiFetch(CONFIG.WEBHOOK_URL, {
      method: 'POST',
      body: JSON.stringify({
        action:    'log',
        name:      state.identity,
        direction: state.direction,
        timestamp: new Date().toISOString(),
      }),
    });
    showConfirmation();
  } catch (err) {
    showError(
      navigator.onLine
        ? 'Kayıt gönderilemedi. Lütfen tekrar deneyin.'
        : 'İnternet bağlantısı yok. Lütfen bağlandıktan sonra tekrar deneyin.',
      submitLog
    );
  }
}

// ── Confirmation Screen ───────────────────────────────────────

let longPressTimer = null;

function showConfirmation() {
  const dir = state.direction;

  $('confirm-name').textContent      = state.identity;
  $('confirm-direction').textContent = dir === 'IN' ? 'Giriş' : 'Çıkış';
  $('confirm-direction').className   = 'confirm-direction ' + dir.toLowerCase();

  const badge = $('confirm-badge');
  badge.className   = 'direction-badge ' + dir.toLowerCase();
  badge.textContent = dir === 'IN' ? '🏢' : '👋';

  const now = new Date();
  $('confirm-time').textContent = now.toLocaleTimeString('tr-TR', {
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  }) + ' · ' + now.toLocaleDateString('tr-TR', {
    day: 'numeric', month: 'long', year: 'numeric'
  });

  showScreen('confirmation');
  wireConfirmationLongPress();
}

function wireConfirmationLongPress() {
  const card = document.querySelector('#screen-confirmation .confirm-card');
  if (!card) return;

  const start = () => {
    longPressTimer = setTimeout(() => openAdminScreen(), 3000);
  };
  const cancel = () => {
    clearTimeout(longPressTimer);
    longPressTimer = null;
  };

  card.addEventListener('touchstart', start,  { passive: true });
  card.addEventListener('touchend',   cancel);
  card.addEventListener('touchmove',  cancel, { passive: true });
  card.addEventListener('mousedown',  start);
  card.addEventListener('mouseup',    cancel);
  card.addEventListener('mouseleave', cancel);
}

// ── Error Screen ──────────────────────────────────────────────

function showError(message, retryFn) {
  $('error-message').textContent = message;
  $('btn-retry').onclick = retryFn;
  showScreen('error');
}

// ── Admin Screen ──────────────────────────────────────────────

function wireAdminNavigation() {
  $('btn-not-you').addEventListener('click', () => {
    localStorage.removeItem(LS_KEY);
    state.identity = null;
    loadPickerScreen();
  });

  $('btn-admin-back').addEventListener('click', () => {
    if (state.identity) showConfirmation();
    else loadPickerScreen();
  });
}

async function openAdminScreen() {
  if (CONFIG.ADMIN_PIN && CONFIG.ADMIN_PIN.length > 0) {
    showPinModal();
    return;
  }
  await loadAdminScreen();
}

async function loadAdminScreen() {
  showScreen('loading');
  try {
    const res     = await apiFetch(CONFIG.WEBHOOK_URL + '?action=getMembers');
    state.members = res.members || [];
    renderAdminList(state.members);
    showScreen('admin');
  } catch (err) {
    showError('Admin verisi yüklenemedi.', loadAdminScreen);
  }
}

function renderAdminList(members) {
  const list = $('admin-member-list');
  list.innerHTML = '';

  if (members.length === 0) {
    list.innerHTML = '<p class="admin-empty">Henüz üye yok. Aşağıdan ekleyin.</p>';
    return;
  }

  members.forEach(name => {
    const row  = document.createElement('div');
    row.className = 'member-row';

    const span = document.createElement('span');
    span.className   = 'member-row-name';
    span.textContent = name;

    const btn = document.createElement('button');
    btn.className   = 'btn-remove';
    btn.textContent = '✕';
    btn.title       = 'Kaldır';
    btn.addEventListener('click', () => removeMember(name, btn));

    row.appendChild(span);
    row.appendChild(btn);
    list.appendChild(row);
  });
}

function wireAdminFormEvents() {
  $('admin-add-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('admin-input-name');
    const name  = input.value.trim();
    if (!name) return;

    input.disabled = true;
    try {
      const res     = await apiFetch(CONFIG.WEBHOOK_URL, {
        method: 'POST',
        body: JSON.stringify({ action: 'addMember', name }),
      });
      state.members = res.members || state.members;
      renderAdminList(state.members);
      input.value = '';
    } catch (err) {
      alert('Üye eklenemedi. Lütfen tekrar deneyin.');
    } finally {
      input.disabled = false;
      input.focus();
    }
  });
}

async function removeMember(name, btn) {
  if (!confirm(`"${name}" üye listesinden kaldırılsın mı?`)) return;

  btn.disabled = true;
  try {
    const res     = await apiFetch(CONFIG.WEBHOOK_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'removeMember', name }),
    });
    state.members = res.members || state.members;
    renderAdminList(state.members);
  } catch (err) {
    alert('Üye kaldırılamadı. Lütfen tekrar deneyin.');
    btn.disabled = false;
  }
}

// ── PIN Modal ─────────────────────────────────────────────────

function wireModalEvents() {
  $('pin-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const entered = $('pin-input').value;
    if (entered === CONFIG.ADMIN_PIN) {
      hidePinModal();
      loadAdminScreen();
    } else {
      $('pin-error').textContent = 'Yanlış PIN. Tekrar deneyin.';
      $('pin-input').value       = '';
      $('pin-input').focus();
    }
  });

  $('pin-cancel').addEventListener('click', hidePinModal);
}

function showPinModal() {
  $('pin-input').value       = '';
  $('pin-error').textContent = '';
  $('modal-pin').classList.remove('hidden');
  setTimeout(() => $('pin-input').focus(), 100);
}

function hidePinModal() {
  $('modal-pin').classList.add('hidden');
}

// ── API Fetch Wrapper ─────────────────────────────────────────

async function apiFetch(url, options = {}) {
  const defaultHeaders = { 'Content-Type': 'text/plain' };

  // Apps Script CORS: POST body'sini text/plain olarak gönder,
  // fetchten gelen CORS preflight'ını bypass eder.
  const res = await fetch(url, {
    ...options,
    headers: { ...defaultHeaders, ...(options.headers || {}) },
    redirect: 'follow',
  });

  if (!res.ok) throw new Error('HTTP ' + res.status);

  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
}
