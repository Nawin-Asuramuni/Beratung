// Anfrageformular: als Fenster in drei Schritten und als Abschnitt „Kontakt“ auf der Seite.
import { api, buchen, belegteZeiten } from './api.js?v=2';

const TELEFON = '+49 1520 2333694';
const THEMEN = [['Strategischer Vermögensaufbau', 'Vermögen aufbauen'], ['Kostenoptimierung', 'Kosten senken'], ['Staatliche Förderungen', 'Förderungen nutzen'], ['Immobilien', 'Immobilie'], ['Altersvorsorge', 'Altersvorsorge'], ['Steuerkonzept', 'Steuerkonzept'], ['Unternehmensberatung Firma', 'Mein Unternehmen'], ['Sonstiges', 'Etwas anderes']];
const TAGE = 90, zwei = n => String(n).padStart(2, '0');
const tagKey = d => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
const min = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

// ── Freie Zeiten ──────────────────────────────────────────────
let laden = null;
function freieZeiten(neu) {
  if (neu) laden = null;
  return laden ||= Promise.all([api('/einstellungen'), belegteZeiten(TAGE)]).then(([s, belegt]) => {
    const dauer = Number(s.erstterminDuration) || 30, zu = new Set(s.blockedDates || []);
    const voll = belegt.map(b => { const a = +new Date(b.datetime); return [a, a + (b.duration || 30) * 6e4]; });
    return { dauer, am(d) {
      const c = (s.dayConfigs || {})[d.getDay()];
      if (!c?.enabled || zu.has(tagKey(d)) || +d > Date.now() + (TAGE - 1) * 864e5) return [];
      const ende = min(c.end), pv = c.breakStart && c.breakEnd ? min(c.breakStart) : Infinity, pb = c.breakStart && c.breakEnd ? min(c.breakEnd) : -Infinity, aus = [];
      for (let t = min(c.start); t + dauer <= ende; t += 30) {
        if (t < pb && t + dauer > pv) continue;                          // darf nicht in die Pause ragen
        const a = +new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(t / 60), t % 60), b = a + dauer * 6e4;
        if (a > Date.now() && !voll.some(([x, y]) => a < y && b > x)) aus.push(`${zwei(Math.floor(t / 60))}:${zwei(t % 60)}`);
      }
      return aus;
    } };
  }).catch(e => { laden = null; throw e; });
}

const el = (tag, attr = {}, ...k) => { const e = document.createElement(tag); for (const [n, v] of Object.entries(attr)) n.startsWith('on') ? e.addEventListener(n.slice(2), v) : v != null && e.setAttribute(n, v); e.append(...k.filter(x => x != null)); return e; };
let nummer = 0;

function kalender(aendern) {
  const huelle = el('div'), wahl = { tag: null, zeit: null, monat: null };
  let zeiten;
  const melden = () => aendern(wahl.tag && wahl.zeit ? `${tagKey(wahl.tag)}T${wahl.zeit}` : '');
  async function starten(neu) {
    huelle.replaceChildren(el('p', { class: 'af-lade' }, 'Freie Zeiten werden geladen …'));
    try { zeiten = await freieZeiten(neu); } catch {
      const p = el('p', { class: 'af-lade' }, 'Die freien Zeiten lassen sich gerade nicht laden. ', el('button', { type: 'button', onclick: () => starten(true) }, 'Noch einmal versuchen'), ' oder rufen Sie an: ', el('a', { href: 'tel:' + TELEFON.replace(/\s/g, '') }, TELEFON));
      huelle.replaceChildren(p); return;
    }
    if (wahl.tag && !zeiten.am(wahl.tag).includes(wahl.zeit)) { wahl.tag = wahl.zeit = null; melden(); }
    if (!wahl.monat) { const h = new Date(); let d = new Date(h.getFullYear(), h.getMonth(), h.getDate()); for (let i = 0; i < TAGE && !zeiten.am(d).length; i++) d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); if (!zeiten.am(d).length) d = h; wahl.monat = new Date(d.getFullYear(), d.getMonth(), 1); }
    zeichnen();
  }
  function zeichnen(fokus) {
    const m = wahl.monat, heute = new Date(), erster = new Date(heute.getFullYear(), heute.getMonth(), 1), letzter = new Date(Date.now() + TAGE * 864e5);
    const wechsel = n => { wahl.monat = new Date(m.getFullYear(), m.getMonth() + n, 1); zeichnen(n < 0 ? '.af-monat button' : '.af-monat button:last-child'); };
    const zurueck = el('button', { type: 'button', 'aria-label': 'Voriger Monat', onclick: () => wechsel(-1) }, '‹'), vor = el('button', { type: 'button', 'aria-label': 'Nächster Monat', onclick: () => wechsel(1) }, '›');
    zurueck.disabled = m <= erster; vor.disabled = new Date(m.getFullYear(), m.getMonth() + 1, 1) > letzter;
    const tage = el('div', { class: 'af-tage' }, ...['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(t => el('span', { 'aria-hidden': 'true' }, t)), ...Array.from({ length: (m.getDay() + 6) % 7 }, () => el('span')));
    for (let i = 1, n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(); i <= n; i++) {
      const d = new Date(m.getFullYear(), m.getMonth(), i), b = el('button', { type: 'button', 'aria-label': d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), 'aria-pressed': +wahl.tag === +d, onclick: () => { wahl.tag = d; wahl.zeit = null; melden(); zeichnen('.af-zeiten button'); huelle.querySelector('.af-zeiten')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }, String(i));
      b.disabled = !zeiten.am(d).length; tage.append(b);
    }
    const teile = [el('div', { class: 'af-monat' }, zurueck, el('b', { 'aria-live': 'polite' }, m.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })), vor), tage];
    if (wahl.tag) teile.push(el('div', { class: 'af-zeiten' }, el('p', {}, wahl.tag.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })), el('div', {}, ...zeiten.am(wahl.tag).map(z => el('button', { type: 'button', 'aria-pressed': wahl.zeit === z, onclick: () => { wahl.zeit = z; melden(); zeichnen('.af-zeiten [aria-pressed=true]'); } }, z)))));
    huelle.replaceChildren(...teile);
    if (fokus) huelle.querySelector(fokus)?.focus({ preventScroll: true });
  }
  return { huelle, starten, leeren() { wahl.tag = wahl.zeit = null; melden(); if (zeiten) zeichnen(); }, dauer: () => zeiten?.dauer || 30 };
}

function formular({ schritte, fertig, zusatz }) {
  const nr = ++nummer, form = el('form', { novalidate: '' });
  let termin = '', schritt = 0;
  const themenFehler = el('span', { class: 'af-fehler', role: 'alert' }), terminFehler = el('span', { class: 'af-fehler', role: 'alert' }), okFehler = el('span', { class: 'af-fehler', role: 'alert' });
  const feld = (name, titel, attr, klein) => { const i = name === 'notizen' ? el('textarea', { name, ...attr }) : el('input', { name, ...attr }), f = el('span', { class: 'af-fehler', id: `af${nr}-${name}`, role: 'alert' }); i.setAttribute('aria-describedby', f.id); const l = el('label', { class: 'af-feld' }, el('span', {}, titel, klein ? el('small', {}, ' ' + klein) : null), i, f); i.addEventListener('input', () => { f.textContent = ''; l.classList.remove('falsch'); }); return l; };
  const chips = el('div', { class: 'af-chips' }, ...THEMEN.map(([wert, text]) => el('label', {}, el('input', { type: 'radio', name: 'thema', value: wert, onchange: () => { themenFehler.textContent = ''; } }), text)));
  const gewaehlt = el('p', { class: 'af-gewaehlt' }), meldung = el('div', { class: 'af-meldung', role: 'alert' });
  const kal = kalender(t => { termin = t; if (t) terminFehler.textContent = ''; gewaehlt.textContent = t ? `Ihr Wunschtermin: ${new Date(t).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}, ${t.slice(11)} Uhr` : ''; });
  const ok = el('input', { type: 'checkbox', name: 'ok', onchange: () => { okFehler.textContent = ''; } });
  const teile = [
    el('fieldset', {}, el('legend', {}, 'Worum geht es Ihnen?'), chips, themenFehler, el('div', { style: 'height:1.1rem' }), feld('notizen', 'Möchten Sie mir vorab etwas mitgeben?', { rows: 3, maxlength: 2000 }, '(freiwillig)')),
    el('fieldset', {}, el('legend', {}, 'Wann passt es Ihnen?'), kal.huelle, terminFehler),
    el('fieldset', {}, el('legend', {}, 'Wie erreiche ich Sie?'), gewaehlt, el('div', { class: 'af-zeile' }, feld('vorname', 'Vorname', { autocomplete: 'given-name', maxlength: 80 }), feld('nachname', 'Nachname', { autocomplete: 'family-name', maxlength: 80 }), feld('telefon', 'Telefon', { type: 'tel', autocomplete: 'tel', maxlength: 40 }), feld('email', 'E-Mail', { type: 'email', autocomplete: 'email', maxlength: 120 })), feld('ort', 'Wohnort', { autocomplete: 'address-level2', maxlength: 120 }, '(freiwillig)'),
      el('label', { class: 'af-ok' }, ok, el('span', {}, 'Ich habe die ', el('a', { href: 'datenschutz.html', target: '_blank', rel: 'noopener' }, 'Datenschutzerklärung'), ' gelesen und bin einverstanden, dass meine Angaben zur Bearbeitung der Anfrage verarbeitet werden.')), okFehler, meldung),
  ];
  const weiter = el('button', { type: 'submit', class: 'af-haupt' }), zurueck = el('button', { type: 'button', class: 'af-zurueck', onclick: () => geheZu(schritt - 1) }, 'Zurück');
  const fuss = el('div', { class: 'af-fuss' }, schritte ? zurueck : null, weiter), inhalt = el('div', { class: 'af-inhalt' }, ...teile);
  form.append(...(schritte ? [inhalt] : teile), fuss);
  const leiste = schritte && el('div', { class: 'af-leiste', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'));

  const pruefen = [
    () => { if (form.elements.thema.value) return true; themenFehler.textContent = 'Bitte wählen Sie ein Thema aus.'; return false; },
    () => { if (termin) return true; terminFehler.textContent = 'Bitte wählen Sie einen Tag und eine Uhrzeit.'; return false; },
    () => {
      const w = n => form.elements[n].value.trim(), ziffern = w('telefon').replace(/\D/g, ''); let gut = true;
      const falsch = (n, t) => { const l = form.elements[n].closest('label'); l.classList.add('falsch'); l.querySelector('.af-fehler').textContent = t; if (gut) form.elements[n].focus(); gut = false; };
      if (!w('vorname')) falsch('vorname', 'Bitte geben Sie Ihren Vornamen an.');
      if (!w('nachname')) falsch('nachname', 'Bitte geben Sie Ihren Nachnamen an.');
      if (ziffern.length < 7 || ziffern.length > 15) falsch('telefon', 'Bitte geben Sie eine gültige Telefonnummer an.');
      if (!/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(w('email'))) falsch('email', 'Bitte geben Sie eine gültige E-Mail-Adresse an.');
      if (!ok.checked) { okFehler.textContent = 'Bitte stimmen Sie zu, damit ich Ihre Anfrage bearbeiten darf.'; if (gut) ok.focus(); gut = false; }
      return gut;
    },
  ];
  function geheZu(n, still) {
    schritt = Math.max(0, n);
    if (schritte) { teile.forEach((t, i) => { t.hidden = i !== schritt; }); [...leiste.children].forEach((i, k) => i.classList.toggle('an', k <= schritt)); zurueck.style.visibility = schritt ? '' : 'hidden'; inhalt.scrollTop = 0; if (!still) teile[schritt].querySelector('input:checked,input,button:enabled')?.focus({ preventScroll: true }); }
    weiter.textContent = schritte && schritt < 2 ? 'Weiter' : 'Anfrage absenden';
  }
  form.addEventListener('submit', async e => {
    e.preventDefault(); meldung.textContent = '';
    if (schritte && schritt < 2) { if (pruefen[schritt]()) geheZu(schritt + 1); return; }
    const erg = pruefen.map(p => p()); if (erg.includes(false)) { form.querySelector('.af-fehler:not(:empty)')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    const w = n => form.elements[n].value.trim();
    weiter.disabled = true; weiter.textContent = 'Wird gesendet …';
    try {
      const wann = termin;
      await buchen({ art: 'website', vorname: w('vorname'), nachname: w('nachname'), telefon: w('telefon'), email: w('email'), ort: w('ort'), thema: form.elements.thema.value, notizen: [zusatz?.(), w('notizen')].filter(Boolean).join(': '), datetime: wann, dauer: kal.dauer() });
      laden = null; form.reset(); kal.leeren(); geheZu(0, true); fertig(wann);
    } catch (f) {
      if (f.status === 409) { kal.leeren(); await kal.starten(true); geheZu(1, true); terminFehler.textContent = 'Dieser Termin wurde gerade vergeben. Bitte wählen Sie eine andere Zeit.'; }
      else meldung.textContent = f.status === 400 ? 'Bitte prüfen Sie Ihre Angaben: ' + f.message : `Das hat leider nicht geklappt. Bitte versuchen Sie es noch einmal oder rufen Sie an: ${TELEFON}`;
    } finally { weiter.disabled = false; geheZu(schritt, true); }
  });
  geheZu(0, true);
  return { form, leiste, start: () => kal.starten(), thema(t) { const r = [...form.elements.thema].find(x => x.value === t); if (r) r.checked = true; } };
}

function danke(wann, text, tun) {
  const d = el('div', { class: 'af-fertig' }); d.innerHTML = '<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><circle cx="32" cy="32" r="31" fill="#f6ecd6"/><path d="M20 33l8 8 16-17" stroke="#8a6a1f" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  d.append(el('h3', { tabindex: '-1' }, 'Vielen Dank für Ihre Anfrage'), el('p', {}, `Ihr Wunschtermin am ${new Date(wann).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })} um ${wann.slice(11)} Uhr ist vorgemerkt. Ich melde mich bei Ihnen und bestätige ihn persönlich.`), el('button', { type: 'button', class: 'af-haupt', onclick: tun }, text));
  return d;
}

// ── Fenster „Kostenlose Analyse“ ──────────────────────────────
const fenster = el('dialog', { class: 'af af-fenster', 'aria-labelledby': 'af-titel' });
const zu = el('button', { type: 'button', class: 'af-zu', 'aria-label': 'Fenster schließen', onclick: () => fenster.close() }, '✕');
const kopf = el('div', { class: 'af-kopf' }, el('h2', { id: 'af-titel' }, 'Ihre kostenlose Analyse', el('p', {}, 'Drei kurze Schritte, unverbindlich.')), zu);
const imFenster = formular({ schritte: true, zusatz: () => herkunft, fertig: wann => { const d = danke(wann, 'Schließen', () => fenster.close()); imFenster.leiste.hidden = imFenster.form.hidden = true; imFenster.form.style.display = imFenster.leiste.style.display = 'none'; kopf.querySelector('p').hidden = true; fenster.append(d); d.querySelector('h3').focus(); } });
fenster.append(kopf, imFenster.leiste, imFenster.form); document.body.append(fenster);
fenster.addEventListener('click', e => { if (e.target === fenster) { const r = fenster.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) fenster.close(); } });
fenster.addEventListener('close', () => { document.documentElement.style.overflow = ''; });
let herkunft = '';   // z. B. aus welcher Präsentation die Anfrage kommt, steht im Tracker vor der Nachricht
window.analyseOeffnen = (thema, von = '') => {
  herkunft = von;
  fenster.querySelector('.af-fertig')?.remove(); imFenster.form.style.display = imFenster.leiste.style.display = ''; imFenster.leiste.hidden = imFenster.form.hidden = false; kopf.querySelector('p').hidden = false;
  if (thema) imFenster.thema(thema);
  document.documentElement.style.overflow = 'hidden'; fenster.showModal(); imFenster.start();
};
document.querySelectorAll('[data-analyse]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); window.analyseOeffnen(a.dataset.analyse); }));

// ── Abschnitt „Kontakt“: lädt die Zeiten erst, wenn er in Sicht kommt ──
const platz = document.getElementById('anfrage-abschnitt');
if (platz) {
  const f = formular({ fertig: wann => { const d = danke(wann, 'Weitere Anfrage stellen', () => { platz.replaceChildren(f.form); f.start(); }); platz.replaceChildren(d); d.querySelector('h3').focus(); d.scrollIntoView({ block: 'center' }); } });
  platz.append(f.form);
  new IntersectionObserver((e, o) => { if (e.some(x => x.isIntersecting)) { o.disconnect(); f.start(); } }, { rootMargin: '600px' }).observe(platz);
}
