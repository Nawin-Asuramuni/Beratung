// Testfassung ohne eigenen Server: spricht direkt mit Firebase.
// Kontakte werden hier weder gelesen noch angelegt, das übernimmt der Tracker.
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.3.1/firebase-app.js";
import { getFirestore, doc, getDoc, collection, writeBatch, getDocs, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.3.1/firebase-firestore.js";
const db = getFirestore(initializeApp({ apiKey: "AIzaSyBxiDftvsNOfElvrt8hhLaUA0HDoSyuK-g", authDomain: "tracking-74513.firebaseapp.com", projectId: "tracking-74513", appId: "1:621239887005:web:5b962abff5c9109a546074" }, 'buchung'));

const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fehler = (status, text) => Object.assign(new Error(text), { status });
let cfg = null;
const settings = async () => cfg ||= (await getDoc(doc(db, 'publicSettings', 'main'))).data() || {};
// „belegt“ enthält nur Uhrzeit und Dauer. Die Termine selbst (mit Namen) kann nur der Tracker lesen.
const slots = async (von, bis) => (await getDocs(query(collection(db, 'belegt'), where('datetime', '>=', iso(von)), where('datetime', '<=', iso(bis))))).docs.map(d => ({ id: d.id, ...d.data() }));

async function google(s, von, bis) {
  const out = [];
  for (const [id, key] of [[s.gcalId, s.gcalKey], [s.gcalId2, s.gcalKey2]]) {
    if (!id || !key) continue;
    try {
      const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}/events?key=${key}&timeMin=${encodeURIComponent(von.toISOString())}&timeMax=${encodeURIComponent(bis.toISOString())}&singleEvents=true&orderBy=startTime&maxResults=2500`);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      for (const e of (await r.json()).items || []) {
        const p = x => x?.dateTime ? new Date(x.dateTime) : x?.date ? new Date(x.date + 'T00:00') : null;
        const start = p(e.start), end = p(e.end);
        if (start) out.push({ id: e.id, start, end: end > start ? end : new Date(+start + 18e5), ort: e.location || '' });
      }
    } catch (e) { console.warn('Google-Kalender:', e.message); }
  }
  return out;
}
async function belegt(von, bis) {
  const a = (await slots(new Date(von - 864e5), bis)).map(s => { const start = new Date(s.datetime); return { start, end: new Date(+start + (Number(s.duration) || 30) * 6e4) }; });
  return [...a, ...await google(await settings(), von, bis)].filter(x => x.end > von && x.start < bis);
}

export async function belegteZeiten(tage) {
  const jetzt = new Date();
  return (await belegt(jetzt, new Date(+jetzt + tage * 864e5))).map(x => ({ datetime: iso(x.start), duration: Math.ceil((x.end - x.start) / 6e4) }));
}

export async function buchen(b) {
  try {
    const privat = b.art === 'privat', staff = b.art === 'mitarbeiter', s = await settings();
    if (b.email && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(b.email)) throw fehler(400, 'Bitte eine gültige E-Mail-Adresse angeben.');
    if (!b.datetime) throw fehler(400, 'Bitte einen Termin wählen.');
    const start = new Date(b.datetime), dauer = Number(b.dauer) || 60;
    if ((await belegt(start, new Date(+start + dauer * 6e4))).length) throw fehler(409, 'Dieser Termin wurde gerade vergeben. Bitte wähle eine andere Zeit.');
    const link = b.linkId ? (await getDoc(doc(db, 'bookingLinks', b.linkId))).data() : null;
    const name = `${b.vorname} ${b.nachname || ''}`.trim(), typ = b.apptType || b.thema || 'Erstgespräch';
    const label = { mandant: '[Online-Anfrage]', mitarbeiter: '[Mitarbeiter-Termin]', privat: '[Private Anfrage]', website: '[Website-Anfrage]' }[b.art];
    const farbe = privat ? '#c9a84c' : staff ? '#8b5cf6' : (s.apptTypes || []).find(t => t.name === typ)?.color || '#c9a84c';
    const m = b.mandant;
    const neu = doc(collection(db, 'callSlots')), stapel = writeBatch(db);
    stapel.set(doc(db, 'belegt', neu.id), { datetime: iso(start), duration: dauer });
    stapel.set(neu, {
      contactId: link?.contactId || null, datetime: iso(start), type: 'anfrage', status: 'anfrage', confirmedAt: null,
      apptType: typ, apptDuration: dauer, apptColor: farbe, isStaff: staff, privateBooking: privat, ...(privat ? { bookedBy: name } : {}),
      note: `${label} ${name}${b.notizen ? ' – ' + b.notizen : ''}`,
      vorname: b.vorname || '', nachname: b.nachname || '', telefon: b.telefon || '', email: b.email || '', ort: b.ort || '', thema: b.thema || typ, notizen: b.notizen || '',
      quelle: { website: 'Website-Anfrage', privat: 'Privates Buchungsformular' }[b.art] || 'Buchungslink',
      bookedViaLink: b.art !== 'website', linkId: b.linkId || null, staffMitarbeiterId: b.mitarbeiterId || null,
      ...(m ? { linkedMandantId: null, linkedMandantName: `${m.vorname} ${m.nachname}`.trim(), linkedMandantData: m, isThreeway: true } : {}),
      createdAt: serverTimestamp(),
    });
    await stapel.commit();
  } catch (e) { if (e.status) throw e; console.error(e); throw new Error('Das hat leider nicht geklappt. Bitte versuche es noch einmal.'); }
}

async function wochenplan(passwort) {
  if (!passwort) return null;
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('wochenplan:' + passwort));
  return (await getDoc(doc(db, 'wochenplan', [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('')))).data() || null;
}

let zugang = '';
try { zugang = localStorage.getItem('wpZugang') || ''; } catch {}
export async function api(pfad, daten) {
  if (pfad === '/einstellungen') { const { gcalKey, gcalKey2, ...rest } = await settings(); return rest; }
  if (pfad.startsWith('/link/')) {
    const l = await getDoc(doc(db, 'bookingLinks', decodeURIComponent(pfad.slice(6))));
    if (!l.exists()) throw fehler(404, 'Dieser Buchungslink ist nicht gültig.');
    return l.data();
  }
  // Wochenplan: liegt unter einem Namen, der sich nur aus dem Passwort berechnen lässt
  if (pfad === '/wochenplan/login') {
    if (!await wochenplan(daten.passwort)) throw fehler(401, 'Falsches Passwort. Bitte erneut versuchen.');
    zugang = daten.passwort; try { localStorage.setItem('wpZugang', zugang); } catch {}
    return {};
  }
  if (pfad === '/wochenplan') {
    const plan = await wochenplan(zugang);
    if (!plan) throw fehler(401, 'Bitte anmelden.');
    const von = new Date(Date.now() - 864e5), bis = new Date(Date.now() + 120 * 864e5), doppelt = new Set(plan.kalender || []);
    return { termine: [
      ...plan.termine.filter(t => t.datetime >= iso(von) && t.datetime <= iso(bis)),
      ...(await google(await settings(), von, bis)).filter(e => !doppelt.has(e.id)).map(e => ({ datetime: iso(e.start), dauer: Math.round((e.end - e.start) / 6e4), art: '', ort: e.ort, offen: false })),
    ] };
  }
  throw fehler(404, 'Nicht gefunden.');
}
