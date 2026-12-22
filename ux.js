/* LabCreativo – facilità d'uso: barra in basso su telefono, riquadro informazioni dei corsi, orario filtrabile,
   "Trova il tuo corso", prenotazione a passaggi, domande frequenti e recensioni.
   Lavora sopra l'HTML esistente (che aggiorna.py tiene allineato al Registro), senza cambiarne i dati. */
(function(){
  var $ = function(s, r){ return (r||document).querySelector(s); }, $$ = function(s, r){ return [].slice.call((r||document).querySelectorAll(s)); };
  var PAG = (location.pathname.split('/').pop() || 'index.html');
  if(!/\.html$/.test(PAG)) PAG = 'index.html';
  function el(tag, cls, html){ var e = document.createElement(tag); if(cls) e.className = cls; if(html != null) e.innerHTML = html; return e; }
  function esc(t){ return String(t == null ? '' : t).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function gc(n){ try{ if(window.goatcounter && window.goatcounter.count) window.goatcounter.count({path:n, title:n, event:true}); }catch(e){} }
  var Q = new URLSearchParams(location.search);
  var haForm = !!$('form[data-booking]');
  var ICAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';

  // ---------- 1. barra in basso su telefono: "Prenota" e "Scrivici" ----------
  var barra = $('.barra');
  if(barra && !$('.b-pren', barra)){
    var pren = el('a', 'b-pren', ICAL + '<span>Prenota</span>');
    pren.href = haForm ? '#prenota' : 'prenota.html#prenota';
    pren.setAttribute('aria-label', 'Prenota un corso');
    pren.addEventListener('click', function(){ gc('barra-prenota'); });
    barra.insertBefore(pren, barra.firstChild);
    var wa = $('.b-wa', barra); if(wa){ if(!$('span', wa)) wa.insertAdjacentHTML('beforeend', '<span></span>'); $('span', wa).innerHTML = '<i class="lg">Scrivici su WhatsApp</i><i class="sm">Scrivici</i>'; }
    document.documentElement.classList.add('ha-barra');
  }

  // ---------- dati dell'orario settimanale (dalla tabella che aggiorna.py tiene allineata) ----------
  var GIORNI = ['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato'];
  function leggiSettimana(tab){
    var giorni = $$('thead th', tab).map(function(t){ return t.textContent.trim(); }), out = [];
    $$('tbody td', tab).forEach(function(td, i){
      $$('a', td).forEach(function(a){
        var nome = ($('b', a) || a).textContent.trim();
        $$('span', a).forEach(function(sp){
          var t = sp.textContent.trim(), h = parseInt(t, 10);
          out.push({g:i, giorno:giorni[i] || GIORNI[i], nome:nome, pag:a.getAttribute('href'), ora:t, fascia: isNaN(h) ? '' : h < 13 ? 'mattina' : h < 18 ? 'pomeriggio' : 'sera'});
        });
      });
    });
    return out;
  }
  var setTab = $('.settimana table'), TURNI = setTab ? leggiSettimana(setTab) : [];

  // ---------- 2. orario settimanale come calendario ----------
  var COLORI = {'sartoria.html':'#8C1D2E','cucito-base.html':'#B0584F','riparazioni-sartoriali.html':'#6E4A3A','uncinetto-base.html':'#3F6B52','amigurumi.html':'#C27C2C','ricamo.html':'#7A3E6E','acquerello.html':'#2F5F8A','pittura-olio.html':'#4B4A7A'};
  function min(t){ var m = /(\d{1,2})[:.](\d{2})/.exec(t); return m ? +m[1] * 60 + +m[2] : null; }
  $$('.settimana').forEach(function(box){
    var tab = $('table', box); if(!tab) return;
    var L = leggiSettimana(tab).map(function(x){
      var t = x.ora.split('·')[0], p = t.split(/[–-]/);
      return Object.assign({}, x, {da: min(p[0]), a: min(p[1] || ''), nota: /·/.test(x.ora) ? x.ora.replace(/^[^·]*·\s*/, '') : ''});
    }).filter(function(x){ return x.da != null && x.a != null && x.a > x.da; });
    if(!L.length) return;
    var INI = Math.floor(Math.min.apply(null, L.map(function(x){ return x.da; })) / 60) * 60;
    var FIN = Math.ceil(Math.max.apply(null, L.map(function(x){ return x.a; })) / 60) * 60;
    // date della settimana in corso (da domenica si guarda la prossima)
    var oggi = new Date(), dow = (oggi.getDay() + 6) % 7, lun = new Date(oggi); lun.setDate(oggi.getDate() - dow + (dow === 6 ? 7 : 0));
    var sel = dow < 6 ? dow : 0;
    var cal = el('div', 'cal'), CHIUSURE = [];
    // giorni di chiusura del Registro (config.json, aggiornato ogni notte)
    function chiuso(g){
      var d = new Date(lun); d.setDate(lun.getDate() + g);
      var iso = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      return CHIUSURE.filter(function(c){ return c.dal <= iso && iso <= (c.al || c.dal); })[0] || null;
    }
    function corsie(ev){   // corsi in contemporanea: uno accanto all'altro
      ev.sort(function(a, b){ return a.da - b.da || a.a - b.a; });
      var gruppo = [], fine = -1, out = [];
      function chiudi(){ var n = 0; gruppo.forEach(function(e){ n = Math.max(n, e.c + 1); }); gruppo.forEach(function(e){ e.n = n; }); out = out.concat(gruppo); gruppo = []; }
      ev.forEach(function(e){
        if(e.da >= fine && gruppo.length) chiudi();
        var usate = gruppo.filter(function(g){ return g.a > e.da; }).map(function(g){ return g.c; }), c = 0; while(usate.indexOf(c) >= 0) c++;
        e.c = c; gruppo.push(e); fine = Math.max(fine, e.a);
      });
      if(gruppo.length) chiudi(); return out;
    }
    // icona nell'angolo di ogni lezione, secondo il tema del corso (forbici per sartoria, cucito e riparazioni)
    var ICONE = {'acquerello.html':'pennello', 'pittura-olio.html':'tavolozza', 'uncinetto-base.html':'gomitolo', 'amigurumi.html':'gomitolo', 'macrame.html':'gomitolo', 'ricamo.html':'fiore'};
    function disegna(){
      var mob = window.matchMedia('(max-width:760px)').matches, giorni = mob ? [sel] : [0,1,2,3,4,5];
      var h = '<div class="cal-tabs" role="tablist">' + GIORNI.map(function(g, i){
        var d = new Date(lun); d.setDate(lun.getDate() + i);
        return '<button type="button" role="tab" aria-selected="' + (mob ? i === sel : 'false') + '" data-g="' + i + '"' + ' class="' + (i === dow && dow === (oggi.getDay() + 6) % 7 ? 'oggi' : '') + (chiuso(i) ? ' chiuso' : '') + '"><span>' + g.slice(0, 3) + '</span><b>' + d.getDate() + '</b></button>';
      }).join('') + '</div>';
      h += '<div class="cal-body" style="--ore:' + (FIN - INI) / 60 + '"><div class="cal-ore">';
      for(var m = INI; m < FIN; m += 60) h += '<span>' + (m / 60) + ':00</span>';
      h += '</div><div class="cal-col-w" style="--n:' + giorni.length + '">';
      giorni.forEach(function(g){
        var ch = chiuso(g);
        if(ch){ h += '<div class="cal-col chiuso"><p class="cal-vuoto"><b>Chiuso</b>' + (ch.nome ? esc(ch.nome) : '') + '</p></div>'; return; }
        var ev = corsie(L.filter(function(x){ return x.g === g; }).map(function(x){ return Object.assign({}, x); }));
        h += '<div class="cal-col">' + (ev.length ? '' : '<p class="cal-vuoto">Nessun corso</p>') + ev.map(function(e){
          var top = (e.da - INI) / (FIN - INI) * 100, alt = (e.a - e.da) / (FIN - INI) * 100;
          return '<a class="cal-ev' + (ICONE[e.pag] ? ' ic-' + ICONE[e.pag] : '') + '" href="' + esc(e.pag) + '" style="top:' + top + '%;height:' + alt + '%;left:' + (e.c / e.n * 100) + '%;width:' + (100 / e.n) + '%;--c:' + (COLORI[e.pag] || '#23201D') + '"><b>' + esc(e.nome) + '</b><span>' + esc(e.ora.split('·')[0].trim()) + '</span>' + (e.nota ? '<small>' + esc(e.nota) + '</small>' : '') + '</a>';
        }).join('') + '</div>';
      });
      h += '</div></div><p class="cal-nota">Tocca un corso per vedere la pagina e prenotare.' + (mob ? ' Scorri i giorni qui sopra.' : '') + '</p>';
      cal.innerHTML = h;
    }
    cal.addEventListener('click', function(e){ var b = e.target.closest('[data-g]'); if(!b) return; sel = +b.dataset.g; disegna(); });
    box.parentNode.insertBefore(cal, box);
    box.classList.add('sett-tab'); disegna();
    if(window.fetch) fetch('config.json', {cache:'no-store'}).then(function(r){ return r.ok ? r.json() : null; }).then(function(C){ if(C && C.chiusure && C.chiusure.length){ CHIUSURE = C.chiusure; disegna(); } }).catch(function(){});
    var mq = window.matchMedia('(max-width:760px)'); if(mq.addEventListener) mq.addEventListener('change', disegna);
  });

  // ---------- 3. pagine dei corsi: riquadro informazioni uguale per tutti, subito sotto la foto ----------
  var hero = $('.c-hero');
  if(hero){
    var testo = function(h){ var x = $$('.schede > div').filter(function(d){ var t = $('h4', d); return t && t.textContent.trim().toLowerCase() === h; })[0]; return x ? $('p', x).textContent.trim() : ''; };
    var meta = $$('.c-hero .meta span').map(function(s){ return s.textContent.trim(); });
    var cifra = $('.prezzo .cifra'), prezzo = '', sotto = '';
    if(cifra){ var cl = cifra.cloneNode(true), sm = $('small', cl); sotto = sm ? sm.textContent.trim() : ''; if(sm) sm.remove(); prezzo = cl.textContent.replace(/\s+/g, ' ').trim(); }
    var nTurni = $$('.orari .slots span').length;
    var prova = /prova gratuita/i.test(($('.c-hero') || {}).textContent + ' ' + (($('.prezzo') || {}).textContent || ''));
    var box = el('div', 'c-quick wrap',
      '<div class="cq-i"><span>Per chi</span><b>' + esc(testo('livello') || meta[0] || 'Tutti i livelli') + '</b></div>' +
      (prezzo ? '<div class="cq-i"><span>Quota</span><b>' + esc(prezzo) + '</b>' + (sotto ? '<small>' + esc(sotto) + '</small>' : '') + '</div>' : '') +
      '<div class="cq-i"><span>Quando</span><b>' + esc(meta[1] || (nTurni ? nTurni + (nTurni === 1 ? ' turno' : ' turni a scelta') : 'Nuove date in arrivo')) + '</b>' + (nTurni ? '<a href="#" data-cq-orari>vedi giorni e orari</a>' : '') + '</div>' +
      '<div class="cq-i"><span>Durata</span><b>' + esc(testo('durata lezione') || testo('durata') || '2 ore a lezione') + '</b></div>' +
      '<div class="cq-b">' + (prova ? '<a class="btn" href="#prenota" data-prova data-cq-prova>Prova gratuita</a><a class="btn ghost" href="#prenota">Prenota</a>' : '<a class="btn" href="#prenota">Prenota</a>') + '</div>');
    hero.parentNode.insertBefore(box, hero.nextSibling); document.documentElement.classList.add('ha-cq');
    var lo = $('[data-cq-orari]', box); if(lo) lo.addEventListener('click', function(e){ e.preventDefault(); var o = $('.orari'); if(o) o.scrollIntoView({behavior:'smooth', block:'center'}); });
    var bp = $('[data-cq-prova]', box); if(bp) bp.addEventListener('click', function(){ window.LCPrenotaProva && window.LCPrenotaProva(); });
  }

  // descrizione lunga del corso: si apre con "Leggi di più"
  $$('.c-body .prose').forEach(function(p){
    if(p.textContent.length < 700) return;
    p.classList.add('chiusa');
    var b = el('button', 'leggi', 'Leggi di più ↓'); b.type = 'button';
    b.addEventListener('click', function(){ var c = p.classList.toggle('chiusa'); b.textContent = c ? 'Leggi di più ↓' : 'Mostra meno ↑'; });
    p.parentNode.insertBefore(b, p.nextSibling);
  });

  // ---------- 4. "Trova il tuo corso" (home) ----------
  var CORSI = [
    {pag:'sartoria.html', nome:'Sartoria e Moda', int:['vestiti'], base:false},
    {pag:'cucito-base.html', nome:'Cucito base', int:['vestiti','riparare'], base:true},
    {pag:'riparazioni-sartoriali.html', nome:'Riparazioni sartoriali', int:['riparare'], base:true},
    {pag:'uncinetto-base.html', nome:'Uncinetto', int:['uncinetto'], base:true},
    {pag:'amigurumi.html', nome:'Amigurumi', int:['uncinetto','pupazzi'], base:true},
    {pag:'ricamo.html', nome:'Ricamo', int:['ricamo'], base:true},
    {pag:'acquerello.html', nome:'Acquerello per adulti', int:['dipingere'], base:true},
    {pag:'pittura-olio.html', nome:'Pittura a olio', int:['dipingere'], base:false}
  ];
  var heroHome = PAG === 'index.html' && $('.hero');
  if(heroHome && TURNI.length){
    var D = [
      {k:'int', q:'Cosa ti piacerebbe fare?', o:[['vestiti','Cucire e creare vestiti'],['riparare','Sistemare e riparare capi'],['uncinetto','Uncinetto'],['pupazzi','Pupazzetti all\'uncinetto'],['ricamo','Ricamare'],['dipingere','Dipingere']]},
      {k:'liv', q:'Da dove parti?', o:[['zero','Parto da zero'],['basi','Ho già qualche base']]},
      {k:'quando', q:'Quando sei libera?', o:[['mattina','Mattina'],['pomeriggio','Pomeriggio'],['sera','Sera'],['sabato','Sabato'],['tutte','Quando capita']]}
    ];
    var R = {}, passo = 0;
    var sec = el('section', 'trova', '<div class="wrap"><span class="eyebrow">Non sai da dove iniziare?</span><h2 class="h-sec" style="margin-top:14px">Trova il tuo <em>corso</em></h2><p class="lead" style="margin-top:10px">Tre domande e ti diciamo quale corso fa per te, con i turni giusti.</p><div class="trova-box" aria-live="polite"></div></div>');
    var dopo = $('section.corsi'); if(dopo) dopo.parentNode.insertBefore(sec, dopo); else heroHome.parentNode.insertBefore(sec, heroHome.nextSibling);
    var tb = $('.trova-box', sec);
    function domanda(){
      var d = D[passo];
      tb.innerHTML = '<div class="tr-step">Domanda ' + (passo + 1) + ' di 3</div><h3>' + d.q + '</h3><div class="tr-chips">' +
        d.o.map(function(o){ return '<button type="button" class="btn ghost" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
        (passo ? '<button type="button" class="tr-back">← Indietro</button>' : '');
    }
    function risultato(){
      gc('trova-corso-' + R.int);
      var L = CORSI.filter(function(c){ return c.int.indexOf(R.int) >= 0; });
      L.sort(function(a, b){ var pa = a.int[0] === R.int ? 0 : 1, pb = b.int[0] === R.int ? 0 : 1; if(R.liv === 'zero' && a.base !== b.base) return a.base ? -1 : 1; if(R.liv === 'basi' && a.base !== b.base) return a.base ? 1 : -1; return pa - pb; });
      var html = L.map(function(c){
        var t = TURNI.filter(function(x){ return x.pag === c.pag; });
        if(!t.length) return '';
        var ok = t.filter(function(x){ return R.quando === 'tutte' || (R.quando === 'sabato' ? x.g === 5 : x.fascia === R.quando && x.g !== 5) || (R.quando !== 'sabato' && x.g === 5 && x.fascia === R.quando); });
        var mostra = (ok.length ? ok : t).slice(0, 4);
        return '<div class="tr-card"><h4>' + esc(c.nome) + '</h4><p class="tr-t">' + (ok.length ? 'Turni per te: ' : 'Nessun turno in quella fascia, ma ci sono: ') +
          mostra.map(function(x){ return esc(x.giorno.toLowerCase() + ' ' + x.ora.replace(/·.*$/, '').trim()); }).join(', ') + (t.length > mostra.length && ok.length === mostra.length ? '' : '') + '</p>' +
          '<div class="tr-b"><a class="btn" href="' + c.pag + '#prenota">Prenota</a><a class="btn ghost" href="' + c.pag + '">Scopri il corso</a></div></div>';
      }).filter(Boolean).slice(0, 2).join('');
      tb.innerHTML = '<div class="tr-step">Ecco cosa ti consigliamo</div>' + (html || '<p>Per questo interesse al momento non ci sono turni aperti. <a href="https://wa.me/393881626760" target="_blank" rel="noopener">Scrivici</a> e ti avvisiamo appena partono.</p>') +
        '<button type="button" class="tr-back" data-ricomincia>↺ Ricomincia</button>';
    }
    tb.addEventListener('click', function(e){
      var b = e.target.closest('button'); if(!b) return;
      if(b.hasAttribute('data-ricomincia')){ R = {}; passo = 0; return domanda(); }
      if(b.classList.contains('tr-back')){ passo = Math.max(0, passo - 1); return domanda(); }
      R[D[passo].k] = b.dataset.v; passo++; passo < D.length ? domanda() : risultato();
    });
    domanda();
  }

  // ---------- 5. prenotazione a passaggi ----------
  $$('form[data-booking]').forEach(function(f){
    var q = function(n){ return f.querySelector('[name="' + n + '"]'); };
    var sRich = q('richiesta'), sCorso = q('corso'), sOra = q('orario'), sPack = q('pacchetto'), sLiv = q('livello'), sPart = q('partecipanti'), sRic = q('ricontatto');
    if(!sRich || !sCorso) return;
    var waBtn = f.querySelector('[data-via="wa"]'), fisso = PAG !== 'prenota.html' && sCorso.value;
    var lab = function(n){ var x = q(n); return x ? x.closest('label') : null; };
    var deposito = el('div'); deposito.hidden = true;
    var steps = [el('div', 'pw-step'), el('div', 'pw-step'), el('div', 'pw-step'), el('div', 'pw-step')];
    var prog = el('ol', 'wz-prog pw-prog', ['Cosa','Quando','I tuoi dati','Invio'].map(function(t, i){ return '<li data-p="' + (i + 1) + '"><b>' + (i + 1) + '</b><span>' + t + '</span></li>'; }).join(''));
    var err = el('p', 'wz-err'); err.hidden = true; err.setAttribute('role', 'alert');
    var nav = el('div', 'wz-nav', '<button type="button" class="btn ghost" data-pw="back">← Indietro</button><button type="button" class="btn" data-pw="next">Avanti →</button>');

    function chips(sel, extraCls){
      var box = el('div', 'wz-chips' + (extraCls ? ' ' + extraCls : '')); box.setAttribute('role', 'radiogroup');
      function draw(){
        box.innerHTML = [].slice.call(sel.options).filter(function(o){ return o.value !== ''; }).map(function(o, i){
          var on = sel.value === o.value && (sel.selectedIndex > 0 || sel.options[0].value !== '');
          return '<button type="button" role="radio" class="btn' + (on ? '' : ' ghost') + '" aria-checked="' + on + '" data-v="' + esc(o.value) + '">' + esc(o.textContent) + '</button>';
        }).join('');
      }
      box.addEventListener('click', function(e){ var b = e.target.closest('button'); if(!b) return; sel.value = b.dataset.v; sel.dispatchEvent(new Event('change', {bubbles:true})); draw(); aggiorna(); });
      box._draw = draw; draw(); return box;
    }
    function titolo(t, s){ return '<h2 class="wz-t">' + t + '</h2>' + (s ? '<p class="wz-s">' + s + '</p>' : ''); }
    function sezione(etich, nodo){ var d = el('div', 'pw-blk', '<div class="wz-lab">' + etich + '</div>'); d.appendChild(nodo); return d; }

    // passo 1: cosa desideri e quale corso
    steps[0].innerHTML = titolo('Cosa desideri?', fisso ? 'Corso: <b>' + esc(sCorso.value) + '</b> · <a href="#" data-pw-cambia>cambia corso</a>' : 'Scegli il tipo di richiesta e il corso.');
    var cRich = chips(sRich), cCorso = chips(sCorso, 'pw-corsi');
    steps[0].appendChild(sezione('Richiesta', cRich));
    var blkCorso = sezione('Corso o attività', cCorso); if(fisso) blkCorso.hidden = true; steps[0].appendChild(blkCorso);
    var cambia = $('[data-pw-cambia]', steps[0]); if(cambia) cambia.addEventListener('click', function(e){ e.preventDefault(); blkCorso.hidden = false; cambia.parentNode.textContent = 'Scegli il corso o l\'attività.'; });

    // passo 2: quando
    steps[1].innerHTML = titolo('Quando?', 'Scegli il turno che preferisci: la segreteria ti conferma il posto.');
    // turni raggruppati per giorno: si sceglie il giorno preciso
    var cOra = chips(sOra), pianoOra = cOra._draw;
    cOra._draw = function(){
      pianoOra();
      var gruppi = {}, ordine = [], resto = [];
      $$('button', cOra).forEach(function(b){ var p = b.dataset.v.split(' · ');
        if(GIORNI.indexOf(p[0]) >= 0 && p.length > 1){ if(!gruppi[p[0]]){ gruppi[p[0]] = []; ordine.push(p[0]); } b.setAttribute('aria-label', b.dataset.v); b.textContent = p.slice(1).join(' · '); gruppi[p[0]].push(b); } else resto.push(b); });
      cOra.classList.toggle('per-giorno', !!ordine.length); if(!ordine.length) return;
      cOra.innerHTML = '';
      ordine.forEach(function(g){ var r = el('div', 'g-riga', '<b>' + g + '</b>'), s = el('div', 'g-ore'); gruppi[g].forEach(function(b){ s.appendChild(b); }); r.appendChild(s); cOra.appendChild(r); });
      resto.forEach(function(b){ cOra.appendChild(b); });
    };
    cOra._draw();
    cOra.addEventListener('click', function(){ cOra._draw(); err.hidden = true; });
    var cPack = sPack ? chips(sPack) : null, cLiv = sLiv ? chips(sLiv) : null, cPart = sPart ? chips(sPart) : null;
    steps[1].appendChild(sezione('Giorno e orario', cOra));
    var blkPack = cPack ? sezione('Formula', cPack) : null; if(blkPack) steps[1].appendChild(blkPack);
    if(cLiv) steps[1].appendChild(sezione('Il tuo livello', cLiv));
    if(cPart) steps[1].appendChild(sezione('Quante persone', cPart));
    if(lab('data_inizio')) steps[1].appendChild(lab('data_inizio'));

    // passo 3: dati
    steps[2].innerHTML = titolo('I tuoi dati', 'Ti ricontattiamo per confermare.');
    var r = el('div', 'r'); ['nome','telefono'].forEach(function(n){ if(lab(n)) r.appendChild(lab(n)); }); steps[2].appendChild(r);
    if(lab('email')){ var em = q('email'); em.placeholder = 'Facoltativa'; steps[2].appendChild(lab('email')); }
    if(lab('messaggio')) steps[2].appendChild(lab('messaggio'));
    if(sRic) steps[2].appendChild(sezione('Come preferisci essere ricontattata/o?', chips(sRic)));
    var priv = f.querySelector('[name=privacy]'); if(priv) steps[2].appendChild(priv.closest('label'));

    // passo 4: riepilogo e invio
    steps[3].innerHTML = titolo('Controlla e invia', 'Si apre WhatsApp con la richiesta già scritta: premi Invia nella chat.') +
      '<dl class="wz-riep" data-pw-riep></dl><button type="button" class="btn wa wz-send" data-pw-wa>Invia su WhatsApp ↗</button><a class="pw-mail" data-pw-mail href="#">Preferisci l\'email? Invia via email</a><p class="nota">Nessun pagamento online: la prenotazione è valida dopo la conferma del Lab.</p><p class="ok-light" data-pw-ok hidden>Si apre WhatsApp con la richiesta già scritta: premi Invia nella chat.</p>';

    // sposto tutto il resto nel deposito nascosto (i campi restano nel modulo, con i loro nomi)
    $$('fieldset, .azioni, .nota, .ok-light', f).forEach(function(x){ if(x.parentNode === f) deposito.appendChild(x); });
    f.appendChild(prog); steps.forEach(function(s, i){ s.dataset.step = i + 1; f.appendChild(s); }); f.appendChild(err); f.appendChild(nav); f.appendChild(deposito);
    f.classList.add('pw-form');

    var step = 1;
    function prova(){ return /prova/i.test(sRich.value); }
    function aggiorna(){
      cOra._draw(); if(cPack) cPack._draw();
      if(blkPack) blkPack.hidden = prova() || /informazioni/i.test(sRich.value) || sPack.options.length <= 1;
    }
    sCorso.addEventListener('change', function(){ setTimeout(function(){ cOra._draw(); if(cPack) cPack._draw(); aggiorna(); }, 0); });
    function controlla(n){
      if(n === 1 && !sCorso.value) return 'Scegli il corso o l\'attività.';
      if(n === 2 && !sOra.value) return 'Scegli il giorno e l\'orario, oppure “Da concordare con la segreteria”.';
      if(n === 3){ if(!q('nome').value.trim()) return 'Scrivi nome e cognome.'; if(q('telefono').value.replace(/\D/g, '').length < 6) return 'Scrivi un numero di telefono valido.'; if(priv && !priv.checked) return 'Per inviare serve il consenso alla privacy.'; }
      return '';
    }
    var VOCI = [['richiesta','Richiesta',1],['corso','Corso',1],['orario','Quando',2],['pacchetto','Formula',2],['livello','Livello',2],['partecipanti','Persone',2],['data_inizio','Inizio',2],['nome','Nome',3],['telefono','Telefono',3],['email','Email',3],['messaggio','Note',3],['ricontatto','Ricontatto',3]];
    function riepilogo(){
      $('[data-pw-riep]', f).innerHTML = VOCI.map(function(v){
        var x = q(v[0]); if(!x || !x.value.trim() || (v[0] === 'pacchetto' && blkPack && blkPack.hidden)) return '';
        var val = x.value; if(x.type === 'date'){ var p = val.split('-'); val = p[2] + '/' + p[1] + '/' + p[0]; }
        return '<div><dt>' + v[1] + '</dt><dd>' + esc(val) + '</dd><button type="button" data-vai="' + v[2] + '">Modifica</button></div>';
      }).join('');
      var testo = window.LCriepilogo ? window.LCriepilogo(f) : '';
      $('[data-pw-mail]', f).href = 'mailto:info@labcreativo.it?subject=' + encodeURIComponent((sRich.value || 'Richiesta') + ' – ' + sCorso.value) + '&body=' + encodeURIComponent(testo);
    }
    function vai(n){
      if(n > step){ for(var k = step; k < n; k++){ var e = controlla(k); if(e){ err.textContent = e; err.hidden = false; mostra(k); return; } } }
      err.hidden = true; mostra(n);
    }
    function mostra(n){
      step = n;
      steps.forEach(function(s){ s.hidden = +s.dataset.step !== n; });
      $$('li', prog).forEach(function(li){ var p = +li.dataset.p; li.className = p < n ? 'fatto' : p === n ? 'ora' : ''; });
      $('[data-pw=back]', nav).style.visibility = n === 1 ? 'hidden' : 'visible';
      $('[data-pw=next]', nav).hidden = n === 4;
      if(n === 2) aggiorna();
      if(n === 4) riepilogo();
      if(prog.getBoundingClientRect().top < 0) prog.scrollIntoView({behavior:'smooth'});
    }
    nav.addEventListener('click', function(e){ var b = e.target.closest('[data-pw]'); if(!b) return; vai(step + (b.dataset.pw === 'next' ? 1 : -1)); });
    $$('li', prog).forEach(function(li){ li.addEventListener('click', function(){ var p = +li.dataset.p; if(p < step || !controlla(step)) vai(p); }); });
    $('[data-pw-riep]', f).addEventListener('click', function(e){ var b = e.target.closest('[data-vai]'); if(b) vai(+b.dataset.vai); });
    $('[data-pw-wa]', f).addEventListener('click', function(){
      var e = controlla(1) || controlla(2) || controlla(3); if(e){ err.textContent = e; err.hidden = false; return; }
      if(waBtn){ if(f.requestSubmit) f.requestSubmit(waBtn); else waBtn.click(); }
      $('[data-pw-ok]', f).hidden = false;
    });
    $('[data-pw-mail]', f).addEventListener('click', function(){ gc('invio-email-' + PAG.replace('.html', '')); });
    f.addEventListener('keydown', function(e){ if(e.key === 'Enter' && e.target.tagName === 'INPUT'){ e.preventDefault(); if(step < 4) vai(step + 1); } });
    f.addEventListener('submit', function(e){ if(!e.submitter || e.submitter !== waBtn){ e.preventDefault(); } }, true);

    // arrivo con richiesta già scelta: ?prova=1, ?corso=Nome, #prova
    function scegli(sel, testo){ for(var i = 0; i < sel.options.length; i++) if(sel.options[i].value === testo || sel.options[i].textContent === testo){ sel.selectedIndex = i; sel.dispatchEvent(new Event('change', {bubbles:true})); return true; } return false; }
    function impostaProva(){ var o = [].slice.call(sRich.options).filter(function(x){ return /prova/i.test(x.textContent); })[0]; if(o){ sRich.value = o.value; cRich._draw(); } }
    window.LCPrenotaProva = impostaProva;
    document.addEventListener('click', function(e){ if(e.target.closest && e.target.closest('[data-prova]')) setTimeout(impostaProva, 0); });
    if(Q.get('corso') && !fisso){ scegli(sCorso, Q.get('corso')); cCorso._draw(); }
    if(Q.get('prova') || /prova/.test(location.hash)) impostaProva();
    else if(!fisso && Q.get('ws')){ var w = [].slice.call(sRich.options).filter(function(x){ return /workshop/i.test(x.textContent); })[0]; if(w){ sRich.value = w.value; cRich._draw(); } }
    if(sCorso.value) sCorso.dispatchEvent(new Event('change', {bubbles:true}));
    mostra(1);
  });

  // ---------- 6. domande frequenti (un'unica copia: quella della pagina Contatti) e recensioni ----------
  var dove = null;
  if(PAG === 'prenota.html') dove = $('#orari');
  else if(PAG === 'index.html') dove = $('section.dove');
  else if(hero) dove = $('#locandina');
  if(dove && PAG !== 'contatti.html'){
    var faqSec = el('section', 'faq-sec', '<div class="wrap"><span class="eyebrow">Domande frequenti</span><h2 class="h-sec" style="margin-top:14px">Prima di <em>iniziare</em></h2><div class="faq-dove"></div><p class="nota" style="margin-top:16px">Altre domande? <a href="https://wa.me/393881626760" target="_blank" rel="noopener">Scrivici su WhatsApp</a>.</p></div>');
    dove.parentNode.insertBefore(faqSec, dove);
    fetch('contatti.html').then(function(r){ return r.ok ? r.text() : ''; }).then(function(t){
      var d = new DOMParser().parseFromString(t, 'text/html'), faq = d.querySelector('.faq');
      if(faq){ $('.faq-dove', faqSec).appendChild(document.importNode(faq, true)); } else faqSec.remove();
    }).catch(function(){ faqSec.remove(); });
  }
  if(PAG === 'index.html' || PAG === 'prenota.html' || hero){
    fetch('recensioni.json', {cache:'no-store'}).then(function(r){ return r.ok ? r.json() : null; }).then(function(J){
      if(!J || !J.recensioni || !J.recensioni.length) return;
      var s = el('section', 'recensioni', '<div class="wrap"><span class="eyebrow">Dicono di noi</span><h2 class="h-sec" style="margin-top:14px">Le recensioni su <em>Google</em></h2><div class="rec-grid">' +
        J.recensioni.slice(0, 4).map(function(x){ return '<figure><div class="stelle" aria-label="' + (x.stelle || 5) + ' stelle su 5">' + '★★★★★'.slice(0, x.stelle || 5) + '</div><blockquote>' + esc(x.testo) + '</blockquote><figcaption>' + esc(x.nome) + '</figcaption></figure>'; }).join('') +
        '</div>' + (J.link ? '<a class="btn ghost" style="margin-top:22px" href="' + esc(J.link) + '" target="_blank" rel="noopener">Leggi tutte le recensioni ↗</a>' : '') + '</div>');
      var prima = $('.faq-sec') || $('section.dove') || $('#locandina');
      if(prima) prima.parentNode.insertBefore(s, prima);
    }).catch(function(){});
  }

  // ---------- mappa di Google: si carica solo quando la persona la chiede ----------
  $$('[data-gmap]').forEach(function(g){
    var b = $('[data-gmap-load]', g); if(!b) return;
    b.addEventListener('click', function(){
      gc('mappa-google');
      var fr = document.createElement('iframe');
      fr.src = 'https://maps.google.com/maps?q=' + encodeURIComponent('LabCreativo, Via Merulana 198, 00185 Roma') + '&z=16&output=embed';
      fr.title = 'Mappa: LabCreativo, Via Merulana 198, Roma'; fr.loading = 'lazy'; fr.referrerPolicy = 'no-referrer-when-downgrade'; fr.allowFullscreen = true;
      var ph = $('.gmap-ph', g); ph.replaceWith(fr); g.classList.add('aperta');
    });
  });

  // ---------- workshop: prossime date in cima, come un calendario (+ dati per Google) ----------
  var wsNav = $('nav.ws-nav'), arts = $$('article.ws');
  if(wsNav && arts.length){
    var MESI = ['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'], GG = ['dom','lun','mar','mer','gio','ven','sab'], oggiISO = new Date().toISOString().slice(0, 10), eventi = [];
    var righe = arts.map(function(a){
      var iso = a.dataset.until; if(!iso || iso < oggiISO) return '';
      var d = new Date(iso + 'T12:00:00'), tit = ($('h3', a) || {}).textContent || '';
      var dd = {}; $$('.ws-info > div', a).forEach(function(x){ dd[($('dt', x) || {}).textContent] = ($('dd', x) || {}).textContent; });
      var ore = /(\d{1,2}[:.]\d{2})\s*[–-]\s*(\d{1,2}[:.]\d{2})/.exec(dd['Data'] || '') || /ore\s*(\d{1,2}[:.]\d{2})/.exec(($('.ws-data', a) || {}).textContent || '');
      var quota = dd['Quota'] || (($('.ws-data b', a) || {}).textContent || ''), testo = a.textContent;
      var stato = /Completo/.test(testo) ? 'Completo' : /Ultimi posti/i.test(testo) ? 'Ultimi posti' : '';
      var cta = $('.ctas a.btn', a), href = cta ? cta.getAttribute('href') : '#' + a.id;
      var hhmm = function(t){ var p = t.replace('.', ':').split(':'); return ('0' + p[0]).slice(-2) + ':' + p[1]; };
      if(ore){
        var ev = {'@type':'Event', name: tit, startDate: iso + 'T' + hhmm(ore[1]) + ':00+01:00', eventStatus:'https://schema.org/EventScheduled', eventAttendanceMode:'https://schema.org/OfflineEventAttendanceMode',
          location: {'@type':'Place', name:'LabCreativo', address: {'@type':'PostalAddress', streetAddress:'Via Merulana 198', addressLocality:'Roma', addressCountry:'IT'}},
          organizer: {'@type':'Organization', name:'LabCreativo', url:'https://www.labcreativo.it/'}, image: [location.origin + location.pathname.replace(/[^/]*$/, '') + (($('img', a) || {}).getAttribute ? $('img', a).getAttribute('src') : '')], url: location.href.split('#')[0] + '#' + a.id};
        if(ore[2]) ev.endDate = iso + 'T' + hhmm(ore[2]) + ':00+01:00';
        var pz = /(\d+(?:[.,]\d+)?)\s*€/.exec(quota); if(pz) ev.offers = {'@type':'Offer', price: pz[1].replace(',', '.'), priceCurrency:'EUR', availability: stato === 'Completo' ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock', url: ev.url};
        eventi.push(ev);
      }
      return '<div class="wc-r"><div class="wc-d"><span>' + GG[d.getDay()] + '</span><b>' + d.getDate() + '</b><span>' + MESI[d.getMonth()] + '</span></div>' +
        '<div class="wc-t"><h3>' + esc(tit) + '</h3><p>' + esc([ore ? ore[0].replace(/^ore\s*/, 'ore ') : '', dd['Durata'] || '', quota].filter(Boolean).join(' · ')) + '</p>' + (stato ? '<em class="wc-s' + (stato === 'Completo' ? ' pieno' : '') + '">' + stato + '</em>' : '') + '</div>' +
        '<div class="wc-b">' + (stato === 'Completo' ? '' : '<a class="btn wa" href="' + esc(href) + '"' + (/^http/.test(href) ? ' target="_blank" rel="noopener"' : '') + '>Iscriviti su WhatsApp</a>') + '<a class="wc-dett" href="#' + a.id + '">Dettagli ↓</a></div></div>';
    }).join('');
    if(righe){
      var wc = el('div', 'wc', righe);
      wsNav.parentNode.insertBefore(wc, wsNav); wsNav.hidden = true;
    }
    if(eventi.length){ var sj = document.createElement('script'); sj.type = 'application/ld+json'; sj.textContent = JSON.stringify({'@context':'https://schema.org', '@graph': eventi}); document.head.appendChild(sj); }
  }

  // ---------- tocchi su Chiama / WhatsApp / Prenota, con la pagina di partenza ----------
  document.addEventListener('click', function(e){
    var a = e.target.closest && e.target.closest('a,button'); if(!a) return;
    var h = a.getAttribute('href') || '', tipo = '';
    if(/^tel:/.test(h)) tipo = 'chiama';
    else if(/wa\.me|b-wa/.test(h + ' ' + a.className)) tipo = 'whatsapp';
    else if(/prenota\.html|#prenota/.test(h) || a.classList.contains('b-pren')) tipo = 'prenota';
    if(!tipo) return;
    if(tipo === 'chiama') gc('clic-chiama');
    gc('da-' + PAG.replace('.html', ''));
  }, true);

  // ---------- apertura della home: video breve (mani al lavoro); se non può partire, foto del laboratorio che si alternano ----------
  var hb = $('.hero-bg');
  if(hb){
    var ims = $$('img', hb), k = 0, giro = 0, conn = navigator.connection || {};
    var ferma = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var risparmio = conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '');
    var foto = function(){
      if(giro || ferma) return;
      ims.forEach(function(i){ if(i.dataset.src){ i.src = i.dataset.src; i.removeAttribute('data-src'); } });
      giro = setInterval(function(){
        var n = (k + 1) % ims.length; if(!ims[n].complete || !ims[n].naturalWidth) return;
        ims[k].classList.remove('on'); ims[n].classList.add('on'); k = n;
      }, 5500);
    };
    var video = function(){
      if(ferma || risparmio) return;   // resta la foto ferma
      var v = document.createElement('video');
      v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.preload = 'auto'; v.tabIndex = -1;
      v.src = 'img/video/apertura-' + (window.matchMedia('(min-width:701px)').matches ? 'computer' : 'telefono') + '.mp4';
      v.addEventListener('playing', function(){ v.classList.add('on'); });
      v.addEventListener('error', function(){ v.remove(); foto(); });
      hb.appendChild(v);
      var p = v.play(); if(p && p.catch) p.catch(function(e){ if(e && e.name === 'NotAllowedError'){ v.remove(); foto(); } });
      // fuori dallo schermo il video si ferma, per non consumare batteria
      if('IntersectionObserver' in window) new IntersectionObserver(function(e){ if(!v.isConnected) return; if(e[0].isIntersecting){ var q = v.play(); if(q && q.catch) q.catch(function(){}); } else v.pause(); }).observe(hb);
      var stop = el('button', 'hero-pausa', '❚❚'); stop.type = 'button'; stop.setAttribute('aria-label', 'Ferma il video');
      stop.addEventListener('click', function(){ v.remove(); stop.remove(); }); hb.parentNode.appendChild(stop);
      v.addEventListener('error', function(){ stop.remove(); });
    };
    if(document.readyState === 'complete') setTimeout(video, 300); else window.addEventListener('load', function(){ setTimeout(video, 300); });
  }

  // ---------- sezioni con foto in sottofondo che si alternano ----------
  function carosello(sec, foto, ritardo){
    if(!sec || sec.querySelector('.bg-car')) return;
    var bg = el('div', 'bg-car'); bg.setAttribute('aria-hidden', 'true');
    bg.innerHTML = foto.map(function(f, i){ return '<img alt="" data-src="img/foto/' + f + '.jpg"' + (i ? '' : ' class="on"') + '>'; }).join('');
    sec.classList.add('sec-foto'); sec.insertBefore(bg, sec.firstChild);
    var ims = $$('img', bg), k = 0, avviato = false;
    function avvia(){
      if(avviato) return; avviato = true;
      ims.forEach(function(i){ i.src = i.dataset.src; i.removeAttribute('data-src'); });
      if(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      setTimeout(function(){ setInterval(function(){
        var n = (k + 1) % ims.length; if(!ims[n].complete || !ims[n].naturalWidth) return;
        ims[k].classList.remove('on'); ims[n].classList.add('on'); k = n;
      }, 5500); }, ritardo || 0);
    }
    if('IntersectionObserver' in window){ var io = new IntersectionObserver(function(e){ if(e[0].isIntersecting){ avvia(); io.disconnect(); } }, {rootMargin:'300px'}); io.observe(sec); } else avvia();
  }
  carosello($('section.cosa'), ['fiori-05','sartoria-17','uncinetto-01','armocromia-01','pittura-05'], 1800);
  carosello($('section.trova'), ['cucito-01','ricamo-01','sartoria-giacca','lezione-02','uncinetto-02'], 3600);
})();
