/* LabCreativo – Crea la tua Gift Card: percorso a passaggi (grafica, regalo, dedica, anteprima e invio su WhatsApp).
   Il messaggio ha le stesse righe che il Registro sa leggere (Contatti -> Buoni regalo -> Da richiesta del sito). */
(function(){
  var f = document.getElementById('wz'); if(!f || !window.LCGift) return;
  var G = window.LCGift, WA = '393881626760', step = 1, N = 4;
  var $ = function(s){ return f.querySelector(s); }, $$ = function(s){ return [].slice.call(f.querySelectorAll(s)); };
  var sel = $('#g-corso'), imp = $('#g-imp'), err = document.getElementById('wzErr');
  var LIBERO = 'Importo libero, da usare per un corso';

  // ---------- passo 1: grafica ----------
  $$('[data-tab]').forEach(function(t){ t.addEventListener('click', function(){
    $$('[data-tab]').forEach(function(o){ o.setAttribute('aria-selected', o === t); });
    $$('[data-panel]').forEach(function(p){ p.hidden = p.dataset.panel !== t.dataset.tab; });
  }); });
  function modello(){ return $('[name=modello_gift]:checked'); }
  $$('[name=modello_gift]').forEach(function(r){ r.addEventListener('change', function(){
    scegliCorso(r.dataset.corso || LIBERO); imp.value = ''; imp.dataset.libero = '';
    setTimeout(function(){ if(step === 1) vai(2); }, 200);   // scelta fatta: si passa da soli al regalo
  }); });

  // ---------- passo 2: corso e valore ----------
  function corsi(){ return [].slice.call(sel.options).map(function(o){ var a = []; try{ a = JSON.parse(o.dataset.amts || '[]'); }catch(e){} return {nome:o.text, amts:a}; }); }
  function etichetta(n){ return n === LIBERO ? 'Un corso a scelta' : n; }
  function scegliCorso(n){ for(var i = 0; i < sel.options.length; i++) if(sel.options[i].text === n){ sel.selectedIndex = i; } }
  // nome dei pacchetti accanto ai prezzi: si legge dal listino nella pagina del corso, che ogni notte viene aggiornata dal Registro
  var PAG = {'Sartoria e Moda':'sartoria','Cucito base':'cucito-base','Riparazioni sartoriali':'riparazioni-sartoriali','Uncinetto':'uncinetto-base','Amigurumi':'amigurumi','Acquerello per adulti':'acquerello','Pittura a olio':'pittura-olio','Ricamo':'ricamo'}, NOMI = {};
  function pacchetti(n){
    if(!PAG[n] || NOMI[n] || !window.fetch) return;
    NOMI[n] = {};
    fetch(PAG[n] + '.html').then(function(r){ return r.ok ? r.text() : ''; }).then(function(t){
      [].forEach.call(new DOMParser().parseFromString(t, 'text/html').querySelectorAll('.listino > div'), function(d){
        var v = d.querySelector('span'), b = d.querySelector('b'); if(!v || !b) return;
        var k = parseFloat(b.textContent.replace(/\./g, '').replace(',', '.')); if(!(k > 0)) return;
        NOMI[n][k] = (NOMI[n][k] ? NOMI[n][k] + ' oppure ' : '') + v.textContent.trim();
      });
      if(sel.value === n && step === 2) disegnaImporti();
    }).catch(function(){});
  }
  function radio(cls, on, attr, testo){ return '<button type="button" role="radio" class="' + cls + '" aria-checked="' + !!on + '" ' + attr + '>' + testo + '</button>'; }
  // riga con la grafica scelta e il tasto per cambiarla
  function disegnaScelta(){
    var m = modello(); if(!m) return;
    $$('[data-scelta]').forEach(function(d){
      d.innerHTML = '<img src="' + esc(m.parentNode.querySelector('img').getAttribute('src')) + '" alt=""><span>' + esc(m.dataset.corso ? 'Corso di ' + m.dataset.corso : m.value.replace(/^Modello \d+ · /, 'Grafica ')) + '</span><button type="button" data-vai="1">Cambia</button>';
    });
  }
  function disegnaCorsi(){
    var box = document.getElementById('wzCorsi'), m = modello(), soloCorso = m && m.dataset.corso;
    if(soloCorso) scegliCorso(soloCorso);
    box.hidden = document.getElementById('wzLabCorsi').hidden = !!soloCorso;   // la cartolina di un corso vale già per quel corso
    box.innerHTML = soloCorso ? '' : corsi().map(function(c){ return radio('wz-c', c.nome === sel.value, 'data-c="' + esc(c.nome) + '"', esc(etichetta(c.nome))); }).join('');
    var c = corsi()[sel.selectedIndex]; if(c && !imp.value && imp.dataset.libero !== '1' && c.amts.length) imp.value = c.amts[0];
    disegnaImporti();
  }
  function disegnaImporti(){
    var c = corsi()[sel.selectedIndex] || {nome:'', amts:[]}, box = document.getElementById('wzImporti'), v = Number(imp.value) || 0;
    pacchetti(c.nome);
    var lib = !c.amts.length || (v && c.amts.indexOf(v) < 0) || imp.dataset.libero === '1', nomi = NOMI[c.nome] || {};
    box.hidden = !c.amts.length;
    box.innerHTML = !c.amts.length ? '' : c.amts.map(function(a){ return radio('wz-v', !lib && a === v, 'data-a="' + a + '"', '<b>€ ' + a + '</b>' + (nomi[a] ? '<span>' + esc(nomi[a]) + '</span>' : '')); }).join('')
      + radio('wz-v', lib, 'data-a=""', '<b>Altro</b><span>Scegli tu l\'importo</span>');
    document.getElementById('wzLibero').hidden = !lib;
    document.getElementById('wzImpNota').textContent = c.nome === 'Un workshop' ? 'Sono i prezzi dei prossimi workshop.' : c.amts.length ? '' : 'Si potrà usare per qualsiasi corso.';
  }
  document.getElementById('wzCorsi').addEventListener('click', function(e){
    var b = e.target.closest('[data-c]'); if(!b) return;
    scegliCorso(b.dataset.c); var c = corsi()[sel.selectedIndex];
    imp.dataset.libero = ''; imp.value = c.amts.length ? c.amts[0] : ''; disegnaCorsi();
    var o = document.querySelector('#wzCorsi [aria-checked=true]'); if(o) o.focus({preventScroll:true});
  });
  document.getElementById('wzImporti').addEventListener('click', function(e){
    var b = e.target.closest('[data-a]'); if(!b) return;
    err.hidden = true; if(b.dataset.a){ imp.value = b.dataset.a; imp.dataset.libero = ''; } else { imp.value = ''; imp.dataset.libero = '1'; }
    disegnaImporti(); if(!b.dataset.a) imp.focus(); else { var o = document.querySelector('#wzImporti [aria-checked=true]'); if(o) o.focus({preventScroll:true}); }
  });

  // ---------- passo 3: dedica ----------
  var ded = $('#g-ded');
  ded.addEventListener('input', function(){ document.getElementById('wzConta').textContent = ded.value.length + ' / 450 caratteri'; });

  // ---------- passo 4: anteprima ----------
  function pacchetto(){
    var m = modello();
    return {m: m ? m.dataset.src.split('/').pop() : '', i: Number(imp.value) || 0, c: sel.value, d: $('#g-da').value.trim(), a: $('#g-a').value.trim(), t: ded.value.trim()};
  }
  function esc(t){ return String(t).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function anteprima(){
    var p = pacchetto(), img = document.getElementById('wzImg'), load = document.getElementById('wzLoad');
    load.hidden = false; document.getElementById('wzImg').removeAttribute('src');
    document.getElementById('wzBusta').href = 'regalo.html?p=' + G.enc(p);
    G.cartolina(p, {anteprima:true}).then(function(cv){ img.src = cv.toDataURL('image/jpeg', .85); load.hidden = true; })
      .catch(function(){ load.textContent = 'Anteprima non disponibile: puoi comunque inviare la richiesta.'; });
    var m = modello(), righe = [
      ['Valore', G.eur(p.i) + ' · ' + etichetta(p.c), 2],
      ['Nomi', 'Per ' + p.a + ', da parte di ' + p.d, 3],
      ['Dedica', p.t || 'Nessuna dedica', 3],
      ['Grafica', m ? m.value.replace('Gift Card corso · ', 'Corso · ').replace(/^Modello \d+ · /, '') : '', 1]];
    document.getElementById('wzRiep').innerHTML = righe.map(function(r){
      return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd><button type="button" data-vai="' + r[2] + '" aria-label="Modifica ' + r[0].toLowerCase() + '">Modifica</button></div>'; }).join('');
  }
  f.addEventListener('click', function(e){ var b = e.target.closest('[data-vai]'); if(b) vai(+b.dataset.vai); });

  function messaggio(){
    var p = pacchetto(), m = modello(), tel = $('#g-tel').value.trim();
    var r = ['Buongiorno LabCreativo! Richiesta Gift Card dal sito:', '',
      'Modello cartolina: ' + (m ? m.value : ''),
      'Da usare per: ' + p.c,
      'Quota: € ' + p.i,
      'Da parte di: ' + p.d,
      'Per: ' + p.a];
    if(p.t) r.push('Dedica: ' + p.t.replace(/\s*\n\s*/g, ' '));
    if(tel) r.push('Il tuo telefono: ' + tel);
    r.push('Consegna: ' + $('[name=consegna]:checked').value, '', 'Anteprima della Gift Card: ' + new URL('regalo.html?p=' + G.enc(p), location.href).href, '', '(SITO-CREA-GIFT-CARD)');
    return r.join('\n');
  }
  document.getElementById('wzSend').addEventListener('click', function(){
    try{ if(window.goatcounter && window.goatcounter.count) window.goatcounter.count({path:'invio-gift-card', title:'invio-gift-card', event:true}); }catch(e){}
    var a = document.createElement('a'); a.href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(messaggio()); a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    var ok = document.getElementById('wzOk'); ok.hidden = false; ok.scrollIntoView({block:'center'});
  });

  // ---------- controlli e navigazione ----------
  function controlla(n){
    if(n === 1 && !modello()) return 'Scegli una grafica per continuare.';
    if(n === 2){ var v = Number(imp.value); if(!(v >= 10)) return 'Indica un valore di almeno € 10.'; }
    if(n === 3){ if(!$('#g-a').value.trim()) return 'Scrivi a chi regali la Gift Card.'; if(!$('#g-da').value.trim()) return 'Scrivi da parte di chi è.'; }
    return '';
  }
  // il campo da correggere: messaggio subito sotto e cursore già dentro
  function campo(n){ return n === 2 ? (document.getElementById('wzLibero').hidden ? null : imp) : n === 3 ? ($('#g-a').value.trim() ? $('#g-da') : $('#g-a')) : null; }
  function segna(n, testo){
    var c = campo(n), dove = c ? c.closest('label') : null;
    if(dove) dove.appendChild(err); else f.insertBefore(err, document.getElementById('wzOk'));
    $$('[aria-invalid]').forEach(function(x){ x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); });
    err.textContent = testo; err.hidden = !testo;
    if(testo && c){ c.setAttribute('aria-invalid', 'true'); c.setAttribute('aria-describedby', 'wzErr'); c.focus(); }
  }
  f.addEventListener('input', function(e){ if(e.target.getAttribute('aria-invalid')) segna(0, ''); });
  function vai(n){
    if(n > step){ for(var k = step; k < n; k++){ var e = controlla(k); if(e){ if(k !== step) passa(k); segna(k, e); return; } } }
    segna(0, ''); if(n !== step) passa(n);
  }
  // ogni passo entra nella cronologia: il tasto indietro del telefono torna al passo prima, senza perdere quello che si è scritto
  function passa(n){ try{ history.pushState({wz:n, da:step}, ''); }catch(e){} mostra(n, true); }
  window.addEventListener('popstate', function(e){ if(e.state && e.state.wz){ segna(0, ''); mostra(e.state.wz, true); } });
  function mostra(n, muovi){
    step = n;
    $$('.wz-step').forEach(function(s){ s.hidden = +s.dataset.step !== n; });
    document.querySelectorAll('.wz-prog li').forEach(function(li){ var p = +li.dataset.p; li.className = p < n ? 'fatto' : p === n ? 'ora' : ''; var b = li.querySelector('button'); if(p === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    document.getElementById('wzBack').hidden = n === 1;
    document.getElementById('wzNext').hidden = n === N || (n === 1 && !modello());
    document.getElementById('wzSend').hidden = n !== N;
    document.getElementById('wzOk').hidden = true;
    f.classList.toggle('senza-nav', n === 1 && !modello());
    disegnaScelta();
    if(n === 2) disegnaCorsi();
    if(n === 4) anteprima();
    if(muovi){
      var top = document.querySelector('.wz-prog'), nav = document.querySelector('.nav');
      window.scrollTo(0, Math.max(0, top.getBoundingClientRect().top + window.pageYOffset - (nav ? nav.offsetHeight : 0) - 14));
      var t = $('.wz-step:not([hidden]) .wz-t'); if(t){ t.tabIndex = -1; t.focus({preventScroll:true}); }
    }
    if(window.LCGiftPasso) window.LCGiftPasso(n);
  }
  document.getElementById('wzNext').addEventListener('click', function(){ vai(step + 1); });
  document.getElementById('wzBack').addEventListener('click', function(){ if(step < 2) return; var s = history.state; if(s && s.da === step - 1) history.back(); else vai(step - 1); });
  document.querySelectorAll('.wz-prog li').forEach(function(li){ li.addEventListener('click', function(){ vai(+li.dataset.p); }); });
  f.addEventListener('submit', function(e){ e.preventDefault(); });
  f.addEventListener('keydown', function(e){ if(e.key === 'Enter' && e.target.tagName === 'INPUT'){ e.preventDefault(); if(step < N) vai(step + 1); } });

  // dal link della pagina di un corso (crea-gift-card.html?corso=Uncinetto) parte già con quella grafica
  imp.value = '';
  var q = new URLSearchParams(location.search).get('corso');
  if(q){ var r = $$('[name=modello_gift]').filter(function(x){ return x.dataset.corso === q; })[0]; if(r){ r.checked = true; scegliCorso(q); } }
  // dalla pagina Gift Card: ?m=<file della cartolina> parte dal passo 2 con quella grafica, ?g=natale apre le grafiche di Natale
  var u = new URLSearchParams(location.search), via = u.get('m'), scelta = via && $$('[name=modello_gift]').filter(function(x){ return x.dataset.src.split('/').pop() === via; })[0];
  var pan = scelta ? scelta.closest('[data-panel]').dataset.panel : u.get('g');
  if(pan && $('[data-tab="' + (pan === 'natale' ? 'natale' : 'corsi') + '"]')) $('[data-tab="' + (pan === 'natale' ? 'natale' : 'corsi') + '"]').click();
  if(scelta){ scelta.checked = true; scegliCorso(scelta.dataset.corso || LIBERO); }
  try{ history.replaceState({wz:scelta ? 2 : 1}, ''); }catch(e){}
  mostra(scelta ? 2 : 1);
})();
