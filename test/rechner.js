// Rechner der Website: rechnen bei jeder Eingabe, ohne Knopf.
(() => {
  const euro = (n, k = 0) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: k, minimumFractionDigits: k }).format(Math.abs(n) < .5 && !k ? 0 : n);
  const zahl = (n, k = 0) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: k }).format(n);
  const kurz = n => n >= 1e6 ? zahl(n / 1e6, 1) + ' Mio.' : n >= 1e4 ? zahl(n / 1e3) + ' Tsd.' : zahl(n);
  const lies = t => { t = String(t).replace(/[^\d.,-]/g, ''); return parseFloat(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t) || 0; };
  const jahre = n => n === 1 ? '1 Jahr' : `${n} Jahre`;
  const BLAU = '#6f9fe0', GOLD = '#b8892f';
  const el = (tag, attr = {}, ...kinder) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attr)) k === 'html' ? e.innerHTML = v : k.startsWith('on') ? e.addEventListener(k.slice(2), v) : v != null && e.setAttribute(k, v); e.append(...kinder.filter(x => x != null)); return e; };

  // ── Rechenkerne (einzeln prüfbar) ───────────────────────────
  const kern = {
    // Rendite ist der effektive Jahreswert, daher die zwölfte Wurzel statt eines Zwölftels
    sparen(start, rate, j, p) {
      const m = Math.pow(1 + p / 100, 1 / 12) - 1, reihe = []; let w = start;
      for (let i = 1; i <= j * 12; i++) { w = w * (1 + m) + rate; if (i % 12 === 0) reihe.push({ jahr: i / 12, a: start + rate * i, b: Math.max(0, w - start - rate * i) }); }
      return { ende: w, eingezahlt: start + rate * 12 * j, reihe };
    },
    rate(summe, p, monate) { const m = p / 1200; return !summe ? 0 : m ? summe * m / (1 - Math.pow(1 + m, -monate)) : summe / monate; },
    // Tilgungsplan bis null; die letzte Rate ist nur noch so hoch wie der Rest
    plan(summe, p, rate, max = 1200) {
      const m = p / 1200; let rest = summe, zins = 0, n = 0, z = 0, t = 0; const reihe = [];
      if (summe > 0 && rate <= summe * m + .005) return null;
      while (rest > .005 && n < max) { const zi = rest * m, ti = Math.min(rest, rate - zi); rest -= ti; zins += zi; z += zi; t += ti; n++; if (n % 12 === 0 || rest <= .005) { reihe.push({ jahr: Math.ceil(n / 12), a: t, b: z, rest: Math.max(0, rest) }); z = t = 0; } }
      return rest > .005 ? null : { monate: n, zinsen: zins, gesamt: summe + zins, reihe };
    },
    kaufkraft: (b, p, j) => b / Math.pow(1 + p / 100, j),
  };
  window.rechnerKern = kern;

  // ── Säulenbild ──────────────────────────────────────────────
  function schritt(max) { const r = max / 3, p = Math.pow(10, Math.floor(Math.log10(r || 1))); return [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= r); }
  function saeulen(ziel, reihe, namen, titel) {
    const zeichne = () => {
      const B = ziel.clientWidth; if (!B || !reihe.length) return;
      const H = 210, L = 58, U = 24, O = 8, max = Math.max(...reihe.map(r => r.a + (r.b || 0)), 1), s = schritt(max), top = Math.ceil(max / s) * s;
      const y = v => O + (H - O - U) * (1 - v / top), band = (B - L) / reihe.length, w = Math.max(2, Math.min(24, band - 2));
      let h = `<svg height="${H}" viewBox="0 0 ${B} ${H}" role="img" aria-label="${titel}">`;
      for (let v = 0; v <= top + 1e-6; v += s) h += `<line x1="${L}" x2="${B}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(255,255,255,${v ? .1 : .3})"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${kurz(v)}</text>`;
      const kappe = (x, v0, v1, f, rund) => { const yo = y(v1), hh = y(v0) - yo; if (hh < .4) return ''; const r = rund ? Math.min(4, w / 2, hh) : 0; return `<path class="b" fill="${f}" d="M${x},${yo + hh}V${yo + r}Q${x},${yo} ${x + r},${yo}H${x + w - r}Q${x + w},${yo} ${x + w},${yo + r}V${yo + hh}Z"/>`; };
      reihe.forEach((r, i) => {
        const x = L + band * i + (band - w) / 2, luecke = r.b && (H - O - U) * r.a / top > 3 ? 2 / (H - O - U) * top : 0;
        h += `<g class="sp" data-i="${i}">${kappe(x, 0, r.a, BLAU, !r.b)}${r.b ? kappe(x, Math.min(r.a + luecke, r.a + r.b), r.a + r.b, GOLD, true) : ''}<rect x="${L + band * i}" y="0" width="${band}" height="${H}" fill="transparent"/></g>`;
      });
      const marken = [...new Set([0, Math.floor((reihe.length - 1) / 2), reihe.length - 1])];
      marken.forEach(i => { const x = L + band * (i + .5); h += `<text x="${Math.min(x, B - 22)}" y="${H - 4}" text-anchor="middle">${reihe.length > 1 && i === 0 ? 'Jahr ' : ''}${reihe[i].jahr}</text>`; });
      ziel.innerHTML = h + '</svg>';
      const tipp = el('div', { class: 'rx-tipp', hidden: '' }); ziel.append(tipp);
      const an = g => { const i = +g.dataset.i, r = reihe[i]; tipp.innerHTML = `<b>Jahr ${r.jahr}</b><br>${namen.map((n, k) => `${n}: ${euro(k ? r.b : r.a)}`).join('<br>')}${r.rest != null ? `<br>Restschuld: ${euro(r.rest)}` : ''}`; tipp.hidden = false; const halb = tipp.offsetWidth / 2; tipp.style.left = Math.max(halb, Math.min(B - halb, L + band * (i + .5))) + 'px'; tipp.style.top = Math.max(tipp.offsetHeight - 40, y(r.a + (r.b || 0)) - 8) + 'px'; };
      ziel.querySelectorAll('.sp').forEach(g => { g.addEventListener('pointerenter', () => an(g)); g.addEventListener('pointerdown', () => an(g)); });
      ziel.querySelector('svg').addEventListener('pointerleave', () => { tipp.hidden = true; });
    };
    ziel._neu = zeichne; zeichne();
    if (!ziel._ro) { ziel._ro = new ResizeObserver(() => { if (ziel.clientWidth !== ziel._b) { ziel._b = ziel.clientWidth; ziel._neu(); } }); ziel._ro.observe(ziel); }
  }
  const tabelle = (reihe, namen) => `<details class="rx-tab"><summary>Alle Jahre als Tabelle</summary><div><table><thead><tr><th>Jahr</th>${namen.map(n => `<th>${n}</th>`).join('')}${reihe[0]?.rest != null ? '<th>Restschuld</th>' : ''}</tr></thead><tbody>${reihe.map(r => `<tr><td>${r.jahr}</td><td>${euro(r.a)}</td>${namen[1] ? `<td>${euro(r.b)}</td>` : ''}${r.rest != null ? `<td>${euro(r.rest)}</td>` : ''}</tr>`).join('')}</tbody></table></div></details>`;

  // ── Wofür das Endvermögen reichen könnte ────────────────────
  const STUFEN = [[500, '👞', 'ein Paar gute Schuhe'], [1500, '📱', 'ein neues Smartphone'], [3000, '✈️', 'eine Fernreise'], [9000, '⌚', 'eine hochwertige Uhr'], [15000, '🛵', 'ein neuer Roller'], [50000, '🚗', 'ein solides Auto'], [90000, '🚐', 'ein geräumiger Van'], [150000, '🚙', 'ein Auto der Oberklasse'], [250000, '🏎️', 'ein Sportwagen'], [400000, '🏠', 'ein Eigenheim'], [1e6, '🏡', 'eine Villa'], [2e6, '🏰', 'ein herrschaftliches Anwesen'], [5e6, '🛥️', 'eine Yacht'], [25e6, '🏝️', 'eine private Insel'], [Infinity, '🚀', 'ein Platz im Weltraum']];
  const HAUS = {
    Apartment: '<rect x="35" y="14" width="70" height="66" fill="#23396b"/><g fill="#f0dfb0"><rect x="45" y="24" width="12" height="13"/><rect x="64" y="24" width="12" height="13" opacity=".5"/><rect x="83" y="24" width="12" height="13"/><rect x="45" y="46" width="12" height="13" opacity=".5"/><rect x="83" y="46" width="12" height="13" opacity=".5"/></g><rect x="63" y="56" width="14" height="24" fill="#b8923a"/>',
    Reihenhaus: '<path d="M22 40 70 12l48 28z" fill="#b8923a"/><rect x="30" y="40" width="80" height="40" fill="#23396b"/><g fill="#f0dfb0"><rect x="40" y="50" width="14" height="13"/><rect x="86" y="50" width="14" height="13"/></g><rect x="63" y="54" width="14" height="26" fill="#0b1730"/>',
    Einfamilienhaus: '<rect x="98" y="16" width="9" height="20" fill="#8a6a23"/><path d="M10 42 70 8l60 34z" fill="#b8923a"/><rect x="20" y="42" width="100" height="38" fill="#23396b"/><g fill="#f0dfb0"><rect x="30" y="50" width="20" height="15"/><rect x="90" y="50" width="20" height="15"/></g><rect x="61" y="52" width="18" height="28" fill="#0b1730"/>',
    Villa: '<path d="M4 44 48 18l44 26z" fill="#b8923a"/><rect x="10" y="44" width="78" height="36" fill="#23396b"/><rect x="82" y="22" width="50" height="58" fill="#2d4780"/><g fill="#f0dfb0"><rect x="18" y="52" width="14" height="13"/><rect x="38" y="52" width="14" height="13"/><rect x="91" y="32" width="13" height="13"/><rect x="111" y="32" width="13" height="13" opacity=".5"/><rect x="91" y="54" width="13" height="13" opacity=".5"/><rect x="111" y="54" width="13" height="13"/></g><rect x="63" y="54" width="14" height="26" fill="#0b1730"/>',
  };

  // ── Aufbau der fünf Rechner ─────────────────────────────────
  const R = {
    rendite: { reiter: 'Rendite', titel: 'Was wird aus Ihrem Geld?', text: 'Sehen Sie, wie ein Startbetrag und eine monatliche Sparrate über die Jahre wachsen.', thema: 'Strategischer Vermögensaufbau',
      felder: [['start', 'Startbetrag', 0, 0, 1e7, '€', 100000, 500], ['monat', 'Monatliche Sparrate', 200, 0, 1e5, '€', 2000, 25], ['jahre', 'Anlagezeitraum', 20, 1, 60, 'Jahre', 50, 1], ['p', 'Rendite pro Jahr', 7, 0, 30, '%', 12, .1, [[4, '4 % konservativ'], [7, '7 % ausgewogen'], [10, '10 % Wachstum']]]],
      rechne(w) {
        const e = kern.sparen(w.start, w.monat, w.jahre, w.p), s = STUFEN.find(x => e.ende < x[0]);
        return { haupt: [`Endvermögen nach ${w.jahre === 1 ? '1 Jahr' : w.jahre + ' Jahren'}`, e.ende], werte: [['Selbst eingezahlt', e.eingezahlt, BLAU], ['Wertzuwachs', e.ende - e.eingezahlt, GOLD]], reihe: e.reihe, namen: ['Eingezahlt', 'Wertzuwachs'],
          notiz: `Bei 2 % Inflation im Jahr entspricht das heute etwa <strong>${euro(kern.kaufkraft(e.ende, 2, w.jahre))}</strong>.`, extra: e.ende > 0 ? `<span class="zeichen">${s[1]}</span><span>Das wäre etwa ${s[2]}.</span>` : '',
          klein: 'Angenommen ist eine gleichbleibende Rendite. Tatsächlich schwanken Kapitalanlagen, auch Verluste sind möglich. Steuern und Kosten sind nicht berücksichtigt.' };
      } },
    kredit: { reiter: 'Kredit', titel: 'Was kostet Ihr Kredit?', text: 'Legen Sie die Rate fest und erfahren Sie die Laufzeit, oder umgekehrt.', thema: 'Kostenoptimierung', modus: [['rate', 'Rate festlegen'], ['zeit', 'Laufzeit festlegen']],
      felder: [['summe', 'Kreditsumme', 20000, 100, 1e7, '€', 100000, 500], ['rate', 'Monatliche Rate', 400, 1, 1e6, '€', 3000, 10, null, 'rate'], ['jahre', 'Laufzeit', 5, 1, 40, 'Jahre', 20, 1, null, 'zeit'], ['p', 'Zinssatz pro Jahr', 5, 0, 30, '%', 15, .1]],
      rechne(w, modus) {
        const rate = modus === 'rate' ? w.rate : kern.rate(w.summe, w.p, w.jahre * 12), plan = kern.plan(w.summe, w.p, rate), j = plan && Math.floor(plan.monate / 12), m = plan && plan.monate % 12;
        const klein = 'Beispielrechnung mit festem Zinssatz über die ganze Laufzeit, ohne Gebühren. Ihr persönliches Angebot kann abweichen.';
        if (!plan) return { haupt: ['Diese Rate reicht nicht aus', 'Zu niedrig'], minus: true, werte: [], notiz: `Allein die Zinsen betragen im ersten Monat ${euro(w.summe * w.p / 1200, 2)}. Die Rate muss deutlich darüber liegen, damit die Schuld sinkt.`, klein };
        return { haupt: modus === 'rate' ? ['Abbezahlt nach', [j && jahre(j), m && (m === 1 ? '1 Monat' : `${m} Monaten`)].filter(Boolean).join(' und ').replace(/Jahre\b/, 'Jahren')] : ['Monatliche Rate', rate, 2], werte: [['Kreditsumme', w.summe, BLAU], ['Zinsen insgesamt', plan.zinsen, GOLD], ['Sie zahlen zurück', plan.gesamt]], reihe: plan.reihe, namen: ['Tilgung', 'Zinsen'], klein };
      } },
    immobilien: { reiter: 'Immobilie', titel: 'Welche Rate passt zu Ihrem Zuhause?', text: 'Mit Kaufnebenkosten, damit am Ende nichts fehlt.', thema: 'Immobilien',
      felder: [['preis', 'Kaufpreis', 350000, 10000, 1e8, '€', 1500000, 5000], ['neben', 'Kaufnebenkosten', 10, 0, 20, '%', 16, .5], ['eigen', 'Eigenkapital', 70000, 0, 1e8, '€', 750000, 5000], ['p', 'Zinssatz pro Jahr', 3.5, 0, 15, '%', 8, .1], ['jahre', 'Laufzeit bis zur letzten Rate', 25, 5, 40, 'Jahre', 40, 1]],
      rechne(w) {
        const neben = w.preis * w.neben / 100, summe = Math.max(0, w.preis + neben - w.eigen), rate = kern.rate(summe, w.p, w.jahre * 12), plan = summe ? kern.plan(summe, w.p, rate + 1e-6) : { zinsen: 0, reihe: [] };
        const typ = w.preis < 2e5 ? 'Apartment' : w.preis < 4e5 ? 'Reihenhaus' : w.preis < 7e5 ? 'Einfamilienhaus' : 'Villa';
        const notiz = !summe ? 'Ihr Eigenkapital deckt Kaufpreis und Nebenkosten. Sie brauchen kein Darlehen.' : w.eigen < neben ? `Ihr Eigenkapital deckt die Nebenkosten von ${euro(neben)} nicht ganz. Viele Banken erwarten, dass zumindest diese selbst bezahlt werden.` : `In der Rate steckt anfangs eine Tilgung von <strong>${zahl((rate * 12 / summe - w.p / 100) * 100, 1)} %</strong> im Jahr.`;
        return { haupt: ['Monatliche Rate', rate], werte: [['Darlehen', summe, BLAU], ['Zinsen insgesamt', plan.zinsen, GOLD], ['Nebenkosten', neben]], reihe: plan.reihe, namen: ['Tilgung', 'Zinsen'], notiz, extra: `<svg viewBox="0 0 140 82" aria-hidden="true">${HAUS[typ]}</svg><span>Preislich etwa: ${typ}</span>`,
          klein: 'Nebenkosten sind Grunderwerbsteuer, Notar, Grundbuch und gegebenenfalls Makler. Gerechnet wird mit gleichbleibendem Zins über die ganze Laufzeit, meist ist er nur 10 bis 15 Jahre fest.' };
      } },
    haushalt: { reiter: 'Haushaltsbudget', titel: 'Was bleibt im Monat übrig?', text: 'Tragen Sie Einkommen und Ausgaben ein. So sehen Sie Ihren Spielraum zum Sparen.', thema: 'Kostenoptimierung',
      felder: [['ein', 'Nettoeinkommen', 3000, 0, 1e6, '€'], ['miete', 'Wohnen', 800, 0, 1e6, '€'], ['essen', 'Lebensmittel', 400, 0, 1e6, '€'], ['auto', 'Auto und Verkehr', 300, 0, 1e6, '€'], ['vers', 'Versicherungen', 150, 0, 1e6, '€'], ['sonst', 'Sonstiges', 200, 0, 1e6, '€']],
      rechne(w) {
        const p = [['Wohnen', w.miete], ['Lebensmittel', w.essen], ['Auto, Verkehr', w.auto], ['Versicherungen', w.vers], ['Sonstiges', w.sonst]], aus = p.reduce((s, x) => s + x[1], 0), frei = w.ein - aus, max = Math.max(...p.map(x => x[1]), 1);
        return { haupt: [frei < 0 ? 'So viel fehlt im Monat' : 'Das bleibt im Monat übrig', Math.abs(frei)], minus: frei < 0, werte: [['Ausgaben', aus], ['Anteil zum Sparen', w.ein > 0 && frei > 0 ? zahl(frei / w.ein * 100, 1) + ' %' : '0 %']], balken: p.sort((a, b) => b[1] - a[1]).map(x => `<div><span>${x[0]}</span><i style="width:${x[1] / max * 100}%"></i><b>${euro(x[1])}</b></div>`).join(''),
          notiz: frei > 0 ? `Legen Sie diesen Betrag 20 Jahre lang mit 7 % im Jahr an, werden daraus etwa <strong>${euro(kern.sparen(0, frei, 20, 7).ende)}</strong>.` : frei < 0 ? 'Ihre Ausgaben liegen über dem Einkommen. Oft lassen sich Verträge und feste Kosten senken, ohne dass Sie auf etwas verzichten.' : '', weiter: frei > 0 ? ['Im Rendite-Rechner weiterrechnen', () => zeige('rendite', { monat: Math.round(frei), start: 0 })] : null, klein: 'Vereinfachte Übersicht auf Grundlage Ihrer Angaben. Eine unveränderte Rendite über 20 Jahre ist nicht garantiert.' };
      } },
    inflation: { reiter: 'Inflation', titel: 'Was ist Ihr Geld später noch wert?', text: 'So viel Kaufkraft verliert Geld, das unverzinst liegen bleibt.', thema: 'Strategischer Vermögensaufbau',
      felder: [['betrag', 'Betrag heute', 10000, 1, 1e9, '€', 200000, 500], ['jahre', 'Zeitraum', 10, 1, 60, 'Jahre', 50, 1], ['p', 'Inflation pro Jahr', 3, 0, 30, '%', 10, .1, [[2, '2 % EZB-Ziel'], [3, '3 % moderat'], [5, '5 % erhöht']]]],
      rechne(w) {
        const e = kern.kaufkraft(w.betrag, w.p, w.jahre);
        return { haupt: [`Kaufkraft in ${w.jahre === 1 ? '1 Jahr' : w.jahre + ' Jahren'}`, e], werte: [['Heute', w.betrag], ['Verlust', w.betrag - e], ['Verlust in Prozent', zahl((1 - e / w.betrag) * 100, 1) + ' %']], reihe: Array.from({ length: w.jahre }, (_, i) => ({ jahr: i + 1, a: kern.kaufkraft(w.betrag, w.p, i + 1) })), namen: ['Kaufkraft'],
          notiz: `Um sich dann noch dasselbe leisten zu können, brauchen Sie <strong>${euro(w.betrag * Math.pow(1 + w.p / 100, w.jahre))}</strong>.`, klein: 'Angenommen ist eine gleichbleibende Inflation. Tatsächlich schwankt sie von Jahr zu Jahr.' };
      } },
  };

  const wurzel = document.getElementById('rechner-app'); if (!wurzel) return;
  const reiter = el('div', { class: 'rx-tabs', role: 'tablist', 'aria-label': 'Rechner auswählen' }), karte = el('div', { class: 'rx-karte', role: 'tabpanel' });
  wurzel.append(reiter, karte);
  for (const id in R) reiter.append(el('button', { type: 'button', role: 'tab', id: 'rx-' + id, onclick: () => zeige(id), onkeydown: e => { const alle = [...reiter.children], i = alle.indexOf(e.target) + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0); if (alle[i] && alle[i] !== e.target) { alle[i].focus(); alle[i].click(); } } }, R[id].reiter));
  const stand = Object.fromEntries(Object.entries(R).map(([id, r]) => [id, { w: Object.fromEntries(r.felder.map(f => [f[0], f[2]])), modus: r.modus?.[0][0] }]));

  function zeige(id, setze) {
    const r = R[id], s = stand[id]; if (setze) Object.assign(s.w, setze);
    [...reiter.children].forEach(b => { const an = b.id === 'rx-' + id; b.setAttribute('aria-selected', an); b.tabIndex = an ? 0 : -1; if (an && reiter.scrollWidth > reiter.clientWidth) reiter.scrollTo({ left: b.offsetLeft - 40, behavior: 'smooth' }); });
    karte.setAttribute('aria-labelledby', 'rx-' + id);
    const ein = el('div', { class: 'rx-ein' }, el('h3', {}, r.titel), el('p', {}, r.text)), aus = el('div', { class: 'rx-aus' });
    const auffrischen = [];
    if (r.modus) { const g = el('div', { class: 'rx-wahl rx-feld', role: 'group', 'aria-label': 'Was möchten Sie festlegen?' }); r.modus.forEach(([m, t]) => g.append(el('button', { type: 'button', 'aria-pressed': s.modus === m, onclick: () => { s.modus = m; zeige(id); karte.querySelector(`[aria-pressed=true]`)?.focus(); } }, t))); ein.append(g); }
    for (const [k, name, , min, max, einheit, reglerMax, stufe, wahl, nur] of r.felder) {
      if (nur && nur !== s.modus) continue;
      const stellen = einheit === '%' ? 1 : 0, fid = `rx-${id}-${k}`;
      const text = el('input', { id: fid, inputmode: 'decimal', autocomplete: 'off' });
      const regler = reglerMax && el('input', { type: 'range', min: Math.min(min, reglerMax), max: reglerMax, step: stufe, 'aria-label': name });
      const chips = wahl && el('div', { class: 'rx-wahl', role: 'group', 'aria-label': name });
      const setzen = (v, quelle) => { v = Math.min(max, Math.max(min, v)); if (einheit === 'Jahre') v = Math.round(v); s.w[k] = v; if (quelle !== text) text.value = zahl(v, stellen); if (regler) { if (quelle !== regler) regler.value = v; regler.style.setProperty('--p', (Math.min(v, reglerMax) - regler.min) / (reglerMax - regler.min) * 100 + '%'); regler.setAttribute('aria-valuetext', `${zahl(v, stellen)} ${einheit}`); } chips && [...chips.children].forEach((c, i) => c.setAttribute('aria-pressed', wahl[i][0] === v)); };
      wahl?.forEach(([v, t]) => chips.append(el('button', { type: 'button', onclick: () => { setzen(v); rechne(); } }, t)));
      text.addEventListener('input', () => { if (text.value.trim() === '') return; setzen(lies(text.value), text); rechne(); });
      text.addEventListener('blur', () => { setzen(text.value.trim() === '' ? min : s.w[k]); rechne(); });
      text.addEventListener('keydown', e => { if (e.key === 'Enter') text.blur(); });
      regler && regler.addEventListener('input', () => { setzen(+regler.value, regler); rechne(); });
      auffrischen.push(() => setzen(s.w[k]));
      ein.append(el('div', { class: 'rx-feld' }, el('div', { class: 'rx-kopf' }, el('label', { for: fid }, name), el('div', { class: 'rx-zahl' }, text, el('span', {}, einheit))), regler || null, chips || null));
    }
    karte.replaceChildren(ein, aus);
    auffrischen.forEach(f => f());
    const haupt = el('div', { class: 'rx-haupt', 'aria-live': 'polite' }), werte = el('div', { class: 'rx-werte' }), bild = el('div', { class: 'rx-bild' }), balken = el('div', { class: 'rx-balken' }), notiz = el('p', { class: 'rx-notiz' }), extra = el('div', { class: 'rx-extra' }), tab = el('div'), knopf = el('div', { class: 'rx-knopf' });
    aus.append(haupt, werte, bild, balken, notiz, extra, tab, knopf);
    function rechne() {
      const e = r.rechne(s.w, s.modus), [name, wert, k] = e.haupt, offen = tab.querySelector('details')?.open;
      haupt.classList.toggle('minus', !!e.minus); haupt.innerHTML = `<span>${name}</span><b>${typeof wert === 'number' ? euro(wert, k) : wert}</b>`;
      werte.innerHTML = e.werte.map(([n, v, f]) => `<div><span>${f ? `<i style="background:${f}"></i>` : ''}${n}</span><b>${typeof v === 'number' ? euro(v) : v}</b></div>`).join('');
      if (e.reihe?.length) { bild.hidden = false; saeulen(bild, e.reihe, e.namen, `${e.namen.join(' und ')} pro Jahr`); tab.innerHTML = tabelle(e.reihe, e.namen); if (offen) tab.querySelector('details').open = true; } else { bild.hidden = true; bild.replaceChildren(); tab.replaceChildren(); }
      balken.innerHTML = e.balken || ''; notiz.innerHTML = e.notiz || ''; notiz.hidden = !e.notiz; extra.innerHTML = e.extra || ''; extra.hidden = !e.extra;
      document.getElementById('rechner-klein').textContent = e.klein;
      knopf.replaceChildren(el('button', { type: 'button', onclick: () => window.analyseOeffnen?.(r.thema) }, 'Ergebnis kostenlos besprechen'), e.weiter ? el('button', { type: 'button', class: 'leise', onclick: e.weiter[1] }, e.weiter[0]) : '');
    }
    rechne();
  }
  zeige('rendite');
})();
