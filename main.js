/* LabCreativo – realizzato da Studio Creativo Roma (https://studiocreativoroma.com) */
/* LabCreativo – interazioni condivise */
(function(){
  var WA='393881626760';
  // altezza della barra in alto, per far riempire lo schermo all'apertura della home
  try{var navEl=document.querySelector('.nav');if(navEl){var setNav=function(){document.documentElement.style.setProperty('--navh',navEl.offsetHeight+'px')};setNav();window.addEventListener('resize',setNav);}}catch(e){}
  // elementi a tempo: data-fino="AAAA-MM-GG" li toglie dal giorno dopo (es. "Regala un corso" fino a Natale)
  try{var oggi=new Date(),oggiISO=oggi.getFullYear()+'-'+('0'+(oggi.getMonth()+1)).slice(-2)+'-'+('0'+oggi.getDate()).slice(-2);[].forEach.call(document.querySelectorAll('[data-fino]'),function(e){if(oggiISO>e.getAttribute('data-fino'))e.remove();});}catch(e){}
  var preview=false; try{preview=window.self!==window.top}catch(e){preview=true}

  // codice della pagina per riconoscere da dove arrivano i messaggi WhatsApp (es. SITO-SARTORIA)
  var PAG=(location.pathname.split('/').pop()||'index.html').replace(/\.html$/,'')||'index';
  var CODICE='SITO-'+(PAG==='index'?'HOME':PAG.toUpperCase());

  // statistiche GoatCounter (labcreativo.goatcounter.com): visite e tocchi sui pulsanti, senza cookie.
  // Non conta l'anteprima (github.io) né chi apre il sito con #interno (Giorgio e Annunziata).
  var gcSkip=preview||/github\.io$/.test(location.hostname)||location.hostname==='localhost';
  try{ if(/(^|[#&?])interno\b/.test(location.hash+location.search)){localStorage.setItem('skipgc','t');history.replaceState(null,'',location.pathname);} if(localStorage.getItem('skipgc')==='t') gcSkip=true; }catch(e){}
  if(!gcSkip){var g=document.createElement('script');g.async=true;g.src='//gc.zgo.at/count.js';g.dataset.goatcounter='https://labcreativo.goatcounter.com/count';document.head.appendChild(g);}
  function gc(n){try{if(window.goatcounter&&window.goatcounter.count)window.goatcounter.count({path:n,title:n,event:true});}catch(e){}}
  document.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('a,button'); if(!a) return;
    if(a.dataset.gc) return gc(a.dataset.gc);
    var h=a.getAttribute('href')||'';
    if(/eventbrite\./.test(h)) gc('workshop-prenota');
    else if(/whatsapp\.com\/channel/.test(h)) gc('clic-canale');
    else if(/wa\.me/.test(h)) gc(a.closest('.ws,.wc')?(/attesa/i.test(a.textContent)?'workshop-attesa':'workshop-prenota'):'clic-whatsapp');
    else if(/gift-card\.html/.test(h)) gc('clic-buono');
    else if(a.hasAttribute('data-prova')) gc('clic-prova');
    else if(/#orari$/.test(h)) gc('clic-orari');
  },true);

  // menu mobile
  var bg=document.getElementById('burger'),mn=document.getElementById('menu');
  if(bg){bg.addEventListener('click',function(){var o=mn.classList.toggle('open');bg.setAttribute('aria-expanded',o)});}
  // contenuti a tempo
  var oggi=new Date();oggi.setHours(0,0,0,0);
  document.querySelectorAll('[data-until]').forEach(function(el){var p=el.dataset.until.split('-');if(oggi>new Date(+p[0],p[1]-1,+p[2]))el.hidden=true;});
  var wl=document.querySelector('.ws-list');if(wl&&!wl.querySelector('.ws:not([hidden])')){var v=document.querySelector('.ws-vuoto');if(v)v.hidden=false;}
  // nastro scorrevole
  var tr=document.getElementById('track'); if(tr) tr.innerHTML+=tr.innerHTML;

  // filtri (corsi e gallery)
  document.querySelectorAll('[data-filter]').forEach(function(g){
    var box=document.querySelector(g.dataset.filter),attr=g.dataset.attr,all=g.dataset.all,cnt=document.getElementById('gCount');
    // gallery: poche foto alla volta, con "Vedi altre"; in "Tutto" le foto sono mescolate tra i temi
    var passo=box.id==='masonry'?20:0,lim=passo,ora=all,piu=null;
    if(passo){
      var gr={},ord=[];[].forEach.call(box.children,function(el){var k=el.dataset[attr];if(!gr[k]){gr[k]=[];ord.push(k)}gr[k].push(el)});
      for(var gi=0,resta=true;resta;gi++){resta=false;ord.forEach(function(k){if(gr[k][gi]){box.appendChild(gr[k][gi]);resta=true}})}
      piu=document.createElement('button');piu.type='button';piu.className='btn g-piu';piu.dataset.gc='gallery-altre';
      piu.addEventListener('click',function(){lim+=passo;apply(ora)});
      box.parentNode.insertBefore(piu,box.nextSibling);
    }
    function apply(f){
      g.querySelectorAll('button').forEach(function(x){x.setAttribute('aria-pressed',x.dataset.f===f)});
      var n=0;[].forEach.call(box.children,function(el){var ok=f===all||el.dataset[attr]===f;if(ok)n++;el.hidden=!ok||(passo>0&&n>lim)});
      if(cnt) cnt.textContent=passo&&n>lim?lim+' di '+n+' foto':n+' foto';
      if(piu){piu.hidden=n<=lim;piu.textContent='Vedi altre foto ('+(n-lim)+')'}
    }
    g.addEventListener('click',function(e){var b=e.target.closest('button'); if(b){lim=passo;ora=b.dataset.f;apply(ora)}});
    var h=(location.hash||'').slice(1); if(h && g.querySelector('[data-f="'+h+'"]')){ora=h;apply(h)} else if(passo) apply(all);
  });

  // modulo prenotazione: turni e pacchetti in base al corso
  function opt(v){var o=document.createElement('option');o.textContent=v;return o}
  document.querySelectorAll('[data-booking]').forEach(function(f){
    var c=f.querySelector('[data-corso]'),o=f.querySelector('[data-orario]'),p=f.querySelector('[data-pack]');
    c.addEventListener('change',function(){
      var x={s:[],p:[]}; try{x=JSON.parse(c.selectedOptions[0].dataset.x||'{}')}catch(e){}
      o.innerHTML=''; if((x.s||[]).length>1){var v=opt('Scegli il giorno');v.value='';o.appendChild(v)} (x.s||[]).forEach(function(s){o.appendChild(opt(s))}); o.appendChild(opt('Da concordare con la segreteria'));
      p.innerHTML=''; p.appendChild(opt('Vorrei un consiglio')); (x.p||[]).forEach(function(s){p.appendChild(opt(s))});
    });
  });
  document.querySelectorAll('[data-prova]').forEach(function(a){a.addEventListener('click',function(){
    var s=document.querySelector('#prenota select[name=richiesta]'); if(s) s.value='Lezione di prova gratuita';
  })});

  // riepilogo per WhatsApp
  function labelOf(el){var l=el.closest('label'); if(!l) return el.name; var t=l.childNodes[0]; return (t&&t.nodeType===3?t.textContent:el.name).replace('*','').trim()}
  function riepilogo(f){
    var tipo=(f.querySelector('[name=tipo]')||{}).value||'Richiesta';
    // nella prenotazione il titolo segue la scelta fatta: prova gratuita, corso, workshop o informazioni
    var ric=f.hasAttribute('data-booking')&&f.querySelector('[name=richiesta]'); if(ric&&ric.value) tipo=ric.value;
    var righe=['Buongiorno LabCreativo! '+tipo+' dal sito:',''];
    [].forEach.call(f.elements,function(el){
      if(!el.name||el.type==='hidden'||el.name==='website'||el.name==='privacy'||el.type==='submit') return;
      if(el.type==='radio'&&!el.checked) return;
      var v=(el.value||'').trim(); if(!v) return;
      if(ric&&el===ric) return; // è già nel titolo
      var lab=el.type==='radio'?'Modello cartolina':labelOf(el);
      if(el.name==='importo'){lab='Quota';v='€ '+v;}
      righe.push(lab+': '+v);
    });
    if(f._pacchetto&&window.LCGift) righe.push('','Anteprima della Gift Card: '+new URL('regalo.html?p='+window.LCGift.enc(f._pacchetto()),location.href).href);
    righe.push('','('+CODICE+')');
    return righe.join('\n');
  }
  window.LCriepilogo=riepilogo;
  function avviso(f,txt){var m=f.querySelector('.ok-light'); if(m){m.textContent=txt; m.hidden=false}}
  document.querySelectorAll('[data-form]').forEach(function(f){
    f.addEventListener('submit',function(e){
      var via=(e.submitter&&e.submitter.dataset.via)||'mail';
      var mail=f.querySelector('[name=email]');
      if(via==='wa'){
        e.preventDefault();
        gc('invio-'+((f.querySelector('[name=tipo]')||{}).value||'modulo').toLowerCase().replace(/[^a-z0-9]+/g,'-'));
        var url='https://wa.me/'+WA+'?text='+encodeURIComponent(riepilogo(f));
        var a=document.createElement('a'); a.href=url; a.target='_blank'; a.rel='noopener'; document.body.appendChild(a); a.click(); a.remove();
        avviso(f,'Si apre WhatsApp con il riepilogo: controlla e premi Invia nella chat.');
        return;
      }
      // email: si apre l'app di posta con il messaggio già scritto (il sito è statico, non spedisce da solo)
      e.preventDefault();
      var tipo=((f.querySelector('[name=tipo]')||{}).value||'Richiesta');
      gc('invio-email-'+tipo.toLowerCase().replace(/[^a-z0-9]+/g,'-'));
      location.href='mailto:info@labcreativo.it?subject='+encodeURIComponent(tipo+' dal sito')+'&body='+encodeURIComponent(riepilogo(f));
      avviso(f,'Si apre la tua app di posta con il messaggio già scritto: premi Invia.');
    });
  });

  // gift card: anteprima e importi
  var gf=document.querySelector('[data-gift]');
  if(gf){
    var img=document.getElementById('gPrevImg'),amt=document.getElementById('gPrevAmt'),to=document.getElementById('gPrevTo'),cr=document.getElementById('gPrevCorso');
    var imp=gf.querySelector('[name=importo]');
    var tabs=gf.querySelectorAll('[data-gtab]');
    tabs.forEach(function(t){t.addEventListener('click',function(){
      tabs.forEach(function(o){var on=o===t;o.setAttribute('aria-selected',on);document.getElementById(o.dataset.gtab).hidden=!on;});
      var pan=document.getElementById(t.dataset.gtab);
      if(!pan.querySelector('[name=modello_gift]:checked')){var r=pan.querySelector('[name=modello_gift]');if(r){r.checked=true;r.dispatchEvent(new Event('change',{bubbles:true}));}}
    });});
    function pacchetto(){
      var r=gf.querySelector('[name=modello_gift]:checked'),v=function(n){var e=gf.querySelector('[name='+n+']');return e?e.value.trim():''};
      return {m:r?r.dataset.src.split('/').pop():'',i:Number(v('importo'))||0,c:v('corso'),d:v('mittente'),a:v('destinatario'),t:v('dedica')};
    }
    gf._pacchetto=pacchetto;
    var big=document.getElementById('gPrevBig'),tmr=null,giro=0;
    function disegna(){
      if(!window.LCGift) return; var p=pacchetto(); if(big) big.href='regalo.html?p='+window.LCGift.enc(p);
      clearTimeout(tmr);
      tmr=setTimeout(function(){var n=++giro;window.LCGift.cartolina(p,{anteprima:true}).then(function(cv){if(n===giro)img.src=cv.toDataURL('image/jpeg',.82);}).catch(function(){var r=gf.querySelector('[name=modello_gift]:checked');if(r)img.src=r.dataset.src;});},250);
    }
    function upd(){
      disegna();
      amt.textContent='€ '+(imp.value||'—');
      var d=gf.querySelector('[name=destinatario]').value.trim(); to.textContent=d?('per '+d):'per chi ami';
      cr.textContent=gf.querySelector('[name=corso]').value;
      gf.querySelectorAll('[data-amt]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.amt===imp.value)});
      var lb=gf.querySelector('[data-libero]');if(lb)lb.setAttribute('aria-pressed',!gf.querySelector('[data-amt][aria-pressed=true]'));
    }
    var box=gf.querySelector('.importi'),sel=gf.querySelector('[name=corso]');
    function importi(){
      var o=sel.options[sel.selectedIndex],L=[];try{L=JSON.parse(o.dataset.amts||'[]')}catch(e){}
      box.innerHTML=L.map(function(v){return '<button type="button" data-amt="'+v+'">€ '+v+'</button>'}).join('')+'<button type="button" data-libero>Importo libero</button>';
      if(L.length&&L.indexOf(+imp.value)<0) imp.value=L[0];
      if(!L.length){imp.value='';}
      upd();
    }
    box.addEventListener('click',function(ev){var b=ev.target.closest('button');if(!b)return;
      if(b.hasAttribute('data-libero')){imp.value='';imp.focus();}else{imp.value=b.dataset.amt;}upd();});
    sel.addEventListener('change',function(){var c=gf.querySelector('[name=modello_gift][data-corso="'+sel.value+'"]');var cur=gf.querySelector('[name=modello_gift]:checked');if(c&&(!cur||cur.dataset.corso))c.checked=true;importi();});
    gf.querySelectorAll('[name=modello_gift][data-corso]').forEach(function(r){r.addEventListener('change',function(){if(r.checked){for(var i=0;i<sel.options.length;i++){if(sel.options[i].text===r.dataset.corso){sel.selectedIndex=i;importi();break;}}}})});
    gf.addEventListener('input',upd); gf.addEventListener('change',upd);
    importi();
  }

  // riquadro WhatsApp
  var wb=document.getElementById('waBtn'),wx=document.getElementById('waBox');
  if(wb&&wx){
    function waSet(o){wx.hidden=!o;wb.setAttribute('aria-expanded',o);if(o)document.getElementById('waMsg').focus();}
    wb.addEventListener('click',function(e){e.stopPropagation();waSet(wx.hidden)});
    document.getElementById('waClose').addEventListener('click',function(){waSet(false)});
    document.addEventListener('click',function(e){if(!wx.hidden&&!wx.contains(e.target))waSet(false)});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!wx.hidden)waSet(false)});
    document.getElementById('waForm').addEventListener('submit',function(e){e.preventDefault();
      var t=(document.getElementById('waMsg').value.trim()||'Buongiorno LabCreativo!')+' ('+CODICE+')';gc('clic-whatsapp');
      var a=document.createElement('a');a.href='https://wa.me/'+WA+'?text='+encodeURIComponent(t);a.target='_blank';a.rel='noopener';document.body.appendChild(a);a.click();a.remove();waSet(false);});
  }

  // finestra email
  var md=document.getElementById('mailDlg');
  document.querySelectorAll('[data-open-mail]').forEach(function(b){b.addEventListener('click',function(){md.showModal()})});
  document.querySelectorAll('[data-close-mail]').forEach(function(b){b.addEventListener('click',function(){md.close()})});
  if(md) md.addEventListener('click',function(e){if(e.target===md)md.close()});

  // lightbox (foto e locandine)
  var lb=document.getElementById('lb'); if(!lb) return;
  var ph=document.getElementById('lbPh'),cap=document.getElementById('lbCap'),set=[],i=0;
  function show(){var b=set[i];
    ph.className='ph has-img'; ph.innerHTML='<img src="'+b.dataset.img+'" alt="">';
    cap.textContent=b.dataset.cap+(set.length>1?'  ·  '+(i+1)+'/'+set.length:'');
    document.getElementById('lbPrev').hidden=document.getElementById('lbNext').hidden=set.length<2;
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest('[data-gallery] button[data-img]'); if(!b) return;
    set=[].filter.call(b.closest('[data-gallery]').querySelectorAll('button[data-img]'),function(x){return !x.hidden});
    i=set.indexOf(b); show(); lb.showModal();
  });
  document.getElementById('lbPrev').onclick=function(){i=(i-1+set.length)%set.length;show()};
  document.getElementById('lbNext').onclick=function(){i=(i+1)%set.length;show()};
  document.getElementById('lbClose').onclick=function(){lb.close()};
  lb.addEventListener('click',function(e){if(e.target===lb)lb.close()});
  lb.addEventListener('keydown',function(e){if(e.key==='ArrowLeft')document.getElementById('lbPrev').click();if(e.key==='ArrowRight')document.getElementById('lbNext').click()});
})();

/* LabCreativo – pannello di controllo del Registro (config.json, aggiornato ogni notte):
   sezioni accese/spente, corsi nascosti, avviso in evidenza, titolo e sottotitolo della home */
(function(){
  if(!window.fetch) return;
  var pag=(location.pathname.split('/').pop()||'index.html');
  function nascondi(el){ if(el){ el.hidden=true; el.style.display='none'; } }
  function link(sel){ document.querySelectorAll(sel).forEach(function(a){ nascondi(a.closest('li')||a); }); }
  function fascia(testo, href){
    var d=document.createElement('div'); d.className='avviso-top'; d.setAttribute('role','status');
    d.style.cssText='background:#3b2a20;color:#fff;padding:10px 16px;text-align:center;font-size:15px;line-height:1.45;position:relative;z-index:50';
    var t=document.createElement(href?'a':'span'); t.textContent=testo;
    if(href){ t.href=href; t.style.cssText='color:#fff;text-decoration:underline'; if(/^https:/.test(href)){ t.target='_blank'; t.rel='noopener'; } }
    d.appendChild(t); document.body.insertBefore(d, document.body.firstChild);
  }
  function oggiISO(){ var d=new Date(); return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); }
  fetch('config.json',{cache:'no-store'}).then(function(r){ return r.ok?r.json():null; }).then(function(C){
    if(!C) return;
    var S=C.sezioni||{};
    if(S.canale===false) link('a[href*="whatsapp.com/channel"]');
    if(S.buono===false){ link('a[href="gift-card.html"],a[href^="gift-card.html#"],a[href^="crea-gift-card.html"]'); if(pag==='gift-card.html'||pag==='crea-gift-card.html') fascia('Le Gift Card al momento non sono disponibili: scrivici su WhatsApp per informazioni.', ''); }
    if(S.collabora===false){ nascondi(document.getElementById('collabora')); link('a[href$="#collabora"]'); }
    if(S.prova===false){ document.querySelectorAll('option').forEach(function(o){ if(/prova gratuita/i.test(o.textContent)) o.remove(); }); document.querySelectorAll('[data-prova]').forEach(nascondi); }
    (C.corsiOff||[]).forEach(function(c){
      link('a[href="'+c.pagina+'"]');
      document.querySelectorAll('select[data-corso] option').forEach(function(o){ if(o.value===c.voce) o.remove(); });
      if(pag===c.pagina) fascia('Questo corso al momento non è attivo: guarda gli altri corsi del Lab.', 'corsi.html');
    });
    var A=C.avviso, oggi=oggiISO();
    if(A && A.testo && (!A.dal || A.dal<=oggi) && (!A.fino || A.fino>=oggi)) fascia(A.testo, A.link||'');
    var H=C.home||{};
    if(pag==='index.html'){
      var h1=document.querySelector('.hero h1'), sub=document.querySelector('.hero .lead.sub');
      if(H.titolo && h1) h1.textContent=H.titolo;
      if(H.sottotitolo && sub) sub.textContent=H.sottotitolo;
    }
  }).catch(function(){});
})();
