/* Sportzy study guide. Plain JavaScript with no dependencies. The page stays usable if storage is blocked. */
(function () {
  'use strict';

  var PREFIX = 'sportzy-guide:';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var store = {
    get: function (key, fallback) {
      try {
        var raw = window.localStorage.getItem(PREFIX + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (err) {
        return fallback;
      }
    },
    set: function (key, value) {
      try {
        window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      } catch (err) {
        /* Private windows may block storage; the guide still works for this visit */
      }
    },
  };

  function $(selector, root) { return (root || document).querySelector(selector); }
  function $$(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === 'class') node.className = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function svgEl(tag, attrs, text) {
    var node = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    if (text !== undefined) node.textContent = text;
    return node;
  }

  var topics = $$('.topic');
  var ids = topics.map(function (topic) { return topic.id; });
  var titles = {};
  topics.forEach(function (topic) { titles[topic.id] = $('h2', topic).textContent; });
  var learned = store.get('learned', []);
  if (!Array.isArray(learned)) learned = [];
  var current = null;
  var allMode = false;

  /* ── Theme ─────────────────────────────────────────────────────────────── */
  var themeBtn = $('#themeBtn');
  function isDark() {
    var forced = document.documentElement.getAttribute('data-theme');
    if (forced) return forced === 'dark';
    return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function syncThemeButton() {
    themeBtn.textContent = isDark() ? 'בהיר' : 'כהה';
    themeBtn.setAttribute('aria-label', isDark() ? 'מעבר למצב בהיר' : 'מעבר למצב כהה');
  }
  themeBtn.addEventListener('click', function () {
    var next = isDark() ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    store.set('theme', next);
    syncThemeButton();
  });
  syncThemeButton();

  /* ── Label backgrounds: a line crossing a label stays readable ─────────── */
  function drawLabelBacks(root) {
    $$('svg text.lbl', root).forEach(function (text) {
      if (typeof text.getBBox !== 'function') return;
      var box;
      try { box = text.getBBox(); } catch (err) { return; }
      if (!box || !box.width) return;
      var bg = text.previousElementSibling;
      if (!bg || !bg.classList || !bg.classList.contains('lbl-bg')) {
        bg = svgEl('rect', { class: 'lbl-bg', rx: 3 });
        text.parentNode.insertBefore(bg, text);
      }
      bg.setAttribute('x', box.x - 3);
      bg.setAttribute('y', box.y - 1);
      bg.setAttribute('width', box.width + 6);
      bg.setAttribute('height', box.height + 2);
    });
  }
  function drawVisibleLabels() {
    topics.forEach(function (topic) {
      if (topic.offsetParent !== null || topic.classList.contains('active')) drawLabelBacks(topic);
    });
  }

  /* ── Sidebar, progress ─────────────────────────────────────────────────── */
  var toc = $('#toc');
  ids.forEach(function (id, index) {
    var li = el('li', { 'data-topic': id });
    var link = el('a', { href: '#' + id });
    link.appendChild(el('span', { class: 'toc-num' }, String(index + 1)));
    link.appendChild(el('span', {}, titles[id]));
    link.appendChild(el('span', { class: 'toc-check', 'aria-hidden': 'true' }, '✔'));
    li.appendChild(link);
    toc.appendChild(li);
  });

  function isLearned(id) { return learned.indexOf(id) !== -1; }
  function renderProgress() {
    var done = ids.filter(isLearned).length;
    $('#meterFill').style.width = (done / ids.length) * 100 + '%';
    $('#meterText').textContent = done + '/' + ids.length;
    // The app's own comment states: a comment is 'pending' until it becomes 'visible'
    $('#meterStatus').textContent = done === ids.length ? "status='visible'" : "status='pending'";
    $('#meter').setAttribute('aria-label', 'נלמדו ' + done + ' מתוך ' + ids.length + ' נושאים');
    $$('li[data-topic]', toc).forEach(function (li) {
      var yes = isLearned(li.getAttribute('data-topic'));
      li.classList.toggle('done', yes);
      var link = $('a', li);
      link.setAttribute('aria-label', li.textContent.replace('✔', '').trim() + (yes ? ' (נלמד)' : ''));
    });
    topics.forEach(function (topic) {
      var box = $('.learned-box', topic);
      if (box) box.checked = isLearned(topic.id);
    });
  }
  function setLearned(id, yes) {
    learned = learned.filter(function (item) { return item !== id; });
    if (yes) learned.push(id);
    store.set('learned', learned);
    renderProgress();
  }

  /* ── Topic chrome: eyebrow, learned box, previous/next ─────────────────── */
  topics.forEach(function (topic, index) {
    var heading = $('h2', topic);
    heading.setAttribute('tabindex', '-1');
    heading.parentNode.insertBefore(el('span', { class: 'eyebrow' }, 'נושא ' + (index + 1) + ' מתוך ' + topics.length), heading);

    var row = el('div', { class: 'learned-row' });
    var box = el('input', { type: 'checkbox', class: 'learned-box', id: 'learned-' + topic.id });
    box.addEventListener('change', function () { setLearned(topic.id, box.checked); });
    row.appendChild(box);
    row.appendChild(el('label', { for: 'learned-' + topic.id }, 'למדתי את הנושא הזה'));
    heading.parentNode.insertBefore(row, heading.nextSibling);

    var nav = el('nav', { class: 'topic-nav', 'aria-label': 'ניווט בין נושאים' });
    var next = ids[index + 1];
    var prev = ids[index - 1];
    var markBtn = el('button', { type: 'button', class: 'btn primary mark-next' }, next ? 'סימון כנלמד ומעבר לנושא הבא' : 'סימון כנלמד');
    markBtn.addEventListener('click', function () {
      setLearned(topic.id, true);
      if (next) go(next, true);
    });
    nav.appendChild(markBtn);
    var cards = el('div', { class: 'nav-cards' });
    if (prev) {
      var prevCard = el('a', { class: 'nav-card prev', href: '#' + prev });
      prevCard.appendChild(el('small', {}, '→ הקודם'));
      prevCard.appendChild(el('b', {}, titles[prev]));
      cards.appendChild(prevCard);
    }
    if (next) {
      var nextCard = el('a', { class: 'nav-card next', href: '#' + next });
      nextCard.appendChild(el('small', {}, 'הבא ←'));
      nextCard.appendChild(el('b', {}, titles[next]));
      cards.appendChild(nextCard);
    }
    nav.appendChild(cards);
    topic.appendChild(nav);
  });

  /* ── Navigation ────────────────────────────────────────────────────────── */
  function show(id, moveFocus) {
    current = id;
    store.set('last', id);
    topics.forEach(function (topic) { topic.classList.toggle('active', topic.id === id); });
    $$('li[data-topic] a', toc).forEach(function (link) {
      if (link.getAttribute('href') === '#' + id) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    document.title = titles[id] + ' · Sportzy מדריך לימוד';
    closeDrawer();
    if (allMode) {
      var target = document.getElementById(id);
      if (target && target.scrollIntoView) target.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
    }
    if (moveFocus) {
      var heading = $('#' + id + ' h2');
      if (heading && heading.focus) heading.focus({ preventScroll: true });
    }
    drawVisibleLabels();
  }
  function go(id, moveFocus) {
    if (ids.indexOf(id) === -1) return;
    if (location.hash === '#' + id) show(id, moveFocus);
    else {
      pendingFocus = Boolean(moveFocus);
      location.hash = id;
    }
  }
  var pendingFocus = false;
  window.addEventListener('hashchange', function () {
    var id = location.hash.slice(1);
    if (ids.indexOf(id) !== -1) {
      if (isSearching()) clearSearch();
      show(id, pendingFocus);
      pendingFocus = false;
    }
  });
  function step(delta) {
    var index = ids.indexOf(current) + delta;
    if (index >= 0 && index < ids.length) go(ids[index], true);
  }

  var allBtn = $('#allBtn');
  function setAllMode(on) {
    allMode = on;
    document.body.classList.toggle('all', on);
    allBtn.setAttribute('aria-pressed', String(on));
    store.set('all', on);
    if (!on) show(current);
    drawVisibleLabels();
  }
  allBtn.addEventListener('click', function () { setAllMode(!allMode); });

  /* ── Drawer ────────────────────────────────────────────────────────────── */
  var menuBtn = $('#menuBtn');
  function closeDrawer() {
    document.body.classList.remove('drawer');
    menuBtn.setAttribute('aria-expanded', 'false');
  }
  menuBtn.addEventListener('click', function () {
    var open = document.body.classList.toggle('drawer');
    menuBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      var link = $('a[aria-current]', toc) || $('a', toc);
      if (link) link.focus();
    }
  });
  $('#scrim').addEventListener('click', closeDrawer);

  /* ── Search ────────────────────────────────────────────────────────────── */
  var search = $('#search');
  var searchStatus = $('#searchStatus');
  var searchTimer = null;
  function isSearching() { return document.body.classList.contains('searching'); }
  function removeMarks() {
    $$('mark.hit').forEach(function (mark) {
      var parent = mark.parentNode;
      parent.replaceChild(document.createTextNode(mark.textContent), mark);
      parent.normalize();
    });
    $$('details[data-search-opened]').forEach(function (details) {
      details.open = false;
      details.removeAttribute('data-search-opened');
    });
    topics.forEach(function (topic) { topic.classList.remove('hit-topic'); });
  }
  function clearSearch() {
    search.value = '';
    removeMarks();
    document.body.classList.remove('searching');
    searchStatus.textContent = '';
    if (!allMode && current) show(current);
  }
  function runSearch() {
    var query = search.value.trim().toLowerCase();
    removeMarks();
    if (query.length < 2) {
      document.body.classList.remove('searching');
      searchStatus.textContent = '';
      if (!allMode && current) drawVisibleLabels();
      return;
    }
    document.body.classList.add('searching');
    var total = 0;
    var topicCount = 0;
    topics.forEach(function (topic) {
      var walker = document.createTreeWalker(topic, NodeFilter.SHOW_TEXT, {
        acceptNode: function (node) {
          var parent = node.parentNode;
          if (parent.closest('svg, script, style, button, .topic-nav, .learned-row, .eyebrow')) return NodeFilter.FILTER_REJECT;
          return node.nodeValue.toLowerCase().indexOf(query) === -1 ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_ACCEPT;
        },
      });
      var nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(function (node) {
        var text = node.nodeValue;
        var lower = text.toLowerCase();
        var fragment = document.createDocumentFragment();
        var from = 0;
        var at = lower.indexOf(query);
        while (at !== -1) {
          fragment.appendChild(document.createTextNode(text.slice(from, at)));
          fragment.appendChild(el('mark', { class: 'hit' }, text.slice(at, at + query.length)));
          total += 1;
          from = at + query.length;
          at = lower.indexOf(query, from);
        }
        fragment.appendChild(document.createTextNode(text.slice(from)));
        var parent = node.parentNode;
        parent.replaceChild(fragment, node);
        var details = parent.closest ? parent.closest('details') : null;
        while (details) {
          if (!details.open) {
            details.open = true;
            details.setAttribute('data-search-opened', '');
          }
          details = details.parentElement ? details.parentElement.closest('details') : null;
        }
      });
      if (nodes.length) {
        topic.classList.add('hit-topic');
        topicCount += 1;
      }
    });
    searchStatus.textContent = total
      ? 'נמצאו ' + total + ' התאמות ב־' + topicCount + ' נושאים. ‏Esc מנקה וחוזר לנושא הנוכחי.'
      : 'לא נמצאו התאמות. ‏Esc מנקה וחוזר לנושא הנוכחי.';
    window.scrollTo(0, 0);
    drawVisibleLabels();
  }
  search.addEventListener('input', function () {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(runSearch, 120);
  });
  search.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      window.clearTimeout(searchTimer);
      clearSearch();
      search.blur();
    }
  });

  /* ── Keyboard ──────────────────────────────────────────────────────────── */
  document.addEventListener('keydown', function (event) {
    var target = event.target;
    var inField = target && target.closest && target.closest('input, textarea, select, [contenteditable]');
    if (event.key === '/' && !inField && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      search.focus();
      return;
    }
    if (inField || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    var zoomDialog = $('#zoom');
    if (zoomDialog && zoomDialog.hasAttribute('open')) return;
    if (target && target.closest && target.closest('.scroll, .fig-scroll, pre')) return;
    // The page reads right to left, so the left arrow moves forward
    if (event.key === 'ArrowLeft') { event.preventDefault(); step(1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); step(-1); }
  });

  /* ── Code blocks ───────────────────────────────────────────────────────── */
  function copyText(text, button) {
    function done(label) {
      button.textContent = label;
      window.setTimeout(function () { button.textContent = 'העתקה'; }, 1400);
    }
    function fallback() {
      var area = el('textarea', { 'aria-hidden': 'true', style: 'position:fixed;opacity:0' });
      area.value = text;
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      area.remove();
      done(ok ? 'הועתק' : 'ההעתקה נכשלה');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done('הועתק'); }, fallback);
    } else {
      fallback();
    }
  }
  $$('pre').forEach(function (pre) {
    var text = pre.textContent;
    if (pre.classList.contains('diff')) {
      pre.textContent = '';
      text.split('\n').forEach(function (line) {
        if (line === '' ) return;
        var kind = line.charAt(0) === '+' ? 'add' : line.charAt(0) === '-' ? 'del' : 'ctx';
        pre.appendChild(el('span', { class: kind }, line));
      });
    }
    var box = el('div', { class: 'code-box' });
    pre.parentNode.insertBefore(box, pre);
    var file = pre.getAttribute('data-file');
    if (file) box.appendChild(el('span', { class: 'file' }, file));
    box.appendChild(pre);
    var button = el('button', { type: 'button', class: 'copy-btn', 'aria-label': 'העתקת הקוד' }, 'העתקה');
    button.addEventListener('click', function () { copyText(text.replace(/\n$/, ''), button); });
    box.appendChild(button);
    pre.setAttribute('tabindex', '0');
  });

  /* ── Zoom ──────────────────────────────────────────────────────────────── */
  var zoom = $('#zoom');
  function openZoom(svg, title) {
    var body = $('.zoom-body', zoom);
    body.textContent = '';
    var copy = svg.cloneNode(true);
    $$('.lbl-bg', copy).forEach(function (bg) { bg.remove(); });
    body.appendChild(copy);
    $('.zoom-title', zoom).textContent = title;
    if (typeof zoom.showModal === 'function') zoom.showModal();
    else zoom.setAttribute('open', '');
    drawLabelBacks(body);
  }
  function closeZoom() {
    if (typeof zoom.close === 'function') zoom.close();
    else zoom.removeAttribute('open');
  }
  $('.zoom-close', zoom).addEventListener('click', closeZoom);
  zoom.addEventListener('click', function (event) { if (event.target === zoom) closeZoom(); });
  function addZoom(figure) {
    var caption = $('figcaption', figure);
    if (!caption || $('.zoom-btn', caption)) return;
    var button = el('button', { type: 'button', class: 'zoom-btn' }, 'הגדלה');
    button.addEventListener('click', function () {
      var label = caption.firstChild ? caption.textContent.replace('הגדלה', '').trim() : '';
      openZoom($('svg', figure), label);
    });
    caption.appendChild(button);
  }

  /* ── Sequence diagrams ─────────────────────────────────────────────────── */
  function buildSequence(data) {
    var colWidth = data.colWidth || 168;
    var top = 56;
    var rowH = 46;
    var margin = 22;
    var width = margin * 2 + colWidth * data.actors.length;
    var extraSelf = data.steps.some(function (s) { return s.from === s.to; }) ? 60 : 0;
    width += extraSelf;
    var height = top + rowH * data.steps.length + 26;
    var xOf = {};
    data.actors.forEach(function (actor, index) { xOf[actor.id] = margin + colWidth * index + colWidth / 2; });

    var svg = svgEl('svg', {
      viewBox: '0 0 ' + width + ' ' + height,
      role: 'img',
      'aria-label': 'תרשים רצף: ' + data.title,
      style: '--min:' + Math.min(width, 900) + 'px;--min-phone:' + Math.min(width, 760) + 'px',
    });
    data.actors.forEach(function (actor) {
      var x = xOf[actor.id];
      svg.appendChild(svgEl('line', { class: 'seq-life', x1: x, y1: 40, x2: x, y2: height - 8 }));
      svg.appendChild(svgEl('rect', { class: 'seq-actor', x: x - colWidth / 2 + 8, y: 6, width: colWidth - 16, height: 34, rx: 7 }));
      svg.appendChild(svgEl('text', { class: 'b mid', x: x, y: 28 }, actor.label));
    });
    var groups = data.steps.map(function (s, index) {
      var y = top + rowH * index + 18;
      var group = svgEl('g', { class: 'seq-step' + (s.res ? ' res' : '') });
      var label = (index + 1) + '. ' + s.label;
      if (s.from === s.to) {
        var x = xOf[s.from];
        group.appendChild(svgEl('path', { d: 'M' + x + ' ' + (y - 8) + ' h34 v18 h-28' }));
        group.appendChild(svgEl('polygon', { points: (x + 6) + ',' + (y + 5) + ' ' + (x + 14) + ',' + (y + 1) + ' ' + (x + 14) + ',' + (y + 9) }));
        group.appendChild(svgEl('text', { class: 'mono sm lbl', x: x + 40, y: y + 5 }, label));
      } else {
        var x1 = xOf[s.from];
        var x2 = xOf[s.to];
        var dir = x2 > x1 ? 1 : -1;
        group.appendChild(svgEl('line', { x1: x1, y1: y + 6, x2: x2 - dir * 8, y2: y + 6 }));
        group.appendChild(svgEl('polygon', { points: x2 + ',' + (y + 6) + ' ' + (x2 - dir * 9) + ',' + (y + 1) + ' ' + (x2 - dir * 9) + ',' + (y + 11) }));
        group.appendChild(svgEl('text', { class: 'mono sm mid lbl', x: (x1 + x2) / 2, y: y - 2 }, label));
      }
      svg.appendChild(group);
      return group;
    });
    return { svg: svg, groups: groups };
  }

  function mountSequence(host, data) {
    host.classList.add('seq');
    host.appendChild(el('h4', { class: 'seq-title' }, data.title));
    if (data.intro) host.appendChild(el('p', {}, data.intro));
    var built = buildSequence(data);

    // The controls sit above the tall diagram, so they stay in view while stepping through it
    var controls = el('div', { class: 'seq-controls' });
    var prev = el('button', { type: 'button', class: 'btn' }, 'הקודם');
    var next = el('button', { type: 'button', class: 'btn primary' }, 'הבא');
    var all = el('button', { type: 'button', class: 'btn' }, 'הצגת הכול');
    var pos = el('span', { class: 'seq-pos', 'aria-live': 'polite' });
    controls.appendChild(prev);
    controls.appendChild(next);
    controls.appendChild(all);
    controls.appendChild(pos);
    host.appendChild(controls);

    var text = el('div', { class: 'seq-text', 'aria-live': 'polite' });
    host.appendChild(text);

    var figure = el('figure', { class: 'diagram' });
    var scroll = el('div', { class: 'fig-scroll', tabindex: '0' });
    scroll.appendChild(built.svg);
    figure.appendChild(scroll);
    figure.appendChild(el('figcaption', {}, data.title));
    host.appendChild(figure);
    addZoom(figure);

    var listWrap = el('details', { class: 'seq-all' });
    listWrap.appendChild(el('summary', {}, 'כל השלבים כרשימה'));
    var inner = el('div', { class: 'inner' });
    var list = el('ol');
    data.steps.forEach(function (s) {
      var li = el('li');
      li.appendChild(document.createTextNode(s.text + ' '));
      if (s.where) li.appendChild(el('code', {}, s.where));
      list.appendChild(li);
    });
    inner.appendChild(list);
    listWrap.appendChild(inner);
    host.appendChild(listWrap);

    var index = -1;
    function render() {
      built.groups.forEach(function (group, i) {
        group.classList.remove('cur', 'future');
        if (index === -2) return;
        if (index === i) group.classList.add('cur');
        else if (i > index) group.classList.add('future');
      });
      text.textContent = '';
      if (index === -2) {
        pos.textContent = 'כל ' + data.steps.length + ' השלבים';
        text.appendChild(el('p', {}, data.summary || 'כל ההודעות מוצגות. לחיצה על "הבא" מתחילה מהשלב הראשון.'));
      } else if (index === -1) {
        pos.textContent = 'שלב 0 מתוך ' + data.steps.length;
        text.appendChild(el('p', {}, 'לוחצים על "הבא" כדי לעבור הודעה אחרי הודעה.'));
      } else {
        var s = data.steps[index];
        pos.textContent = 'שלב ' + (index + 1) + ' מתוך ' + data.steps.length;
        text.appendChild(el('p', {}, s.text));
        if (s.where) {
          var where = el('p', { class: 'seq-where' });
          where.appendChild(el('code', {}, s.where));
          text.appendChild(where);
        }
      }
      prev.disabled = index <= 0;
      next.disabled = index === data.steps.length - 1;
    }
    next.addEventListener('click', function () { index = index < 0 ? 0 : index + 1; render(); });
    prev.addEventListener('click', function () { index -= 1; render(); });
    all.addEventListener('click', function () { index = -2; render(); });
    render();
  }

  var sequences = window.SEQ_DATA || {};
  $$('[data-seq]').forEach(function (host) {
    var data = sequences[host.getAttribute('data-seq')];
    if (data) mountSequence(host, data);
  });

  /* ── Zoom buttons on static diagrams ───────────────────────────────────── */
  $$('figure.diagram').forEach(addZoom);

  /* ── Simulator ─────────────────────────────────────────────────────────── */
  var simRoot = $('#sim');
  if (simRoot && window.SIM_SCENARIOS) {
    var simButtons = $('.sim-buttons', simRoot);
    var simOut = $('.sim-out', simRoot);
    var scenarios = window.SIM_SCENARIOS;
    function runScenario(scenario, button) {
      $$('.on', simRoot).forEach(function (node) { node.classList.remove('on'); });
      $$('.btn', simButtons).forEach(function (other) { other.setAttribute('aria-pressed', 'false'); });
      button.setAttribute('aria-pressed', 'true');
      scenario.path.forEach(function (id) {
        $$('[data-sim~="' + id + '"]', simRoot).forEach(function (node) { node.classList.add('on'); });
      });
      simOut.textContent = '';
      simOut.appendChild(el('strong', {}, scenario.result + ' '));
      simOut.appendChild(document.createTextNode(scenario.text));
    }
    scenarios.forEach(function (scenario, index) {
      var button = el('button', { type: 'button', class: 'btn', 'aria-pressed': 'false' }, scenario.name);
      button.addEventListener('click', function () { runScenario(scenario, button); });
      simButtons.appendChild(button);
      if (index === scenarios.length - 1) runScenario(scenario, button);
    });

    var intervalSel = $('#simInterval');
    var callsSel = $('#simCalls');
    var budgetOut = $('#simBudget');
    // Numbers from the code: the persona weights give 69.6% text actions, and randint(1, 3) averages 2 agents
    function renderBudget() {
      var interval = Number(intervalSel.value);
      var calls = Number(callsSel.value);
      var perHour = (3600 / interval) * 2 * 0.696;
      var hours = calls / perHour;
      var lasts = hours >= 24
        ? 'התקציב מספיק ליממה שלמה, ו־Gemini כותב עד סוף היום.'
        : 'התקציב נגמר בערך ' + hours.toFixed(1) + ' שעות אחרי חצות שעון פסיפיק, ומשם תבניות עד היום הבא.';
      budgetOut.textContent = 'בערך ' + perHour.toFixed(1) + ' קריאות בשעה. ' + lasts;
      var label = $('#simEdgeRate');
      if (label) {
        label.textContent = 'interval≈' + interval + 's · ' + perHour.toFixed(1) + ' calls/h';
        drawVisibleLabels();
      }
    }
    intervalSel.addEventListener('change', renderBudget);
    callsSel.addEventListener('change', renderBudget);
    renderBudget();
  }

  /* ── Cookbook drill and Q&A ────────────────────────────────────────────── */
  function randomOf(items) { return items[Math.floor(Math.random() * items.length)]; }
  function openOne(items, chosen, focusBody) {
    items.forEach(function (item) { item.open = item === chosen; });
    chosen.classList.remove('flash');
    void chosen.offsetWidth;
    chosen.classList.add('flash');
    if (chosen.scrollIntoView) chosen.scrollIntoView({ block: 'center' });
    var summary = $('summary', chosen);
    if (focusBody && summary) summary.focus({ preventScroll: true });
  }
  var lastRecipe = null;
  $$('[data-action="drill"]').forEach(function (button) {
    button.addEventListener('click', function () {
      var recipes = $$('details.recipe');
      var pick = randomOf(recipes.filter(function (r) { return r !== lastRecipe; }));
      lastRecipe = pick;
      openOne(recipes, pick, true);
    });
  });
  var lastQuestion = null;
  $$('[data-action="random-q"]').forEach(function (button) {
    button.addEventListener('click', function () {
      var questions = $$('details.qa');
      var pick = randomOf(questions.filter(function (q) { return q !== lastQuestion; }));
      lastQuestion = pick;
      questions.forEach(function (q) { q.open = false; });
      pick.classList.add('flash');
      if (pick.scrollIntoView) pick.scrollIntoView({ block: 'center' });
      var summary = $('summary', pick);
      if (summary) summary.focus({ preventScroll: true });
    });
  });
  $$('[data-action="reveal-all"]').forEach(function (button) {
    button.addEventListener('click', function () { $$('details.qa').forEach(function (q) { q.open = true; }); });
  });
  $$('[data-action="hide-all"]').forEach(function (button) {
    button.addEventListener('click', function () { $$('details.qa').forEach(function (q) { q.open = false; }); });
  });

  /* ── Start ─────────────────────────────────────────────────────────────── */
  renderProgress();
  var fromHash = location.hash.slice(1);
  var start = ids.indexOf(fromHash) !== -1 ? fromHash : store.get('last', ids[0]);
  if (ids.indexOf(start) === -1) start = ids[0];
  if (fromHash !== start && window.history && history.replaceState) history.replaceState(null, '', '#' + start);
  show(start);
  if (store.get('all', false)) setAllMode(true);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawVisibleLabels);
  window.addEventListener('load', drawVisibleLabels);
})();
