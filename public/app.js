// ── State ──────────────────────────────────────────────
let currentUser = '';
let currentView = 'new';

// ── DOM-Referenzen ─────────────────────────────────────
const loginScreen   = document.getElementById('login-screen');
const app           = document.getElementById('app');
const usernameInput = document.getElementById('username-input');
const loginBtn      = document.getElementById('login-btn');
const displayUser   = document.getElementById('display-username');
const logoutBtn     = document.getElementById('logout-btn');
const navBtns       = document.querySelectorAll('.nav-btn');
const views         = document.querySelectorAll('.view');
const newHwForm     = document.getElementById('new-hw-form');
const manageList    = document.getElementById('manage-list');
const overdueList   = document.getElementById('overdue-list');
const editModal     = document.getElementById('edit-modal');
const editHwForm    = document.getElementById('edit-hw-form');
const cancelEdit    = document.getElementById('cancel-edit');
const toast         = document.getElementById('toast');

// ── Login ───────────────────────────────────────────────
loginBtn.addEventListener('click', doLogin);
usernameInput.addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });

function doLogin() {
  const name = usernameInput.value.trim();
  if (!name) { showToast('Bitte einen Benutzernamen eingeben.'); return; }
  currentUser = name;
  localStorage.setItem('hwUsername', name);
  loginScreen.classList.add('hidden');
  app.classList.remove('hidden');
  displayUser.textContent = name;
  loadView('new');
}

logoutBtn.addEventListener('click', () => {
  localStorage.removeItem('hwUsername');
  app.classList.add('hidden');
  loginScreen.classList.remove('hidden');
  usernameInput.value = '';
  currentUser = '';
});

// Beim Seitenaufruf gespeicherten Username laden
window.addEventListener('DOMContentLoaded', () => {
  const saved = localStorage.getItem('hwUsername');
  if (saved) {
    usernameInput.value = saved;
    currentUser = saved;
    loginScreen.classList.add('hidden');
    app.classList.remove('hidden');
    displayUser.textContent = saved;
    loadView('new');
  }
});

// ── Navigation ──────────────────────────────────────────
navBtns.forEach(btn => {
  btn.addEventListener('click', () => loadView(btn.dataset.view));
});

function loadView(viewName) {
  currentView = viewName;
  navBtns.forEach(b => b.classList.toggle('active', b.dataset.view === viewName));
  views.forEach(v => v.classList.toggle('hidden', v.id !== `view-${viewName}`));
  if (viewName === 'manage') loadManage();
  if (viewName === 'overdue') loadOverdue();
}

// ── Neue Hausaufgabe ────────────────────────────────────
newHwForm.addEventListener('submit', async e => {
  e.preventDefault();
  const data = {
    username:     currentUser,
    fach:         document.getElementById('fach').value.trim(),
    thema:        document.getElementById('thema').value.trim(),
    beschreibung: document.getElementById('beschreibung').value.trim(),
    faelligkeit:  document.getElementById('faelligkeit').value,
  };
  try {
    const res = await fetch('/api/homework', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(await res.text());
    newHwForm.reset();
    showToast('Hausaufgabe gespeichert! ✓');
  } catch (err) {
    showToast('Fehler beim Speichern: ' + err.message);
  }
});

// ── Verwalten ───────────────────────────────────────────
async function loadManage() {
  manageList.innerHTML = '<p class="empty-msg">Wird geladen…</p>';
  try {
    const res = await fetch(`/api/homework?username=${encodeURIComponent(currentUser)}`);
    const data = await res.json();
    renderList(manageList, data, true);
  } catch {
    manageList.innerHTML = '<p class="empty-msg">Fehler beim Laden.</p>';
  }
}

// ── Überfällig ──────────────────────────────────────────
async function loadOverdue() {
  overdueList.innerHTML = '<p class="empty-msg">Wird geladen…</p>';
  try {
    const res = await fetch(`/api/homework/overdue?username=${encodeURIComponent(currentUser)}`);
    const data = await res.json();
    renderList(overdueList, data, true);
  } catch {
    overdueList.innerHTML = '<p class="empty-msg">Fehler beim Laden.</p>';
  }
}

// ── Liste rendern ───────────────────────────────────────
function renderList(container, items, withActions) {
  if (!items.length) {
    container.innerHTML = '<p class="empty-msg">Keine Einträge vorhanden. 🎉</p>';
    return;
  }
  container.innerHTML = '';
  const today = new Date().toISOString().slice(0, 10);

  items.forEach(hw => {
    const isOverdue = hw.faelligkeit < today;
    const isToday   = hw.faelligkeit === today;

    const card = document.createElement('div');
    card.className = 'hw-card' + (isOverdue ? ' overdue' : isToday ? ' today' : '');

    const dueLabel = isOverdue
      ? `⚠️ Überfällig seit ${formatDate(hw.faelligkeit)}`
      : isToday
        ? `⏰ Fällig heute (${formatDate(hw.faelligkeit)})`
        : `📅 Fällig am ${formatDate(hw.faelligkeit)}`;

    card.innerHTML = `
      <div class="hw-info">
        <div class="hw-header">
          <span class="hw-fach">${escHtml(hw.fach)}</span>
          <span>–</span>
          <span class="hw-thema">${escHtml(hw.thema)}</span>
        </div>
        ${hw.beschreibung ? `<div class="hw-beschreibung">${escHtml(hw.beschreibung)}</div>` : ''}
        <div class="hw-due ${isOverdue ? 'overdue' : isToday ? 'today' : ''}">${dueLabel}</div>
      </div>
      ${withActions ? `
      <div class="hw-actions">
        <a class="btn-ics" href="/api/homework/${hw.id}/ics" download title="Kalendereintrag herunterladen">📅 ICS</a>
        <button class="btn-edit" data-id="${hw.id}">✏️ Bearbeiten</button>
        <button class="btn-delete" data-id="${hw.id}">🗑️ Löschen</button>
      </div>` : ''}
    `;

    if (withActions) {
      card.querySelector('.btn-edit').addEventListener('click', () => openEdit(hw));
      card.querySelector('.btn-delete').addEventListener('click', () => deleteHw(hw.id));
    }
    container.appendChild(card);
  });
}

// ── Bearbeiten ──────────────────────────────────────────
function openEdit(hw) {
  document.getElementById('edit-id').value          = hw.id;
  document.getElementById('edit-fach').value        = hw.fach;
  document.getElementById('edit-thema').value       = hw.thema;
  document.getElementById('edit-beschreibung').value = hw.beschreibung || '';
  document.getElementById('edit-faelligkeit').value = hw.faelligkeit;
  editModal.classList.remove('hidden');
}

cancelEdit.addEventListener('click', () => editModal.classList.add('hidden'));
editModal.addEventListener('click', e => { if (e.target === editModal) editModal.classList.add('hidden'); });

editHwForm.addEventListener('submit', async e => {
  e.preventDefault();
  const id = document.getElementById('edit-id').value;
  const data = {
    fach:         document.getElementById('edit-fach').value.trim(),
    thema:        document.getElementById('edit-thema').value.trim(),
    beschreibung: document.getElementById('edit-beschreibung').value.trim(),
    faelligkeit:  document.getElementById('edit-faelligkeit').value,
  };
  try {
    const res = await fetch(`/api/homework/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(await res.text());
    editModal.classList.add('hidden');
    showToast('Hausaufgabe aktualisiert. ✓');
    loadView(currentView);
  } catch (err) {
    showToast('Fehler: ' + err.message);
  }
});

// ── Löschen ─────────────────────────────────────────────
async function deleteHw(id) {
  if (!confirm('Hausaufgabe wirklich löschen?')) return;
  try {
    const res = await fetch(`/api/homework/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await res.text());
    showToast('Hausaufgabe gelöscht.');
    loadView(currentView);
  } catch (err) {
    showToast('Fehler: ' + err.message);
  }
}

// ── Hilfsfunktionen ─────────────────────────────────────
function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let toastTimer;
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('hidden'), 3000);
}
