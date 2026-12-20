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
    setTimeout(function(){ if(step === 1) vai(2); }, 250);   // scelta fatta: si passa da soli al regalo
  }); });

  // ---------- passo 2: corso e valore ----------
  function corsi(){ return [].slice.call(sel.options).map(function(o){ var a = []; try{ a = JSON.parse(o.dataset.amts || '[]'); }catch(e){} return {nome:o.text, amts:a}; }); }
  function etichetta(n){ return n === LIBERO ? 'Un corso a scelta' : n; }
  function scegliCorso(n){ for(var i = 0; i < sel.options.length; i++) if(sel.options[i].text === n){ sel.selectedIndex = i; } }
  function disegnaCorsi(){
    var box = document.getElementById('wzCorsi'), cur = sel.value, m = modello(), soloCorso = m && m.dataset.corso;
    box.innerHTML = corsi().filter(function(c){ return !soloCorso || c.nome === soloCorso; }).map(function(c){
      return '<button type="button" role="radio" class="btn' + (c.nome === cur ? '' : ' ghost') + '" aria-checked="' + (c.nome === cur) + '" data-c="' + c.nome.replace(/"/g,'&quot;') + '">' + etichetta(c.nome) + '</button>';
    }).join('');
    if(soloCorso) scegliCorso(soloCorso);
    var c = corsi()[sel.selectedIndex]; if(c && !imp.value && imp.dataset.libero !== '1' && c.amts.length) imp.value = c.amts[0];
    disegnaImporti();
  }
  function disegnaImporti(){
    var c = corsi()[sel.selectedIndex] || {amts:[]}, box = document.getElementById('wzImporti'), v = Number(imp.value) || 0;
    var lib = !c.amts.length || (v && c.amts.indexOf(v) < 0) || imp.dataset.libero === '1';
    box.innerHTML = c.amts.map(function(a){ return '<button type="button" role="radio" class="btn' + (!lib && a === v ? '' : ' ghost') + '" aria-checked="' + (!lib && a === v) + '" data-a="' + a + '">€ ' + a + '</button>'; }).join('')
      + (c.amts.length ? '<button type="button" role="radio" class="btn' + (lib ? '' : ' ghost') + '" aria-checked="' + lib + '" data-a="">Altro importo</button>' : '');
    document.getElementById('wzLibero').hidden = !lib;
    document.getElementById('wzImpNota').textContent = c.amts.length ? 'I valori proposti corrispondono ai pacchetti del corso.' : 'Scegli tu il valore: si potrà usare per qualsiasi corso.';
  }
  document.getElementById('wzCorsi').addEventListener('click', function(e){
    var b = e.target.closest('[data-c]'); if(!b) return;
    scegliCorso(b.dataset.c); var c = corsi()[sel.selectedIndex];
    imp.dataset.libero = ''; imp.value = c.amts.length ? c.amts[0] : ''; disegnaCorsi();
  });
  document.getElementById('wzImporti').addEventListener('click', function(e){
    var b = e.target.closest('[data-a]'); if(!b) return;
    if(b.dataset.a){ imp.value = b.dataset.a; imp.dataset.libero = ''; } else { imp.value = ''; imp.dataset.libero = '1'; }
    disegnaImporti(); if(!b.dataset.a) imp.focus();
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
    load.hidden = false;
    document.getElementById('wzBusta').href = 'regalo.html?p=' + G.enc(p);
    G.cartolina(p, {anteprima:true}).then(function(cv){ img.src = cv.toDataURL('image/jpeg', .85); load.hidden = true; })
      .catch(function(){ load.textContent = 'Anteprima non disponibile: puoi comunque inviare la richiesta.'; });
    var m = modello(), righe = [
      ['Grafica', m ? m.value.replace('Gift Card corso · ', 'Corso · ') : '', 1],
      ['Da usare per', etichetta(p.c), 2], ['Valore', G.eur(p.i), 2],
      ['Per', p.a, 3], ['Da parte di', p.d, 3], ['Dedica', p.t || '—', 3]];
    document.getElementById('wzRiep').innerHTML = righe.map(function(r){
      return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd><button type="button" data-vai="' + r[2] + '">Modifica</button></div>'; }).join('');
  }
  document.getElementById('wzRiep').addEventListener('click', function(e){ var b = e.target.closest('[data-vai]'); if(b) vai(+b.dataset.vai); });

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
    r.push('Consegna: ' + $('#g-cons').value, '', 'Anteprima della Gift Card: ' + new URL('regalo.html?p=' + G.enc(p), location.href).href, '', '(SITO-CREA-GIFT-CARD)');
    return r.join('\n');
  }
  document.getElementById('wzSend').addEventListener('click', function(){
    try{ if(window.goatcounter && window.goatcounter.count) window.goatcounter.count({path:'invio-gift-card', title:'invio-gift-card', event:true}); }catch(e){}
    var a = document.createElement('a'); a.href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(messaggio()); a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    document.getElementById('wzOk').hidden = false;
  });

  // ---------- controlli e navigazione ----------
  function controlla(n){
    if(n === 1 && !modello()) return 'Scegli una grafica per continuare.';
    if(n === 2){ var v = Number(imp.value); if(!(v >= 10)) return 'Indica un valore di almeno € 10.'; }
    if(n === 3){ if(!$('#g-a').value.trim()) return 'Scrivi a chi regali la Gift Card.'; if(!$('#g-da').value.trim()) return 'Scrivi da parte di chi è.'; }
    return '';
  }
  function vai(n){
    if(n > step){ for(var k = step; k < n; k++){ var e = controlla(k); if(e){ err.textContent = e; err.hidden = false; mostra(k); return; } } }
    err.hidden = true; mostra(n);
  }
  function mostra(n){
    step = n;
    $$('.wz-step').forEach(function(s){ s.hidden = +s.dataset.step !== n; });
    document.querySelectorAll('.wz-prog li').forEach(function(li){ var p = +li.dataset.p; li.className = p < n ? 'fatto' : p === n ? 'ora' : ''; });
    document.getElementById('wzBack').style.visibility = n === 1 ? 'hidden' : 'visible';
    document.getElementById('wzNext').hidden = n === N;
    if(n === 2) disegnaCorsi();
    if(n === 4) anteprima();
    var top = document.querySelector('.wz-prog'); if(top && top.getBoundingClientRect().top < 0) top.scrollIntoView({behavior:'smooth'});
    if(window.LCGiftPasso) window.LCGiftPasso(n);
  }
  document.getElementById('wzNext').addEventListener('click', function(){ vai(step + 1); });
  document.getElementById('wzBack').addEventListener('click', function(){ if(step > 1) vai(step - 1); });
  document.querySelectorAll('.wz-prog li').forEach(function(li){ li.addEventListener('click', function(){ var p = +li.dataset.p; if(p < step || !controlla(step)) vai(p); }); });
  f.addEventListener('submit', function(e){ e.preventDefault(); });
  f.addEventListener('keydown', function(e){ if(e.key === 'Enter' && e.target.tagName === 'INPUT'){ e.preventDefault(); if(step < N) vai(step + 1); } });

  // dal link della pagina di un corso (crea-gift-card.html?corso=Uncinetto) parte già con quella grafica
  imp.value = '';
  var q = new URLSearchParams(location.search).get('corso');
  if(q){ var r = $$('[name=modello_gift]').filter(function(x){ return x.dataset.corso === q; })[0]; if(r){ r.checked = true; scegliCorso(q); } }
  mostra(1);
})();
