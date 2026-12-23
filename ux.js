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

  // ---------- 5. prenotazione: una domanda per volta ----------
  // Le scelte arrivano dai menu del modulo (che aggiorna.py tiene allineati al Registro): qui cambia solo come si presentano.
  $$('form[data-booking]').forEach(function(f){
    var q = function(n){ return f.querySelector('[name="' + n + '"]'); };
    var sRich = q('richiesta'), sCorso = q('corso'), sOra = q('orario'), sPack = q('pacchetto'), sLiv = q('livello');
    if(!sRich || !sCorso || !sOra) return;
    var waBtn = f.querySelector('[data-via="wa"]'), priv = q('privacy');
    var fisso = PAG !== 'prenota.html' && sCorso.value ? sCorso.value : '';
    var lab = function(n){ var x = q(n); return x ? x.closest('label') : null; };
    var CONC = 'Da concordare con la segreteria';
    var TIPI = {corso:/prenotazione corso/i, prova:/prova/i, ws:/workshop/i, info:/informazioni/i, misura:/personalizzato/i};
    var FR = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
    if(sLiv && sLiv.options[0].value !== ''){ var nd = document.createElement('option'); nd.value = ''; nd.textContent = 'Non indicato'; sLiv.insertBefore(nd, sLiv.firstChild); sLiv.selectedIndex = 0; }

    function dati(o){ try{ return JSON.parse(o.dataset.x || '{}'); }catch(e){ return {}; } }
    function voci(){ return [].slice.call(sCorso.options).filter(function(o){ return o.value && o.value !== 'Da decidere insieme'; }); }
    function eWs(o){ return o.dataset.reg === 'ws' || /^workshop/i.test(o.value); }
    function eCorso(o){ return !eWs(o) && !/personalizzato|gift card/i.test(o.value); }
    // corso chiuso o senza orari nel Registro: non si propone finché non ha di nuovo dei turni
    function aperto(o){ return (dati(o).s || []).length > 0; }
    function haProva(o){ return eCorso(o) && aperto(o) && (dati(o).p || []).some(function(p){ return /prova gratuita/i.test(p); }); }
    function richiesta(t){ return [].slice.call(sRich.options).filter(function(o){ return TIPI[t].test(o.textContent) && (t !== 'ws' || /prenotazione/i.test(o.textContent)); })[0]; }
    function cerca(v){ return voci().filter(function(o){ return o.value === v; })[0]; }
    function giftOk(){ var a = $('footer a[href="gift-card.html"]'), li = a && a.closest('li'); return !!a && !(li || a).hidden; }

    var tipo = '', passi = ['cosa'], qui = 0;
    var testa = el('div', 'sp-testa', '<button type="button" class="sp-ind"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Indietro</button><span class="sp-n"></span><div class="sp-av" aria-hidden="true"><i></i></div>');
    var corpo = el('div', 'sp-corpo'), fine = el('div', 'sp-fine'); fine.hidden = true;
    var tel = el('p', 'sp-tel', 'Preferisci parlarne? <a href="tel:+393881626760" data-gc="modulo-telefono">Chiama 388 162 6760</a>');

    function scelta(v, t, d){ return '<button type="button" class="sp-op" data-v="' + esc(v) + '"><span><b>' + esc(t) + '</b>' + (d ? '<small>' + esc(d) + '</small>' : '') + '</span>' + FR + '</button>'; }
    function titolo(t){ return '<h2 class="sp-t" tabindex="-1">' + t + '</h2>'; }
    function giorni(o){ var G = []; (dati(o).s || []).forEach(function(s){ var g = s.split(' · ')[0].toLowerCase(); if(GIORNI.map(function(x){ return x.toLowerCase(); }).indexOf(g) >= 0 && G.indexOf(g) < 0) G.push(g); }); var t = G.length > 1 ? G.slice(0, -1).join(', ') + ' e ' + G[G.length - 1] : G[0] || ''; return t.charAt(0).toUpperCase() + t.slice(1); }

    var VISTE = {
      cosa: function(){
        var h, prova = richiesta('prova');
        if(fisso){
          var o = cerca(fisso);
          h = titolo('Cosa vuoi fare?') + (o && !aperto(o) ? '' : scelta('corso', 'Iscrivermi al corso', fisso)) +
            (prova && o && haProva(o) ? scelta('prova', 'Fare una prova gratuita', 'Se continui, conta come prima lezione') : '') +
            (o && !aperto(o) ? scelta('info', 'Essere avvisata/o quando riparte', 'Al momento non ci sono turni') : scelta('info', 'Chiedere informazioni', 'Ti rispondiamo su WhatsApp')) + scelta('altri', 'Vedere gli altri corsi');
        } else {
          var P = voci().filter(haProva).map(function(o){ return o.value.replace(/ per adulti/i, ''); });
          h = titolo('Cosa vuoi fare?') + scelta('corso', 'Seguire un corso', 'Una lezione a settimana, scegli tu il turno') +
            (prova && P.length ? scelta('prova', 'Fare una prova gratuita', P.join(' o ')) : '') +
            scelta('ws', 'Venire a un workshop', 'Poche ore, un progetto finito') + scelta('altro', 'Altro', 'Corso su misura, Gift Card o una domanda');
        }
        return h;
      },
      altro: function(){
        return titolo('Come possiamo aiutarti?') + scelta('info', 'Ho una domanda su un corso') + scelta('misura', 'Vorrei un corso su misura') +
          (giftOk() ? '<a class="sp-op" href="gift-card.html"><span><b>Voglio regalare un corso</b><small>Crea la Gift Card</small></span>' + FR + '</a>' : '');
      },
      corso: function(){
        var L = voci().filter(tipo === 'ws' ? eWs : tipo === 'prova' ? haProva : function(o){ return eCorso(o) && aperto(o); });
        if(!L.length && tipo !== 'ws') L = voci().filter(eCorso);
        return titolo(tipo === 'ws' ? 'Quale workshop?' : 'Quale corso?') + L.map(function(o){
          if(tipo === 'ws'){ var p = o.value.split(' – '), s = (dati(o).s || [])[0] || ''; return scelta(o.value, /prossimo evento/i.test(o.value) ? 'I prossimi' : p[0].replace(/^Workshop di /, ''), /prossimo evento/i.test(o.value) ? 'Avvisatemi quando ci sono nuove date' : s); }
          return scelta(o.value, o.value, giorni(o));
        }).join('') + (tipo === 'info' ? scelta('Da decidere insieme', 'Non so ancora', 'Aiutatemi a scegliere') : '');
      },
      quando: function(){
        var T = [].slice.call(sOra.options).map(function(o){ return o.value; }).filter(function(v){ return v && v !== CONC; }), G = {}, ord = [], h = '';
        T.forEach(function(v){ var p = v.split(' · '), g = p.shift(); if(!G[g]){ G[g] = []; ord.push(g); } G[g].push([v, p.join(' · ')]); });
        if(T.length > 6) h = ord.map(function(g){ return '<div class="sp-g"><b>' + esc(g) + '</b><div>' + G[g].map(function(x){ return '<button type="button" class="sp-ora" data-v="' + esc(x[0]) + '" aria-label="' + esc(x[0]) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div></div>'; }).join('');
        else h = T.map(function(v){ var p = v.split(' · '); return scelta(v, p[0], p.slice(1).join(' · ')); }).join('');
        return titolo('Quando vieni?') + h + scelta(CONC, 'Non so ancora', 'Decidiamo insieme');
      }
    };

    // ultimo passo: i campi veri del modulo, con i loro nomi
    var det = el('details', 'sp-piu', '<summary>Aggiungi altri dettagli (facoltativo)</summary>'), dentro = el('div', 'sp-piu-in');
    ['pacchetto','livello','partecipanti','data_inizio','email','ricontatto'].forEach(function(n){ if(lab(n)) dentro.appendChild(lab(n)); }); det.appendChild(dentro);
    if(q('email')) q('email').placeholder = '';
    fine.innerHTML = '<h2 class="sp-t" tabindex="-1">Come ti chiami?</h2><dl class="sp-riep"></dl>';
    ['nome','telefono','messaggio'].forEach(function(n){ if(lab(n)) fine.appendChild(lab(n)); });
    fine.appendChild(det); if(priv) fine.appendChild(priv.closest('label'));
    var err = el('p', 'wz-err'); err.hidden = true; err.setAttribute('role', 'alert'); fine.appendChild(err);
    fine.insertAdjacentHTML('beforeend', '<button type="button" class="sp-invia">Invia su WhatsApp</button><p class="sp-nota">Si apre WhatsApp con la richiesta già scritta: premi Invia nella chat. Ti richiamiamo per confermare il posto. Nessun pagamento online.</p><button type="button" class="sp-mail">Preferisco inviare una email</button>');

    var deposito = el('div'); deposito.hidden = true;
    $$('fieldset, .azioni, .nota, .ok-light', f).forEach(function(x){ if(x.parentNode === f) deposito.appendChild(x); });
    [deposito, testa, corpo, fine, tel].forEach(function(x){ f.appendChild(x); }); // il deposito va per primo: nel messaggio WhatsApp la richiesta precede i dati
    f.classList.add('pw-form', 'sp'); f.noValidate = true;

    function vuoi(t){ tipo = t; var o = richiesta(t); if(o) sRich.value = o.value; }
    function mettiCorso(v){
      if(v === 'Da decidere insieme' && ![].some.call(sCorso.options, function(o){ return o.value === v; })){ var o = document.createElement('option'); o.value = o.textContent = v; sCorso.appendChild(o); }
      sCorso.value = v; sCorso.dispatchEvent(new Event('change', {bubbles:true}));
      if(tipo !== 'corso'){ if(sPack) sPack.selectedIndex = -1; }
      if(tipo === 'info' || tipo === 'misura') sOra.selectedIndex = -1;
      if(tipo === 'ws') sOra.selectedIndex = 0;
      if(sPack) lab('pacchetto').hidden = tipo !== 'corso' || sPack.options.length <= 1;
    }
    function avanti(p){ passi = passi.slice(0, qui + 1).concat(p); qui++; mostra(true); }
    function quanti(){ // passi totali previsti per il percorso scelto
      var v = passi[qui]; if(v === 'dati') return passi.length;
      var resto = v === 'quando' ? 1 : v === 'corso' ? (tipo === 'ws' || tipo === 'info' ? 1 : 2) : v === 'altro' ? 2 : fisso ? 2 : 3;
      return qui + 1 + resto;
    }
    function riepilogo(){
      var R = [], v = sCorso.value, cosa = {corso:'Corso', prova:'Prova gratuita', ws:'Workshop', info:'Informazioni', misura:'Richiesta'}[tipo];
      R.push([cosa, tipo === 'misura' ? 'Corso su misura' : v.split(' – ')[0], passi.indexOf('corso') >= 0 ? 'corso' : 'cosa']);
      if(sOra.value && (tipo !== 'ws' || !/confermare/.test(sOra.value))) R.push(['Quando', sOra.value, tipo === 'ws' ? '' : 'quando']);
      $('.sp-riep', fine).innerHTML = R.map(function(r){ return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>' + (r[2] ? '<button type="button" data-torna="' + r[2] + '" aria-label="Cambia: ' + r[0].toLowerCase() + '">Cambia</button>' : '') + '</div>'; }).join('');
    }
    function mostra(muovi){
      var v = passi[qui], n = quanti(), ult = v === 'dati';
      $('.sp-n', testa).textContent = 'Passo ' + (qui + 1) + ' di ' + n; $('.sp-av i', testa).style.transform = 'scaleX(' + (qui + 1) / n + ')';
      $('.sp-ind', testa).hidden = qui === 0;
      corpo.hidden = ult; fine.hidden = !ult; err.hidden = true;
      if(ult) riepilogo(); else corpo.innerHTML = VISTE[v]();
      var ora = v === 'quando' ? sOra.value : v === 'corso' ? sCorso.value : v === 'cosa' ? tipo : '';
      if(ora && passi.length > qui + 1) $$('[data-v]', corpo).forEach(function(b){ if(b.dataset.v === ora) b.classList.add('scelto'); });
      if(muovi){ var t = $('.sp-t', ult ? fine : corpo); t.focus({preventScroll:true}); var y = f.getBoundingClientRect().top, nav = $('.nav'), alt = nav ? nav.offsetHeight : 0; if(y < alt || y > innerHeight * .5) scrollTo({top: scrollY + y - alt - 14, behavior: 'instant'}); }
    }
    function scegliCosa(v){
      if(v === 'altri'){ location.href = 'corsi.html'; return; }
      if(v === 'altro') return avanti(['altro']);
      vuoi(v);
      if(v === 'misura'){ var m = voci().filter(function(o){ return /personalizzato/i.test(o.value); })[0]; mettiCorso(m ? m.value : 'Da decidere insieme'); return avanti(['dati']); }
      if(fisso){ mettiCorso(fisso); return avanti([v === 'info' ? 'dati' : 'quando']); }
      avanti(['corso']);
    }
    corpo.addEventListener('click', function(e){
      var b = e.target.closest('[data-v]'); if(!b) return; var v = b.dataset.v, p = passi[qui];
      if(p === 'cosa' || p === 'altro') return scegliCosa(v);
      if(p === 'corso'){ mettiCorso(v); return avanti([tipo === 'ws' || tipo === 'info' ? 'dati' : 'quando']); }
      if(p === 'quando'){ sOra.value = v; avanti(['dati']); }
    });
    $('.sp-ind', testa).addEventListener('click', function(){ if(qui > 0){ qui--; mostra(true); } });
    fine.addEventListener('click', function(e){ var b = e.target.closest('[data-torna]'); if(b){ var i = passi.indexOf(b.dataset.torna); qui = i < 0 ? 0 : i; mostra(true); } });

    function manca(){
      var c = ['nome','telefono'].map(q); c.concat(priv).forEach(function(x){ if(x) x.removeAttribute('aria-invalid'); });
      if(!c[0].value.trim()) return [c[0], 'Scrivi nome e cognome.'];
      if(c[1].value.replace(/\D/g, '').length < 6) return [c[1], 'Scrivi un numero di telefono valido, così possiamo richiamarti.'];
      if(priv && !priv.checked) return [priv, 'Per inviare la richiesta serve il consenso alla privacy.'];
      return null;
    }
    function pronto(){ var m = manca(); if(!m){ err.hidden = true; return true; } err.textContent = m[1]; err.hidden = false; m[0].setAttribute('aria-invalid', 'true'); m[0].focus(); return false; }
    $('.sp-invia', fine).addEventListener('click', function(){ if(pronto() && waBtn){ if(f.requestSubmit) f.requestSubmit(waBtn); else waBtn.click(); } });
    $('.sp-mail', fine).addEventListener('click', function(){
      if(!pronto()) return; gc('invio-email-' + PAG.replace('.html', ''));
      location.href = 'mailto:info@labcreativo.it?subject=' + encodeURIComponent(sRich.value + ' – ' + sCorso.value) + '&body=' + encodeURIComponent(window.LCriepilogo ? window.LCriepilogo(f) : '');
    });
    f.addEventListener('keydown', function(e){ if(e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault(); });
    f.addEventListener('submit', function(e){ if(!e.submitter || e.submitter !== waBtn) e.preventDefault(); }, true);

    // arrivi diretti: prova gratuita dalle pagine dei corsi, ?prova=1, ?corso=Nome, ?ws=1 e pagina Workshop
    function vaiProva(){
      if(!richiesta('prova')) return; passi = ['cosa']; qui = 0; vuoi('prova');
      if(fisso){ mettiCorso(fisso); passi.push('quando'); } else passi.push('corso'); qui = 1; mostra(false);
    }
    window.LCPrenotaProva = vaiProva;
    document.addEventListener('click', function(e){ if(e.target.closest && e.target.closest('[data-prova]')) setTimeout(vaiProva, 0); });
    var qc = Q.get('corso');
    if(Q.get('prova') || /prova/.test(location.hash)) vaiProva();
    else if(!fisso && qc && cerca(qc)){ vuoi(eWs(cerca(qc)) ? 'ws' : 'corso'); mettiCorso(qc); passi = ['cosa', 'corso', tipo === 'ws' ? 'dati' : 'quando']; qui = 2; mostra(false); }
    else if(!fisso && (Q.get('ws') || PAG === 'workshop.html')){ vuoi('ws'); passi = ['cosa', 'corso']; qui = 1; mostra(false); }
    else mostra(false);

    // su telefono la barra in basso si ritira mentre si compila, per non coprire le scelte
    if('IntersectionObserver' in window) new IntersectionObserver(function(E){ document.documentElement.classList.toggle('in-modulo', E[0].isIntersecting); }, {rootMargin:'-35% 0px -35% 0px'}).observe(f);
  });

  // ---------- 6. domande frequenti (un'unica copia: quella della pagina Contatti) e recensioni ----------
  var dove = null;
  if(PAG === 'prenota.html') dove = $('#orari');
  else if(PAG === 'index.html') dove = $('section.dove');
  else if(hero) dove = $('#locandina') || $('#prenota + section');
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

  // ---------- apertura della home: foto vere del laboratorio che si alternano ----------
  var hb = $('.hero-bg');
  if(hb){
    var ims = $$('img', hb), k = 0, ferma = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var carica = function(){ $$('source[data-srcset]', hb).forEach(function(s){ s.srcset = s.dataset.srcset; s.removeAttribute('data-srcset'); }); ims.forEach(function(i){ if(i.dataset.src){ i.src = i.dataset.src; i.removeAttribute('data-src'); } }); };
    if(document.readyState === 'complete') setTimeout(carica, 600); else window.addEventListener('load', function(){ setTimeout(carica, 600); });
    if(!ferma && ims.length > 1) setInterval(function(){
      var n = (k + 1) % ims.length; if(!ims[n].complete || !ims[n].naturalWidth) return;
      ims[k].classList.remove('on'); ims[n].classList.add('on'); k = n;
    }, 5500);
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
