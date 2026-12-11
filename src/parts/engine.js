(function(){
  "use strict";

  /* Page configuration is injected by the build (one template, three worksheets). */
  var CFG = window.ITG_CFG || {};
  var DEMO = /[?&]demo\b/.test(window.location.search) && !!CFG.demo;

  var ack = document.getElementById('ack');
  var genBtn = document.getElementById('gen');
  var genBtns = document.querySelectorAll('.genbtn');
  var output = document.getElementById('output');
  var promptText = document.getElementById('prompt-text');
  var collList = document.getElementById('coll-list');
  var blockers = document.getElementById('blockers');
  var ewsSel = document.getElementById('f_ews');
  var cpoWrap = document.getElementById('cpo-wrap');
  var cpoSel = document.getElementById('f_cpo');

  function closestField(el){
    var n = el;
    while (n && n !== document.body){
      if (n.className && (' ' + n.className + ' ').indexOf(' field ') > -1) return n;
      n = n.parentNode;
    }
    return null;
  }

  /* ---------- collateral duty rows ---------- */
  function addCollRow(duty, detail){
    var row = document.createElement('div');
    row.className = 'coll-row';

    var a = document.createElement('input');
    a.type = 'text';
    a.placeholder = 'Duty (e.g., CFL, UPC, FCPOA VP)';
    a.className = 'coll-duty';
    a.setAttribute('autocomplete','off');
    a.value = duty || '';

    var b = document.createElement('input');
    b.type = 'text';
    b.placeholder = 'What you did and the result \u2014 with numbers';
    b.className = 'coll-detail';
    b.setAttribute('autocomplete','off');
    b.value = detail || '';

    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'btn-x';
    x.textContent = 'Remove';
    x.addEventListener('click', function(){
      row.parentNode.removeChild(row);
      refresh();
    });

    a.addEventListener('input', refresh);
    b.addEventListener('input', refresh);

    row.appendChild(a); row.appendChild(b); row.appendChild(x);
    collList.appendChild(row);
  }
  addCollRow();
  document.getElementById('add-coll').addEventListener('click', function(){ addCollRow(); });

  function collaterals(){
    var out = [];
    var rows = collList.querySelectorAll('.coll-row');
    for (var i = 0; i < rows.length; i++){
      var d = rows[i].querySelector('.coll-duty').value.trim();
      var t = rows[i].querySelector('.coll-detail').value.trim();
      if (d || t) out.push({duty:d, detail:t});
    }
    return out;
  }

  /* ---------- data collection ---------- */
  function displayValue(el){
    var v = el.value.trim();
    if (!v) return '';
    if (el.type === 'date'){
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
      return m ? (+m[2]) + '/' + (+m[3]) + '/' + m[1] : v;
    }
    if (el.tagName === 'SELECT' && el.selectedIndex > -1) return el.options[el.selectedIndex].text;
    return v;
  }

  function fields(){
    var els = document.querySelectorAll('[data-field]');
    var out = [];
    for (var i = 0; i < els.length; i++){
      var el = els[i];
      out.push({
        el: el,
        id: el.id,
        section: el.getAttribute('data-section'),
        label: el.getAttribute('data-label'),
        needsNum: el.hasAttribute('data-num'),
        required: el.hasAttribute('data-req'),
        group: el.getAttribute('data-reqgroup'),
        value: el.value.trim(),
        display: displayValue(el)
      });
    }
    return out;
  }

  /* ---------- paygrade + qualification model ----------
     E-6 closes toward Chief and is gated on EWS. E-5 closes toward First Class
     and is gated on the rate's supervisory station: RO for ETN, EO for EMN,
     ERS for MMN. The transfer page serves both, so everything keys off the rate. */
  function rateVal(){ return document.getElementById('f_rate').value.trim(); }
  function paygrade(){
    var r = rateVal();
    if (/1$/.test(r)) return 'E6';
    if (/2$/.test(r)) return 'E5';
    return CFG.paygrade || '';
  }
  function targetGrade(){
    return paygrade() === 'E5' ? 'First Class Petty Officer' : 'Chief Petty Officer';
  }
  function qualStation(){
    if (paygrade() === 'E6') return {name:'Engineering Watch Supervisor', abbr:'EWS'};
    var r = rateVal();
    if (/^ETN/.test(r)) return {name:'Reactor Operator', abbr:'RO'};
    if (/^EMN/.test(r)) return {name:'Electrical Operator', abbr:'EO'};
    if (/^MMN/.test(r)) return {name:'Engine Room Supervisor', abbr:'ERS'};
    return {name:'Reactor Operator, Electrical Operator, or Engine Room Supervisor', abbr:'RO, EO, or ERS'};
  }
  function departure(){
    var d = document.getElementById('f_departure');
    return d ? d.value : '';
  }
  function isLeavingNavy(){ var d = departure(); return d === 'separating' || d === 'retiring'; }

  function syncCpo(){
    var st = qualStation(), tg = targetGrade(), pg = paygrade();
    var lab = document.getElementById('qual-label-text');
    var sub = document.getElementById('qual-sub');
    if (lab){
      lab.textContent = !pg ? 'Top watch station qualified?'
                      : (pg === 'E5' && !rateVal()) ? 'Qualified on your supervisory watch station (RO, EO, or ERS)?'
                      : ('Qualified ' + st.name + ' (' + st.abbr + ')?');
    }
    if (sub){
      sub.textContent = !pg ? 'Pick your rate first — this question changes between E-5 and E-6.'
        : pg === 'E5' ? 'For the record. At E-5 the First Class recommendation does not depend on it.'
        : ('This decides whether the write-up closes with a ' + tg + ' recommendation.');
    }
    if (ewsSel.options.length > 1){
      ewsSel.options[1].text = 'Yes — ' + (pg ? st.abbr + ' qualified' : 'qualified');
    }
    ewsSel.setAttribute('data-label', !pg ? 'Top watch station qualified'
                                   : (pg === 'E5' && !rateVal()) ? 'RO / EO / ERS qualified'
                                   : (st.name + ' qualified'));

    var short = tg.replace(' Petty Officer', '');
    var o1 = document.getElementById('cpo-opt-1'),
        o2 = document.getElementById('cpo-opt-2'),
        o3 = document.getElementById('cpo-opt-3'),
        o4 = document.getElementById('cpo-opt-4');
    if (o1) o1.text = 'Strongest — "highly recommended for ' + tg + '"';
    if (o2) o2.text = 'Standard — "has my recommendation for ' + tg + '"';
    if (o3) o3.text = 'Measured — "recommended for ' + tg + '"';
    if (o4) o4.text = 'No ' + short + ' statement — close on readiness instead';

    var showLadder = pg === 'E5' ? !!ewsSel.value : (ewsSel.value === 'Yes' || ewsSel.value === 'In progress');
    if (showLadder) cpoWrap.classList.remove('hidden');
    else cpoWrap.classList.add('hidden');

    // transfer page: the resume output only exists for people leaving the Navy
    var leaving = isLeavingNavy();
    var rw = document.getElementById('resume-wrap');
    if (rw) rw.className = 'field' + (leaving ? '' : ' hidden');
    var rb = document.getElementById('genresume');
    if (rb) rb.className = 'btn primary genbtn' + (leaving ? '' : ' hidden');
  }
  ewsSel.addEventListener('change', function(){ syncCpo(); refresh(); });
  document.getElementById('f_rate').addEventListener('change', function(){ syncCpo(); refresh(); });
  if (document.getElementById('f_departure')){
    document.getElementById('f_departure').addEventListener('change', function(){ syncCpo(); refresh(); });
  }

  /* ---------- readiness gauge ---------- */
  var SEGS = 14;
  var segWrap = document.getElementById('segments');
  for (var s = 0; s < SEGS; s++){
    var d = document.createElement('span');
    d.className = 'seg';
    segWrap.appendChild(d);
  }
  var segEls = segWrap.querySelectorAll('.seg');

  function hasDigit(v){ return /\d/.test(v); }

  /* ---------- required-field check ---------- */
  function requirements(){
    var f = fields();
    var missing = [];
    var groups = {};

    for (var i = 0; i < f.length; i++){
      var item = f[i];
      var wrapper = closestField(item.el);

      if (item.group){
        if (!groups[item.group]) groups[item.group] = {filled:false, els:[]};
        groups[item.group].els.push(wrapper);
        if (item.value) groups[item.group].filled = true;
        continue;
      }

      if (!item.required || !wrapper) continue;

      if (item.value){
        wrapper.className = wrapper.className.replace(/\s*needs/g,'');
        if (wrapper.className.indexOf('filled-req') === -1) wrapper.className += ' filled-req';
      } else {
        wrapper.className = wrapper.className.replace(/\s*filled-req/g,'');
        if (wrapper.className.indexOf('needs') === -1) wrapper.className += ' needs';
        missing.push(item.label);
      }
    }

    for (var g in groups){
      var grp = groups[g];
      for (var j = 0; j < grp.els.length; j++){
        var w = grp.els[j];
        if (!w) continue;
        w.className = w.className.replace(/\s*needs/g,'').replace(/\s*filled-req/g,'');
        w.className += grp.filled ? ' filled-req' : ' needs';
      }
      if (!grp.filled) missing.push('At least one of: events instructed, personnel trained, or oral checkouts conducted');
    }

    if (!ack.checked) missing.push('Acknowledge the notice at the top of the page');

    return missing;
  }

  function refresh(){
    var f = fields();
    var score = 0, max = 0, quantified = 0, numFields = 0;
    for (var i = 0; i < f.length; i++){
      if (f[i].el === cpoSel) continue;
      if (f[i].el.hasAttribute('data-calc') || f[i].el.hasAttribute('data-meta')) continue;
      var weight = f[i].needsNum ? 2 : 1;
      max += weight;
      if (f[i].value) score += weight;
      if (f[i].needsNum){
        numFields++;
        if (hasDigit(f[i].value)) quantified++;
      }
    }
    var c = collaterals();
    max += 2;
    if (c.length) score += 2;

    var pct = max ? score / max : 0;
    var lit = Math.round(pct * SEGS);
    var strong = pct >= 0.7 && quantified >= Math.ceil(numFields * 0.6);

    for (var j = 0; j < SEGS; j++){
      segEls[j].className = 'seg' + (j < lit ? ' on' : '') + (j < lit && strong ? ' strong' : '');
    }

    var state = document.getElementById('gauge-state');
    var note = document.getElementById('gauge-note');
    var label, msg;

    if (pct === 0){
      label = 'Empty';
      msg = 'A thin sheet produces a generic eval. Fields marked "needs a number" carry the most weight.';
    } else if (pct < 0.3){
      label = 'Thin';
      msg = 'Not enough here yet to beat a boilerplate eval. ' + quantified + ' of ' + numFields + ' number fields have figures in them.';
    } else if (pct < 0.55){
      label = 'Developing';
      msg = quantified + ' of ' + numFields + ' number fields are quantified. Numbers are what separate your eval from everyone else\u2019s.';
    } else if (!strong){
      label = 'Solid';
      msg = 'Good coverage. Now go back and put figures in the rest \u2014 ' + quantified + ' of ' + numFields + ' number fields are quantified.';
    } else {
      label = 'Strong';
      msg = 'Well documented: ' + quantified + ' of ' + numFields + ' number fields quantified.';
    }
    state.textContent = label;
    state.style.color = strong ? 'var(--ready)' : (pct > 0 ? 'var(--amber)' : '#8A9098');
    note.textContent = msg;

    var missing = requirements();
    for (var gb = 0; gb < genBtns.length; gb++) genBtns[gb].disabled = missing.length > 0;

    if (missing.length){
      blockers.className = 'blockers';
      var html = '<strong>Required before you can generate</strong><ul>';
      for (var m = 0; m < missing.length; m++){
        html += '<li>' + String(missing[m]).replace(/&/g,'&amp;').replace(/</g,'&lt;') + '</li>';
      }
      blockers.innerHTML = html + '</ul>';
    } else {
      blockers.className = 'blockers clear';
      blockers.innerHTML = '<strong>Ready to generate</strong>Everything required is filled in. Optional fields you skipped simply won\u2019t appear in the prompt.';
    }
  }

  /* ---------- evaluation period banner + calculated tenure ---------- */
  var startEl  = document.getElementById('f_lasteval');
  var endEl    = document.getElementById('f_endeval');
  var repEl    = document.getElementById('f_reported');
  var gainEl   = document.getElementById('f_gained');
  var mosCmdEl = document.getElementById('f_moscmd');
  var mosItgEl = document.getElementById('f_mositg');
  var banner   = document.getElementById('period-banner');

  /* Periodic pages default to the current cycle and roll forward on their own:
     the cycle shown is the first 15th-of-the-cycle-month that is no more than
     60 days in the past, so the page stays on a cycle while evals are still
     being written and moves to the next one after that. */
  function isoDate(d){
    var m = d.getMonth() + 1, dd = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd;
  }
  function defaultPeriod(){
    if (!CFG.cycleMonth) return null;
    var now = CFG.today ? parseDate(CFG.today) : new Date();
    var floor = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 60);
    var y = floor.getFullYear() - 1, end;
    do { end = new Date(y, CFG.cycleMonth - 1, 15); y++; } while (end < floor);
    var start = new Date(end.getFullYear() - 1, CFG.cycleMonth - 1, 15);
    return {start: isoDate(start), end: isoDate(end)};
  }
  function applyDefaultPeriod(force){
    var dp = defaultPeriod();
    if (!dp) return;
    if (force || !startEl.value) startEl.value = dp.start;
    if (force || !endEl.value)   endEl.value   = dp.end;
  }

  function parseDate(v){
    if (!v) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3]);
  }
  function fmtDate(d){
    if (!d) return '';
    return (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear();
  }
  function monthsBetween(a, b){
    if (!a || !b) return null;
    var m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
    if (b.getDate() < a.getDate()) m -= 1;
    return m;
  }
  function describeMonths(n){
    if (n === null) return '';
    if (n < 0) return 'date is after the end of the period';
    if (n < 12) return n + (n === 1 ? ' month' : ' months');
    var y = Math.floor(n / 12), r = n % 12;
    return n + ' months (' + y + (y === 1 ? ' yr' : ' yrs') +
           (r ? ' ' + r + ' mo' : '') + ')';
  }

  function updatePeriod(){
    var a = parseDate(startEl.value), b = parseDate(endEl.value);
    if (a && b && b > a){
      banner.innerHTML = 'Everything you enter below should describe what you did between ' +
        '<span class="dates">' + fmtDate(a) + '</span> and ' +
        '<span class="dates">' + fmtDate(b) + '</span>.';
      banner.style.display = '';
    } else if (a && b){
      banner.innerHTML = 'Check these dates \u2014 the end of the period is not after the start.';
      banner.style.display = '';
    } else {
      banner.innerHTML = 'Set both dates above to fix your reporting period.';
      banner.style.display = '';
    }

    var end = parseDate(endEl.value);
    mosCmdEl.value = repEl.value  ? describeMonths(monthsBetween(parseDate(repEl.value), end))  : '';
    mosItgEl.value = gainEl.value ? describeMonths(monthsBetween(parseDate(gainEl.value), end)) : '';
  }

  [startEl, endEl, repEl, gainEl].forEach(function(el){
    el.addEventListener('input', updatePeriod);
    el.addEventListener('change', updatePeriod);
  });
  applyDefaultPeriod(false);
  updatePeriod();

  var allInputs = document.querySelectorAll('[data-field]');
  for (var k = 0; k < allInputs.length; k++){
    allInputs[k].addEventListener('input', refresh);
    allInputs[k].addEventListener('change', refresh);
  }
  ack.addEventListener('change', refresh);
  syncCpo();
  refresh();

  /* ---------- autosave (works when hosted; silently off if storage is blocked) ---------- */
  var KEY = DEMO ? (CFG.storageKey + '-DEMO') : CFG.storageKey;
  var saveTag = document.getElementById('autosave');
  var storeOK = (function(){
    try {
      var t = '__t';
      window.localStorage.setItem(t, t);
      window.localStorage.removeItem(t);
      return true;
    } catch(e){ return false; }
  })();

  function snapshot(){
    var data = {fields:{}, collaterals:collaterals(),
                lines:document.getElementById('f_lines').value,
                chars:document.getElementById('f_chars').value,
                ack:ack.checked};
    var f = fields();
    for (var i = 0; i < f.length; i++) data.fields[f[i].id] = f[i].value;
    return data;
  }

  function applyData(data){
    if (!data || !data.fields) return false;
    for (var id in data.fields){
      var el = document.getElementById(id);
      if (!el) continue;
      // never let an empty saved value wipe a defaulted date
      if (!data.fields[id] && (id === 'f_lasteval' || id === 'f_endeval')) continue;
      // a select only accepts values it offers; skip stale ones from older drafts
      if (el.tagName === 'SELECT'){
        var ok = false;
        for (var oi = 0; oi < el.options.length; oi++) if (el.options[oi].value === data.fields[id]) ok = true;
        if (!ok) continue;
      }
      el.value = data.fields[id];
    }
    if (data.lines) document.getElementById('f_lines').value = data.lines;
    if (data.chars) document.getElementById('f_chars').value = data.chars;
    collList.innerHTML = '';
    var c = data.collaterals || [];
    if (!c.length) addCollRow();
    for (var i = 0; i < c.length; i++) addCollRow(c[i].duty, c[i].detail);
    applyDefaultPeriod(false);
    return true;
  }

  var saveTimer = null;
  function autosave(){
    if (!storeOK) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function(){
      try {
        window.localStorage.setItem(KEY, JSON.stringify(snapshot()));
        saveTag.className = 'autosave';
        saveTag.textContent = 'Saved';
        setTimeout(function(){ if (saveTag.textContent === 'Saved') saveTag.textContent = ''; }, 1800);
      } catch(e){
        saveTag.className = 'autosave off';
        saveTag.textContent = 'Not saved';
      }
    }, 600);
  }

  function restore(){
    if (DEMO) return;   // the demo always starts from its sample data
    if (!storeOK){
      saveTag.className = 'autosave off';
      saveTag.textContent = 'No autosave';
      return;
    }
    var raw = null;
    try { raw = window.localStorage.getItem(KEY); } catch(e){}
    if (!raw) return;
    var data;
    try { data = JSON.parse(raw); } catch(e){ return; }
    if (applyData(data)){
      syncCpo();
      updatePeriod();
      refresh();
      saveTag.className = 'autosave';
      saveTag.textContent = 'Draft restored';
      setTimeout(function(){ saveTag.textContent = ''; }, 4000);
    }
  }

  function wipeStore(){
    if (!storeOK) return;
    try { window.localStorage.removeItem(KEY); } catch(e){}
  }

  for (var q = 0; q < allInputs.length; q++){
    allInputs[q].addEventListener('input', autosave);
    allInputs[q].addEventListener('change', autosave);
  }
  document.getElementById('coll-list').addEventListener('input', autosave);
  document.getElementById('add-coll').addEventListener('click', autosave);
  document.getElementById('f_lines').addEventListener('change', autosave);
  document.getElementById('f_chars').addEventListener('change', autosave);
  restore();

  /*@@PROMPTS@@*/


  /* ---------- copy, with fallback for iOS and file:// ---------- */
  document.getElementById('copy').addEventListener('click', function(){
    var flag = document.getElementById('copied');
    function ok(){ flag.textContent = 'Copied'; setTimeout(function(){ flag.textContent = ''; }, 2200); }
    function manual(){ flag.textContent = 'Select and copy'; }

    function legacy(){
      try {
        promptText.focus();
        promptText.setSelectionRange(0, promptText.value.length);
        if (document.execCommand('copy')) ok(); else manual();
      } catch(e){ manual(); }
    }

    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext){
      navigator.clipboard.writeText(promptText.value).then(ok, legacy);
    } else {
      legacy();
    }
  });


  /* ================= PDF brag sheet =================
     Browser print engines disagree about pagination — iOS Safari in
     particular drops content after a forced page break. So the brag sheet
     is written as a real PDF here instead: we control the page breaks,
     the bytes are identical on every device, and nothing can be clipped. */

  var HELV_W  = [278,278,355,556,556,889,667,222,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,222,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  var HELVB_W = [278,333,474,556,556,889,722,278,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,278,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];

  function textWidth(str, size, bold){
    var t = bold ? HELVB_W : HELV_W, total = 0;
    for (var i = 0; i < str.length; i++){
      var c = str.charCodeAt(i);
      total += (c >= 32 && c <= 126) ? t[c - 32] : 500;
    }
    return total * size / 1000;
  }

  function pdfEscape(s){
    return s.replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
  }

  // strip anything outside WinAnsi-safe ASCII so the PDF never shows mojibake
  function asciiize(s){
    return String(s)
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u00b7/g, '-')
      .replace(/[^\x20-\x7E\n]/g, '');
  }

  function wrapText(str, size, bold, maxW){
    str = asciiize(str);
    var out = [];
    var paras = str.split('\n');
    for (var p = 0; p < paras.length; p++){
      var words = paras[p].split(/\s+/).filter(Boolean);
      if (!words.length){ out.push(''); continue; }
      var line = '';
      for (var i = 0; i < words.length; i++){
        var word = words[i];
        // hard-break a single word longer than the column
        while (textWidth(word, size, bold) > maxW && word.length > 1){
          var cut = word.length;
          while (cut > 1 && textWidth(word.slice(0, cut), size, bold) > maxW) cut--;
          if (line) { out.push(line); line = ''; }
          out.push(word.slice(0, cut));
          word = word.slice(cut);
        }
        var trial = line ? line + ' ' + word : word;
        if (textWidth(trial, size, bold) <= maxW){ line = trial; }
        else { if (line) out.push(line); line = word; }
      }
      if (line) out.push(line);
    }
    return out;
  }

  function buildBragSheetPDF(){
    // ---- page geometry, in points ----
    var PW = 612, PH = 792;              // US Letter
    var M  = 40;                          // margin
    var CW = PW - M * 2;                  // content width
    var COL_GAP = 14;
    var HALF = (CW - COL_GAP) / 2;

    var S_NAME = 13, S_META = 6.5, S_SEC = 7.5, S_LAB = 6.5, S_VAL = 8.5, S_FOOT = 6.5;
    var LH_VAL = S_VAL * 1.28, LH_LAB = S_LAB * 1.25;

    var f = fields();
    var nm = document.getElementById('f_name').value.trim();
    var rt = document.getElementById('f_rate').value.trim();
    var who = (rt + ' ' + nm).replace(/\s+/g,' ').trim();
    var stamp = new Date().toLocaleDateString();

    var anyData = false;
    for (var a = 0; a < f.length; a++){
      if (f[a].el === cpoSel && cpoWrap.className.indexOf('hidden') > -1) continue;
      if (f[a].el.hasAttribute('data-meta') || f[a].el.hasAttribute('data-calc')) continue;  // defaults are not data
      if (f[a].value){ anyData = true; break; }
    }
    if (!anyData && collaterals().length) anyData = true;

    // ---- flatten into drawable blocks with known heights ----
    var blocks = [];

    function labelValueBlock(label, value, required, w){
      var labLines = wrapText(label + (required ? ' *' : ''), S_LAB, false, w);
      var valLines = value ? wrapText(value, S_VAL, false, w) : [];
      var h = labLines.length * LH_LAB + 2 +
              (valLines.length ? valLines.length * LH_VAL : 16) + 7;
      return {type:'lv', lab:labLines, val:valLines, w:w, h:h, blank:!value};
    }

    var currentSection = null, pending = null;

    function pushPair(left, right){
      blocks.push({type:'pair', left:left, right:right,
                   h: Math.max(left.h, right ? right.h : 0)});
    }
    function flush(){
      if (pending){ pushPair(pending, null); pending = null; }
    }

    for (var i = 0; i < f.length; i++){
      var item = f[i];
      if (item.el === cpoSel && cpoWrap.className.indexOf('hidden') > -1) continue;
      if (anyData && !item.value) continue;

      if (item.section !== currentSection){
        flush();
        currentSection = item.section;
        blocks.push({type:'sec', text:asciiize(currentSection).toUpperCase(), h:15});
      }

      var wide = anyData ? (item.value.length > 58) : (item.el.tagName === 'TEXTAREA');
      if (wide){
        flush();
        blocks.push({type:'single', item:labelValueBlock(item.label, item.display, item.required, CW),
                     h:0});
        blocks[blocks.length-1].h = blocks[blocks.length-1].item.h;
      } else if (pending){
        pushPair(pending, labelValueBlock(item.label, item.display, item.required, HALF));
        pending = null;
      } else {
        pending = labelValueBlock(item.label, item.display, item.required, HALF);
      }
    }
    flush();

    var c = collaterals();
    if (c.length || !anyData){
      blocks.push({type:'sec', text:'COLLATERAL DUTIES', h:15});
      var rows = c.length ? c : [{duty:'',detail:''},{duty:'',detail:''},{duty:'',detail:''}];
      for (var j = 0; j < rows.length; j++){
        var blk = labelValueBlock(rows[j].duty || 'DUTY / WHAT YOU DID / RESULT',
                                  rows[j].detail, false, CW);
        blocks.push({type:'single', item:blk, h:blk.h});
      }
    }

    // ---- paginate ----
    var HEAD_H = 30, FOOT_H = 22;
    var top = PH - M - HEAD_H;
    var bottom = M + FOOT_H;
    var avail = top - bottom;

    var pages = [[]], used = 0;
    for (var b = 0; b < blocks.length; b++){
      var blk2 = blocks[b];
      var need = blk2.h;
      // keep a section heading with at least its first block
      if (blk2.type === 'sec' && blocks[b+1]) need += blocks[b+1].h;
      if (used + need > avail && pages[pages.length-1].length){
        pages.push([]); used = 0;
      }
      pages[pages.length-1].push(blk2);
      used += blk2.h;
    }

    // ---- draw ----
    var contents = [];
    for (var pi = 0; pi < pages.length; pi++){
      var ops = [];
      var y = PH - M;

      function txt(s, x, yy, size, bold){
        ops.push('BT /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' +
                 x.toFixed(2) + ' ' + yy.toFixed(2) + ' Td (' +
                 pdfEscape(asciiize(s)) + ') Tj ET');
      }
      function line(x1,y1,x2,y2,wid,gray){
        ops.push((gray===undefined?0.6:gray) + ' G ' + wid + ' w ' +
                 x1.toFixed(2)+' '+y1.toFixed(2)+' m '+x2.toFixed(2)+' '+y2.toFixed(2)+' l S');
      }

      // header
      txt(who ? (CFG.sheetTitle + ' - ' + who) : CFG.sheetTitle + ' - Name: ______________________',
          M, y - S_NAME, S_NAME, true);
      y -= S_NAME + 3;
      txt('ITG - ' + CFG.pdfMeta + ' - ' + periodStamp() + ' - PRINTED ' + stamp + ' - NO CLASSIFIED, NNPI, OR CUI',
          M, y - S_META, S_META, false);
      y -= S_META + 5;
      line(M, y, PW - M, y, 1.2, 0);
      y -= 8;

      function drawLV(blk, x, yy){
        var yc = yy;
        for (var k = 0; k < blk.lab.length; k++){
          txt(blk.lab[k].toUpperCase(), x, yc - S_LAB, S_LAB, false);
          yc -= LH_LAB;
        }
        yc -= 2;
        if (blk.val.length){
          for (var v = 0; v < blk.val.length; v++){
            txt(blk.val[v], x, yc - S_VAL, S_VAL, false);
            yc -= LH_VAL;
          }
        } else {
          yc -= 16;
        }
        line(x, yc - 1.5, x + blk.w, yc - 1.5, 0.4, blk.blank ? 0.75 : 0.6);
        return yc;
      }

      for (var q = 0; q < pages[pi].length; q++){
        var blk3 = pages[pi][q];
        if (blk3.type === 'sec'){
          ops.push('0.91 0.91 0.90 rg ' + M + ' ' + (y - 11).toFixed(2) + ' ' +
                   CW + ' 12 re f');
          ops.push('0 g ' + M + ' ' + (y - 11).toFixed(2) + ' 2 12 re f');
          txt(blk3.text, M + 5, y - 8.5, S_SEC, true);
          y -= 15;
        } else if (blk3.type === 'single'){
          drawLV(blk3.item, M, y);
          y -= blk3.h;
        } else {
          drawLV(blk3.left, M, y);
          if (blk3.right) drawLV(blk3.right, M + HALF + COL_GAP, y);
          y -= blk3.h;
        }
      }

      // footer
      var fy = M + 12;
      line(M, fy + 8, PW - M, fy + 8, 0.7, 0);
      txt(who || 'Name: ____________', M, fy, S_FOOT, true);
      var wOff = textWidth(who || 'Name: ____________', S_FOOT, true) + 8;
      txt('* required to generate the prompt. Ranking, summary group standing, and promotion recommendation are set by the chain of command.',
          M + wOff, fy, S_FOOT, false);
      var pgLabel = 'Page ' + (pi + 1) + ' of ' + pages.length;
      txt(pgLabel, PW - M - textWidth(pgLabel, S_FOOT, false), fy, S_FOOT, false);

      contents.push(ops.join('\n'));
    }

    // ---- assemble the PDF file ----
    var objs = [];
    var nPages = contents.length;
    var kids = [];
    for (var k2 = 0; k2 < nPages; k2++) kids.push((4 + k2 * 2) + ' 0 R');

    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[2] = '<< /Type /Pages /Count ' + nPages + ' /Kids [' + kids.join(' ') + '] >>';
    objs[3] = '<< /Font << /F1 ' + (4 + nPages * 2) + ' 0 R /F2 ' + (5 + nPages * 2) + ' 0 R >> >>';
    for (var k3 = 0; k3 < nPages; k3++){
      var pnum = 4 + k3 * 2, cnum = pnum + 1;
      objs[pnum] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH +
                   '] /Resources 3 0 R /Contents ' + cnum + ' 0 R >>';
      objs[cnum] = {stream: contents[k3]};
    }
    objs[4 + nPages * 2] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[5 + nPages * 2] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';

    var out = '%PDF-1.4\n';
    var offsets = [];
    for (var oi = 1; oi < objs.length; oi++){
      offsets[oi] = out.length;
      var body = objs[oi];
      if (body && body.stream !== undefined){
        out += oi + ' 0 obj\n<< /Length ' + body.stream.length + ' >>\nstream\n' +
               body.stream + '\nendstream\nendobj\n';
      } else {
        out += oi + ' 0 obj\n' + body + '\nendobj\n';
      }
    }
    var xref = out.length;
    var count = objs.length;
    out += 'xref\n0 ' + count + '\n0000000000 65535 f \n';
    for (var xi = 1; xi < count; xi++){
      out += ('0000000000' + offsets[xi]).slice(-10) + ' 00000 n \n';
    }
    out += 'trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';

    var bytes = new Uint8Array(out.length);
    for (var bi = 0; bi < out.length; bi++) bytes[bi] = out.charCodeAt(bi) & 0xFF;
    return {blob: new Blob([bytes], {type:'application/pdf'}), pages: nPages};
  }

  function periodStamp(){
    var a = parseDate(startEl.value), b = parseDate(endEl.value);
    return (a && b) ? ('PERIOD ' + fmtDate(a) + ' TO ' + fmtDate(b)) : 'PERIOD NOT SET';
  }
  function bragSheetLabel(){
    var rt = document.getElementById('f_rate').value.trim();
    var nm = document.getElementById('f_name').value.trim();
    var who = (rt + ' ' + nm).replace(/\s+/g,' ').trim();
    return who ? who + ' ' + CFG.fileLabel : CFG.sheetTitle;
  }
  function bragSheetFilename(){
    return bragSheetLabel().replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'') + '.pdf';
  }

  function downloadBragSheetPDF(){
    var res = buildBragSheetPDF();
    var url = URL.createObjectURL(res.blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = bragSheetFilename();
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function(){ URL.revokeObjectURL(url); }, 8000);
    return res.pages;
  }

  /* ---------- print view ----------
     Pagination is done here in JS instead of relying on the browser.
     Safari, Chrome and Firefox all disagree about repeating table headers
     and about where to break, and Safari will silently clip the tail of a
     long table. So: measure every block at true print width, pack the
     blocks into explicit page containers, and give each page its own
     header and footer carrying the Sailor's name.                        */

  var PRINT_USABLE_IN = 8.55;   // 11in page - 1in margins - room for the
                                // browser's own URL/page-number strips.
                                // Deliberately conservative: an extra page is
                                // cosmetic, an overflowing page loses content.
  var PX_PER_IN = 96;

  function buildPrintView(){
    var pv = document.getElementById('printview');
    pv.innerHTML = '';
    pv.className = '';

    var f = fields();
    var nm = document.getElementById('f_name').value.trim();
    var rt = document.getElementById('f_rate').value.trim();
    var who = (rt + ' ' + nm).replace(/\s+/g,' ').trim();
    var stamp = new Date().toLocaleDateString();

    // Filled sheet -> print only what's filled. Empty sheet -> print the
    // whole worksheet with writing lines so it can be filled by hand.
    var anyData = false;
    for (var a = 0; a < f.length; a++){
      if (f[a].el === cpoSel && cpoWrap.className.indexOf('hidden') > -1) continue; // has a default value
      if (f[a].el.hasAttribute('data-meta') || f[a].el.hasAttribute('data-calc')) continue;  // defaults are not data
      if (f[a].value){ anyData = true; break; }
    }
    if (!anyData && collaterals().length) anyData = true;

    function headEl(){
      var d = document.createElement('div');
      d.className = 'pv-head';
      var n = document.createElement('span');
      n.className = 'rh-name';
      n.textContent = who ? (CFG.sheetTitle + ' \u2014 ' + who)
                          : CFG.sheetTitle + ' \u2014 Name: ______________________';
      var m = document.createElement('span');
      m.className = 'rh-meta';
      m.textContent = 'ITG \u00b7 ' + CFG.pdfMeta + ' \u00b7 ' + periodStamp() + ' \u00b7 printed ' + stamp +
                      ' \u00b7 No classified, NNPI, or CUI';
      d.appendChild(n); d.appendChild(m);
      return d;
    }

    function footEl(pageNum, pageCount){
      var d = document.createElement('div');
      d.className = 'pv-foot';
      var w = document.createElement('span');
      w.className = 'who';
      w.textContent = who || 'Name: ____________';
      var note = document.createElement('span');
      note.textContent = '* required to generate the prompt. Ranking, summary group standing, and promotion recommendation are set by the chain of command.' +
                         (anyData ? '' : ' Blank worksheet \u2014 fill by hand, then enter online.');
      var pg = document.createElement('span');
      pg.className = 'pg';
      pg.textContent = 'Page ' + pageNum + ' of ' + pageCount;
      d.appendChild(w); d.appendChild(note); d.appendChild(pg);
      return d;
    }

    function itemEl(item, wide){
      var d = document.createElement('div');
      d.className = 'pv-item' + (wide ? ' wide' : '');
      var lab = document.createElement('div');
      lab.className = 'pv-label';
      lab.textContent = item.label;
      if (item.required){
        var star = document.createElement('span');
        star.className = 'r';
        star.textContent = ' *';
        lab.appendChild(star);
      }
      var val = document.createElement('div');
      val.className = 'pv-val' + (item.value ? '' : ' blank');
      val.textContent = (item.display !== undefined) ? item.display : item.value;
      d.appendChild(lab); d.appendChild(val);
      return d;
    }

    // ---- 1. build a flat list of blocks ----
    var blocks = [];
    var currentSection = null;
    var pendingItem = null;

    function rowOf(children){
      var r = document.createElement('div');
      r.className = 'pv-row';
      for (var i = 0; i < children.length; i++) r.appendChild(children[i]);
      return r;
    }
    function flushPending(){
      if (!pendingItem) return;
      blocks.push(rowOf([pendingItem, document.createElement('div')]));
      pendingItem = null;
    }

    for (var i = 0; i < f.length; i++){
      var item = f[i];
      if (item.el === cpoSel && cpoWrap.className.indexOf('hidden') > -1) continue;
      if (anyData && !item.value) continue;

      if (item.section !== currentSection){
        flushPending();
        currentSection = item.section;
        var sec = document.createElement('div');
        sec.className = 'pv-sec' + (blocks.length === 0 ? ' first' : '');
        sec.textContent = currentSection;
        blocks.push(sec);
      }

      var wide = anyData ? (item.value.length > 58)
                         : (item.el.tagName === 'TEXTAREA');

      if (wide){
        flushPending();
        blocks.push(rowOf([itemEl(item, true)]));
      } else if (pendingItem){
        blocks.push(rowOf([pendingItem, itemEl(item, false)]));
        pendingItem = null;
      } else {
        pendingItem = itemEl(item, false);
      }
    }
    flushPending();

    var c = collaterals();
    if (c.length || !anyData){
      var csec = document.createElement('div');
      csec.className = 'pv-sec';
      csec.textContent = 'Collateral duties';
      blocks.push(csec);
      var rows = c.length ? c : [{duty:'',detail:''},{duty:'',detail:''},{duty:'',detail:''}];
      for (var j = 0; j < rows.length; j++){
        blocks.push(rowOf([itemEl({
          label: rows[j].duty ? rows[j].duty : 'Duty / what you did / result',
          value: rows[j].detail,
          required: false
        }, true)]));
      }
    }

    // ---- 2. measure every block at real print width ----
    var scratch = document.createElement('div');
    pv.appendChild(scratch);
    pv.className = 'measuring';

    var probeHead = headEl();
    var probeFoot = footEl(1, 1);
    scratch.appendChild(probeHead);
    scratch.appendChild(probeFoot);
    var headH = probeHead.offsetHeight;
    var footH = probeFoot.offsetHeight;
    scratch.innerHTML = '';

    var heights = [];
    for (var b = 0; b < blocks.length; b++){
      scratch.appendChild(blocks[b]);
      heights.push(blocks[b].offsetHeight +
        parseFloat(getComputedStyle(blocks[b]).marginTop || 0) +
        parseFloat(getComputedStyle(blocks[b]).marginBottom || 0));
      scratch.removeChild(blocks[b]);
    }

    pv.className = '';
    pv.innerHTML = '';

    // ---- 3. pack blocks into pages ----
    var budget = (PRINT_USABLE_IN * PX_PER_IN) - headH - footH;
    var pages = [[]];
    var used = 0;

    for (var k = 0; k < blocks.length; k++){
      var h = heights[k];
      var isSection = blocks[k].className.indexOf('pv-sec') > -1;

      if (used + h > budget && pages[pages.length - 1].length){
        pages.push([]);
        used = 0;
      }
      // don't strand a section heading alone at the foot of a page
      if (isSection && used + h + (heights[k+1] || 0) > budget && pages[pages.length-1].length){
        pages.push([]);
        used = 0;
      }
      pages[pages.length - 1].push(blocks[k]);
      used += h;
    }

    // ---- 4. render the pages ----
    for (var pnum = 0; pnum < pages.length; pnum++){
      var page = document.createElement('div');
      page.className = 'pv-page';
      page.appendChild(headEl());
      var body = document.createElement('div');
      for (var m2 = 0; m2 < pages[pnum].length; m2++) body.appendChild(pages[pnum][m2]);
      page.appendChild(body);
      page.appendChild(footEl(pnum + 1, pages.length));
      pv.appendChild(page);
    }
  }

  /* Email handoff.
     mailto: cannot carry an attachment - it is not in the spec and no browser
     supports it. The Web Share API can, so on phones we hand the PDF straight to
     the share sheet and the Sailor picks Mail. On anything without it we download
     the PDF and open an empty draft with the subject filled in, so they attach the
     file that just landed. No recipient is ever pre-filled. */
  var emailSteps = document.getElementById('email-steps');

  function stepsPanel(title, items, buttons){
    var html = '<h4>' + title + '</h4><ol>';
    for (var i = 0; i < items.length; i++) html += '<li>' + items[i] + '</li>';
    html += '</ol>';
    if (buttons && buttons.length){
      html += '<div class="steps-actions">';
      for (var b = 0; b < buttons.length; b++){
        html += '<button type="button" class="btn ' + (buttons[b].kind || 'ghost') +
                ' small" id="' + buttons[b].id + '">' + buttons[b].label + '</button>';
      }
      html += '</div>';
    }
    emailSteps.innerHTML = html;
    emailSteps.className = 'email-steps show';
    try { emailSteps.scrollIntoView({behavior:'smooth', block:'nearest'}); } catch(e){}
  }

  function copySubject(subject){
    try {
      if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext){
        navigator.clipboard.writeText(subject);
        return true;
      }
    } catch(e){}
    return false;
  }

  function canShareFiles(){
    try {
      if (!(navigator.canShare && navigator.share)) return false;
      var probe = new File([new Blob(['x'],{type:'application/pdf'})], 'p.pdf', {type:'application/pdf'});
      return !!navigator.canShare({files:[probe]});
    } catch(e){ return false; }
  }

  /* Two steps on purpose: the share sheet covers the whole screen the moment it
     opens, so the directions have to be read and the subject copied BEFORE it
     appears. The second button supplies the user gesture navigator.share needs. */
  document.getElementById('emailbtn').addEventListener('click', function(){
    var subject = bragSheetLabel();
    var copied  = copySubject(subject);
    var sharing = canShareFiles();

    var items = [];
    items.push('<strong>Get the address from the Discord group.</strong> The email address to send this to is posted there \u2014 it is deliberately not on this page.');

    if (sharing){
      items.push(copied
        ? 'Subject <strong>' + subject + '</strong> is copied to your clipboard.'
        : 'Copy this subject down: <strong>' + subject + '</strong> (your browser blocked the automatic copy).');
      items.push('Tap <strong>Open share sheet</strong> below, then choose <strong>Mail</strong>.');
      items.push('The PDF will already be attached as <code>' + bragSheetFilename() + '</code>.');
      items.push('The subject line comes up blank on iPhone \u2014 tap it and paste. Add the address and send.');
    } else {
      items.push(copied
        ? 'Subject <strong>' + subject + '</strong> is copied to your clipboard.'
        : 'Subject to use: <strong>' + subject + '</strong>');
      items.push('Tap <strong>Download and open draft</strong> below. The PDF saves to your Downloads folder.');
      items.push('Attach <code>' + bragSheetFilename() + '</code> to the draft that opens, add the address, and send.');
      items.push('If no draft opens, your browser has no mail app linked \u2014 just attach the downloaded PDF to an email yourself.');
    }

    stepsPanel('Read this first, then continue', items, [
      {id:'email-go',   label: sharing ? 'Open share sheet' : 'Download and open draft', kind:'primary'},
      {id:'email-copy', label:'Copy subject again'}
    ]);

    document.getElementById('email-copy').addEventListener('click', function(){
      var ok = copySubject(subject);
      this.textContent = ok ? 'Subject copied' : 'Copy failed';
      var btn = this;
      setTimeout(function(){ btn.textContent = 'Copy subject again'; }, 2000);
    });

    document.getElementById('email-go').addEventListener('click', function(){
      if (sharing) shareBragSheet(subject); else emailFallback(subject);
    });
  });

  function shareBragSheet(subject){
    var file;
    try {
      var res = buildBragSheetPDF();
      file = new File([res.blob], bragSheetFilename(), {type:'application/pdf'});
    } catch(e){
      alert('Could not build the PDF on this device.');
      return;
    }
    navigator.share({files:[file], title: subject}).then(function(){
      stepsPanel('Handed off', [
        'If Mail opened, paste the subject, add the address from Discord, and send.'
      ], [{id:'email-copy2', label:'Copy subject again'}]);
      document.getElementById('email-copy2').addEventListener('click', function(){
        var ok = copySubject(subject);
        this.textContent = ok ? 'Subject copied' : 'Copy failed';
      });
    }).catch(function(err){
      if (err && err.name === 'AbortError'){
        stepsPanel('Cancelled', ['Nothing was sent. Tap <strong>Email it</strong> again when you are ready.'], []);
        return;
      }
      emailFallback(subject);
    });
  }

  function emailFallback(subject){
    downloadBragSheetPDF();
    stepsPanel('PDF downloaded', [
      'The PDF saved as <code>' + bragSheetFilename() + '</code> \u2014 check your Downloads folder.',
      'An empty draft is opening with the subject already set.',
      'Attach that PDF, add the address from the Discord group, and send.',
      'If no draft opened, your browser has no mail app linked \u2014 attach the downloaded PDF to an email yourself.'
    ], []);
    var body = 'The brag sheet PDF has been saved to this device. Attach it to this message before sending.';
    setTimeout(function(){
      window.location.href = 'mailto:?subject=' + encodeURIComponent(subject) +
                             '&body=' + encodeURIComponent(body);
    }, 700);
  }

  document.getElementById('pdfbtn').addEventListener('click', function(){
    try {
      downloadBragSheetPDF();
    } catch(e){
      alert('Could not build the PDF on this device. Use the Print button instead.');
    }
  });

  document.getElementById('printbtn').addEventListener('click', function(){
    buildPrintView();
    window.print();
  });
  window.addEventListener('beforeprint', buildPrintView);

  /* ---------- save / load ---------- */
  document.getElementById('save').addEventListener('click', function(){
    var data = {version:2, fields:{}, collaterals:collaterals(),
                lines:document.getElementById('f_lines').value,
                chars:document.getElementById('f_chars').value};
    var f = fields();
    for (var i = 0; i < f.length; i++) data.fields[f[i].id] = f[i].value;

    var nm = (document.getElementById('f_name').value.trim() || 'bragsheet').replace(/[^A-Za-z0-9_-]/g,'_');
    var blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'});
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = nm + '_brag_sheet.json';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
  });

  document.getElementById('loadbtn').addEventListener('click', function(){
    document.getElementById('loadfile').click();
  });

  document.getElementById('loadfile').addEventListener('change', function(e){
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(ev){
      var data;
      try { data = JSON.parse(ev.target.result); }
      catch(err){ alert('That file is not a saved brag sheet.'); return; }
      if (!data || !data.fields){ alert('That file is not a saved brag sheet.'); return; }

      applyData(data);
      syncCpo();
      updatePeriod();
      refresh();
      autosave();
      e.target.value = '';
    };
    reader.readAsText(file);
  });

  window.addEventListener('load', function(){ updatePeriod(); });

  document.getElementById('clear').addEventListener('click', function(){
    if (!confirm('Clear everything on this sheet? Save a draft first if you want to keep it.')) return;
    var els = document.querySelectorAll('[data-field]');
    for (var i = 0; i < els.length; i++){
      if (els[i].tagName === 'SELECT') els[i].selectedIndex = 0;
      else els[i].value = '';
    }
    applyDefaultPeriod(true);       // restore the period defaults on periodic pages
    collList.innerHTML = '';
    addCollRow();
    updatePeriod();
    output.className = '';
    promptText.value = '';
    wipeStore();
    syncCpo();
    refresh();
    window.scrollTo(0, 0);
  });

})();
