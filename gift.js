/* LabCreativo – Gift Card: disegno della cartolina (anteprima sul sito, pagina regalo con la busta).
   La cartolina si descrive con un "pacchetto" codificato nel link (?p= anteprima, ?g= emessa dal Lab con codice e scadenza).
   La versione valida è quella registrata nel Registro LabCreativo: il codice si controlla lì quando viene usata. */
(function(){
  var BASE = 'img/gift-card/';
  // retro coordinati delle cartoline di Natale (stesso stile del fronte)
  var RETRO = {
    'gift-card-modello-01.jpg':'gift-natale-nuova-02.jpg',
    'gift-card-modello-02.jpg':'gift-natale-nuova-04.jpg',
    'gift-card-modello-03.jpg':'gift-natale-nuova-08.jpg',
    'gift-card-modello-04.jpg':'gift-natale-nuova-06.jpg'
  };
  // colore principale della dedica per gli altri modelli
  var ACCENTO = {
    'gift-card-modello-04.jpg':'#2F5135','gift-card-modello-07.jpg':'#1F3B73','gift-card-modello-06.jpg':'#9C1F5E'
  };
  var RUBINO = '#8A1C28', INK = '#46282A', GOLD = '#B08A4A', CREAM = '#FCF8ED';

  // ---------- pacchetto nel link ----------
  function enc(o){
    var s = unescape(encodeURIComponent(JSON.stringify(o)));
    return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function dec(s){
    try{ s = s.replace(/-/g,'+').replace(/_/g,'/'); while(s.length % 4) s += '=';
      return JSON.parse(decodeURIComponent(escape(atob(s)))); }catch(e){ return null; }
  }

  // ---------- testi ----------
  function eur(v){ v = Number(v)||0; return '€ ' + (v % 1 ? v.toFixed(2).replace('.', ',') : v); }
  function dataIt(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso||''); return m ? m[3]+'/'+m[2]+'/'+m[1] : ''; }
  function perCosa(c){
    c = (c||'').trim();
    if(!c || /importo libero/i.test(c)) return 'per un corso a scelta';
    if(/workshop/i.test(c)) return 'per un workshop';
    return 'per il corso ' + c;
  }
  function riga(p){
    var parti = ['VALORE ' + eur(p.i), perCosa(p.c).toUpperCase()];
    if(p.k){ if(p.s) parti.push('VALIDA FINO AL ' + dataIt(p.s)); parti.push('CODICE ' + p.k); }
    else parti.push('VALIDA 12 MESI');
    return parti.join('  ·  ');
  }

  // ---------- immagini e font ----------
  var cache = {};
  function img(src){
    if(!cache[src]) cache[src] = new Promise(function(ok, ko){ var i = new Image(); i.onload = function(){ ok(i); }; i.onerror = ko; i.src = src; });
    return cache[src];
  }
  var fonti = null;
  function font(){
    if(!fonti){
      var l = document.querySelector('link[data-giftfont]');
      var css = new Promise(function(ok){
        if(!l){ l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.giftfont = '1';
          l.href = 'fonts/fonts.css?v=1';
          l.onload = l.onerror = ok; document.head.appendChild(l); } else ok();
        setTimeout(ok, 4000);
      });
      fonti = css.then(function(){
        return Promise.all(['64px "Great Vibes"','italic 500 40px "Cormorant Garamond"','italic 700 40px "Cormorant Garamond"','600 40px Montserrat','500 40px Montserrat','600 40px Caveat']
          .map(function(f){ return document.fonts ? document.fonts.load(f) : 0; }));
      }).catch(function(){});
    }
    return fonti;
  }

  function avvolgi(ctx, testo, maxw){
    var out = [];
    String(testo).split(/\n+/).forEach(function(par){
      var cur = '';
      par.split(/\s+/).filter(Boolean).forEach(function(w){
        var t = cur ? cur + ' ' + w : w;
        if(ctx.measureText(t).width <= maxw || !cur) cur = t; else { out.push(cur); cur = w; }
      });
      if(cur) out.push(cur);
    });
    return out;
  }
  function rrect(ctx, x, y, w, h, r){ ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }

  // colore della carta: valore centrale di tutta la zona da coprire (un punto solo può cadere su una scritta o sul cuoricino)
  function carta(x, l, t, w, h){
    var d = x.getImageData(l, t, w, h).data, c = [[], [], []];
    for(var i = 0; i < d.length; i += 4 * 397) for(var k = 0; k < 3; k++) c[k].push(d[i + k]);
    return c.map(function(v){ v.sort(function(p, q){ return p - q; }); return v[v.length >> 1]; });
  }

  // ---------- la cartolina con la dedica ----------
  var DW = 1092, DH = 1464;
  function dedica(p){
    var m = p.m || '', acc = ACCENTO[m] || RUBINO;
    return Promise.all([font(), RETRO[m] ? img(BASE + RETRO[m]) : img('img/logo-labcreativo.png')]).then(function(r){
      var base = r[1], cv = document.createElement('canvas'); cv.width = DW; cv.height = DH;
      var x = cv.getContext('2d'), top;
      if(RETRO[m]){
        x.drawImage(base, 0, 0, DW, DH);
        var bg = 'rgb(' + carta(x, DW*0.077|0, DH*0.381|0, DW*0.846|0, DH*0.566|0).join(',') + ')';
        x.fillStyle = bg; x.fillRect(DW*0.077, DH*0.381, DW*0.846, DH*0.566);
        top = DH*0.45;
      } else {
        x.fillStyle = CREAM; rrect(x, 0, 0, DW, DH, 40); x.fill();
        x.strokeStyle = GOLD; x.lineWidth = 3; rrect(x, 34, 34, DW-68, DH-68, 22); x.stroke();
        x.lineWidth = 1.5; rrect(x, 48, 48, DW-96, DH-96, 16); x.stroke();
        var lw = 230, lh = lw * base.height / base.width; x.drawImage(base, (DW-lw)/2, 80, lw, lh);
        x.fillStyle = acc; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
        x.font = '150px "Great Vibes"'; x.fillText('Gift Card', DW/2, 80 + lh + 150);
        var hy = 80 + lh + 200; x.strokeStyle = GOLD; x.lineWidth = 3;
        x.beginPath(); x.moveTo(DW/2-120, hy); x.lineTo(DW/2-30, hy); x.moveTo(DW/2+30, hy); x.lineTo(DW/2+120, hy); x.stroke();
        x.font = '600 34px Montserrat'; x.fillStyle = GOLD; x.fillText('♥', DW/2, hy + 12);
        top = hy + 40;
      }
      var bottom = DH * 0.93, L = DW * 0.12, maxw = DW * 0.76;
      x.textAlign = 'center'; x.textBaseline = 'alphabetic';
      var nomeA = (p.a||'').trim(), nomeD = (p.d||'').trim(), t = (p.t||'').trim();
      // dimensione del testo: la più grande che sta nello spazio
      var titolo = 96, firma = 96, size = 48, rows, lh2;
      var hTot; for(; size >= 26; size -= 2){
        x.font = 'italic 500 ' + size + 'px "Cormorant Garamond"';
        rows = t ? avvolgi(x, t, maxw) : []; lh2 = size * 1.28;
        hTot = titolo*1.1 + (rows.length ? rows.length*lh2 + size*0.6 : 0) + firma*1.2;
        if(top + hTot <= bottom) break;
      }
      if(!t){ x.font = 'italic 500 52px "Cormorant Garamond"'; }
      var hUsa = titolo*1.1 + (rows.length ? rows.length*lh2 + size*0.6 : 110) + (nomeD ? firma*1.2 : 0);
      var y = top + Math.max(0, (bottom - top - hUsa) / 2) * (rows.length > 3 ? 0.5 : 1) + titolo;
      x.fillStyle = acc; x.font = titolo + 'px "Great Vibes"';
      x.fillText(nomeA ? 'Per ' + nomeA + ',' : 'Per te,', DW/2, y);
      y += titolo * 0.3;
      if(rows.length){
        x.fillStyle = INK; x.font = 'italic 500 ' + size + 'px "Cormorant Garamond"';
        rows.forEach(function(r){ y += lh2; x.fillText(r, DW/2, y); });
        y += size * 0.6;
      } else {
        y += 60; x.fillStyle = INK; x.font = 'italic 500 52px "Cormorant Garamond"';
        x.fillText('un regalo creativo, da vivere insieme al Lab', DW/2, y);
      }
      if(nomeD){
        x.fillStyle = acc; x.font = firma + 'px "Great Vibes"'; x.textAlign = 'right';
        x.fillText(nomeD, L + maxw, Math.min(y + firma*1.15, bottom));
      }
      return cv;
    });
  }

  // ---------- righe da compilare stampate sul fronte (Per, Da parte di, Valore…) ----------
  // Coordinate nell'immagine originale, larga "l": [dato, inizio, fine, altezza della riga]. a = per, d = da parte di, i = valore, c = corso, s = scadenza.
  // Ogni cartolina nuova va messa qui: in FRONTE se ha righe vuote, in SENZA_RIGHE se non ne ha (strumenti/verifica.py lo controlla).
  var F_CORSO = {l:700, col:'#8A1C28', dim:31, su:5, r:[['a',123,620,751],['d',191,620,783],['i',153,334,815],['s',502,624,815]]};   // tutte le gift-card-corso-*
  var FRONTE = {
    'gift-card-modello-05.jpg':{l:776, col:'#FFFFFF', dim:42, su:11, r:[['a',112,453,235],['d',158,453,308],['c',161,453,388],['s',338,462,490]]},
    'gift-card-modello-06.jpg':{l:776, col:'#46282A', dim:42, su:11, r:[['a',390,736,254],['d',441,736,332],['c',445,736,407],['s',626,742,490]]},
    'gift-card-modello-07.jpg':{l:776, col:'#FBF1DC', dim:42, su:11, r:[['a',124,666,652],['d',175,666,731],['c',179,666,805],['s',360,630,888]]},
    'gift-card-modello-08.jpg':{l:776, col:'#46282A', dim:42, su:11, r:[['a',135,509,563],['d',185,498,642],['c',191,498,720],['s',373,502,797]]}
  };
  var SENZA_RIGHE = ['gift-card-modello-01.jpg','gift-card-modello-02.jpg','gift-card-modello-03.jpg','gift-card-modello-04.jpg','gift-card-natalizia-marrone-originale.jpg','gift-card-natalizia-beige-originale.jpg'];
  function righe(m){ return FRONTE[m] || (/^gift-card-corso-/.test(m||'') ? F_CORSO : null); }
  // im = immagine del fronte, m = bordino tolto, x0 y0 w h = dove è disegnata
  function compila(x, p, im, m, x0, y0, w, h){
    var f = righe(p.m); if(!f){ if(p.m && SENZA_RIGHE.indexOf(p.m) < 0 && window.console) console.warn('Cartolina senza righe definite: ' + p.m); return; }
    var k = im.width / f.l, sx = w / (im.width - 2*m), sy = h / (im.height - 2*m), c = (p.c||'').trim();
    var testo = {a:(p.a||'').trim() || 'te', d:(p.d||'').trim() || 'chi ti vuole bene', i:Number(p.i) ? eur(p.i) : '',
      c:!c || /importo libero/i.test(c) ? 'a scelta' : c, s:p.s ? dataIt(p.s) : p.k ? 'senza scadenza' : ''};   // nell'anteprima la data non c'è ancora
    x.save(); x.fillStyle = f.col; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    f.r.forEach(function(r){
      var t = testo[r[0]], max = (r[2] - r[1]) * k * sx, dim = Math.round(f.dim * k * sy); if(!t) return;
      x.font = '600 ' + dim + 'px Caveat';
      while(dim > 16 && x.measureText(t).width > max){ dim--; x.font = '600 ' + dim + 'px Caveat'; }
      x.fillText(t, x0 + (r[1]*k - m) * sx, y0 + ((r[3] - f.su)*k - m) * sy, max);
    });
    x.restore();
  }

  // solo il fronte, con le righe compilate (pagina regalo con la busta)
  function fronte(p){
    var m = p.m || 'gift-card-modello-03.jpg';
    if(!righe(m)) return Promise.resolve(BASE + m);
    return Promise.all([img(BASE + m), font()]).then(function(r){
      var im = r[0], cv = document.createElement('canvas'); cv.width = im.width * 2; cv.height = im.height * 2;
      var x = cv.getContext('2d'); x.drawImage(im, 0, 0, cv.width, cv.height); compila(x, p, im, 0, 0, 0, cv.width, cv.height);
      return cv.toDataURL('image/jpeg', .92);
    }).catch(function(){ return BASE + m; });
  }

  // ---------- fronte + dedica affiancati, con la riga del valore ----------
  function cartolina(p, opz){
    opz = opz || {};
    return Promise.all([img(BASE + (p.m || 'gift-card-modello-03.jpg')), dedica(p), font()]).then(function(r){
      var f = r[0], d = r[1], H = 1420, pad = 80, gap = 60, foot = 230;
      var fw = Math.round(f.width * H / f.height), dw = Math.round(DW * H / DH);
      var W = pad*2 + fw + gap + dw, cv = document.createElement('canvas'); cv.width = W; cv.height = pad + H + foot;
      var x = cv.getContext('2d');
      x.fillStyle = '#701622'; x.fillRect(0, 0, W, cv.height);
      [[pad, fw, f], [pad + fw + gap, dw, d]].forEach(function(c){
        x.save(); x.shadowColor = 'rgba(30,0,6,.55)'; x.shadowBlur = 40; x.shadowOffsetY = 18;
        rrect(x, c[0], pad, c[1], H, 40); x.fillStyle = '#fff'; x.fill(); x.restore();
        x.save(); rrect(x, c[0], pad, c[1], H, 40); x.clip();
        var im = c[2], m = im === f ? Math.round(im.width * 0.03) : 0;   // il fronte ha un bordino bianco: lo togliamo
        x.drawImage(im, m, m, im.width - 2*m, im.height - 2*m, c[0], pad, c[1], H); if(im === f) compila(x, p, im, m, c[0], pad, c[1], H); x.restore();
      });
      x.textAlign = 'center'; x.fillStyle = '#FAF0E2';
      var t = riga(p), dim = 44; x.font = '600 44px Montserrat';
      while(dim > 18 && x.measureText(t).width > W - 80){ dim -= 2; x.font = '600 ' + dim + 'px Montserrat'; }   // prima leggeva 600 al posto di 44 e non finiva mai
      x.fillText(t, W/2, pad + H + 100);
      x.fillStyle = '#D6B270'; x.font = '500 36px Montserrat';
      x.fillText('LabCreativo · Via Merulana 198, Roma · 388 162 6760', W/2, pad + H + 175);
      if(opz.anteprima){
        x.save(); x.translate(W/2, (pad + H)/2 + pad/2); x.rotate(-Math.PI/9);
        x.font = '600 120px Montserrat'; x.fillStyle = 'rgba(255,255,255,.55)'; x.strokeStyle = 'rgba(112,22,34,.35)'; x.lineWidth = 3;
        for(var k = -2; k <= 2; k++){ x.fillText('ANTEPRIMA', 0, k * 380); x.strokeText('ANTEPRIMA', 0, k * 380); }
        x.restore();
      }
      return cv;
    });
  }

  window.LCGift = {enc:enc, dec:dec, cartolina:cartolina, dedica:dedica, fronte:fronte, riga:riga, perCosa:perCosa, eur:eur, dataIt:dataIt, img:function(m){ return BASE + m; }};
})();
