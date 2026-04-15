const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');

const app = express();
const PORT = 3000;

// Datenbank initialisieren
const db = new Database(path.join(__dirname, 'hausaufgaben.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS hausaufgaben (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    fach TEXT NOT NULL,
    thema TEXT NOT NULL,
    beschreibung TEXT,
    faelligkeit TEXT NOT NULL,
    erstellt_am TEXT NOT NULL DEFAULT (datetime('now'))
  )
`);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Alle Hausaufgaben eines Users abrufen
app.get('/api/homework', (req, res) => {
  const { username } = req.query;
  if (!username) return res.status(400).json({ error: 'Username fehlt' });
  const rows = db.prepare(
    'SELECT * FROM hausaufgaben WHERE username = ? ORDER BY faelligkeit ASC'
  ).all(username);
  res.json(rows);
});

// Überfällige Hausaufgaben eines Users
app.get('/api/homework/overdue', (req, res) => {
  const { username } = req.query;
  if (!username) return res.status(400).json({ error: 'Username fehlt' });
  const today = new Date().toISOString().slice(0, 10);
  const rows = db.prepare(
    'SELECT * FROM hausaufgaben WHERE username = ? AND faelligkeit <= ? ORDER BY faelligkeit ASC'
  ).all(username, today);
  res.json(rows);
});

// ICS-Datei für eine Hausaufgabe herunterladen
app.get('/api/homework/:id/ics', (req, res) => {
  const hw = db.prepare('SELECT * FROM hausaufgaben WHERE id = ?').get(req.params.id);
  if (!hw) return res.status(404).json({ error: 'Nicht gefunden' });

  const icsContent = generateICS(hw);
  const filename = `hausaufgabe_${hw.fach}_${hw.faelligkeit}.ics`
    .replace(/[^a-zA-Z0-9_\-\.]/g, '_');

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(icsContent);
});

// Neue Hausaufgabe erstellen
app.post('/api/homework', (req, res) => {
  const { username, fach, thema, beschreibung, faelligkeit } = req.body;
  if (!username || !fach || !thema || !faelligkeit) {
    return res.status(400).json({ error: 'Pflichtfelder fehlen' });
  }
  const stmt = db.prepare(
    'INSERT INTO hausaufgaben (username, fach, thema, beschreibung, faelligkeit) VALUES (?, ?, ?, ?, ?)'
  );
  const result = stmt.run(username, fach, thema, beschreibung || '', faelligkeit);
  const newHw = db.prepare('SELECT * FROM hausaufgaben WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(newHw);
});

// Hausaufgabe bearbeiten
app.put('/api/homework/:id', (req, res) => {
  const { fach, thema, beschreibung, faelligkeit } = req.body;
  if (!fach || !thema || !faelligkeit) {
    return res.status(400).json({ error: 'Pflichtfelder fehlen' });
  }
  db.prepare(
    'UPDATE hausaufgaben SET fach = ?, thema = ?, beschreibung = ?, faelligkeit = ? WHERE id = ?'
  ).run(fach, thema, beschreibung || '', faelligkeit, req.params.id);
  const updated = db.prepare('SELECT * FROM hausaufgaben WHERE id = ?').get(req.params.id);
  if (!updated) return res.status(404).json({ error: 'Nicht gefunden' });
  res.json(updated);
});

// Hausaufgabe löschen
app.delete('/api/homework/:id', (req, res) => {
  const result = db.prepare('DELETE FROM hausaufgaben WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Nicht gefunden' });
  res.json({ success: true });
});

// ICS-Datei generieren (Termin am Vortag um 15 Uhr, 1 Stunde)
function generateICS(hw) {
  const pad = n => String(n).padStart(2, '0');

  const dueDate = new Date(hw.faelligkeit + 'T00:00:00');
  const reminderDate = new Date(dueDate);
  reminderDate.setDate(reminderDate.getDate() - 1);

  const fmt = (d, h, m) =>
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(h)}${pad(m)}00`;

  const dtStart = fmt(reminderDate, 15, 0);
  const dtEnd   = fmt(reminderDate, 16, 0);
  const now     = new Date();
  const dtstamp = fmt(now, now.getHours(), now.getMinutes()) + 'Z';
  const uid     = `${Date.now()}-${hw.id}@hausaufgabenheft`;

  const desc = (hw.beschreibung || '').replace(/\n/g, '\\n').replace(/,/g, '\\,');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hausaufgabenheft//Node.js//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:Hausaufgabe: ${hw.fach} – ${hw.thema}`,
    `DESCRIPTION:${desc}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
}

app.listen(PORT, () => {
  console.log(`Server läuft auf Port ${PORT}`);
});
