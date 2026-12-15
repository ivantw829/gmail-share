// Gmail Share 說明網站互動：深淺色切換、手機選單、複製按鈕、遮蔽試玩
(function () {
  'use strict';

  // ---------- 深淺色 ----------
  var root = document.documentElement;
  var themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('gmail-share-docs-theme', next); } catch (e) {}
    });
  }

  // ---------- 手機選單 ----------
  var menuBtn = document.getElementById('mobile-menu-btn');
  var navLinks = document.getElementById('nav-links');
  if (menuBtn && navLinks) {
    menuBtn.addEventListener('click', function () {
      var open = navLinks.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    navLinks.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        navLinks.classList.remove('open');
        menuBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // ---------- 複製按鈕 ----------
  document.querySelectorAll('.copy-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var src = document.getElementById(btn.getAttribute('data-copy'));
      if (!src || !navigator.clipboard) return;
      navigator.clipboard.writeText(src.textContent).then(function () {
        btn.textContent = '已複製';
        setTimeout(function () { btn.textContent = '複製'; }, 1600);
      });
    });
  });

  // ---------- 遮蔽試玩（與擴充功能 src/editor/redact.ts 同一套做法的精簡版） ----------
  var mail = document.getElementById('demo-mail');
  var stage = document.getElementById('demo-stage');
  var redactBtn = document.getElementById('demo-redact');
  var resetBtn = document.getElementById('demo-reset');
  if (!mail || !stage) return;

  var initialHtml = mail.innerHTML;
  var originals = { pre: '0900-000-000' }; // 預先遮好的示範電話（虛構）
  var seq = 0;

  function maskText(text) {
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      var cp = ch.charCodeAt(0);
      if (ch === ' ' || ch === '\n' || ch === '\t') out += ' ';
      else if (cp >= 0x2e80) out += '口';
      else out += 'x';
    }
    return out;
  }

  function currentRange() {
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    var r = sel.getRangeAt(0);
    return !r.collapsed && mail.contains(r.commonAncestorContainer) ? r : null;
  }

  function redactSelection() {
    var range = currentRange();
    if (!range) return;
    var container = range.commonAncestorContainer;
    var nodes = [];
    if (container.nodeType === 3) nodes.push(container);
    else {
      var w = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      for (var n = w.nextNode(); n; n = w.nextNode()) nodes.push(n);
    }
    var group = 'g' + (++seq);
    var targets = [];
    nodes.forEach(function (node) {
      if (!range.intersectsNode(node) || node.parentElement.closest('.redact')) return;
      var start = node === range.startContainer ? range.startOffset : 0;
      var end = node === range.endContainer ? range.endOffset : node.length;
      if (end > start && node.data.slice(start, end).trim()) targets.push([node, start, end]);
    });
    targets.forEach(function (t) {
      var node = t[0];
      if (t[2] < node.length) node.splitText(t[2]);
      if (t[1] > 0) node = node.splitText(t[1]);
      var text = node.data;
      var lead = text.length - text.replace(/^\s+/, '').length;
      var trail = text.length - text.replace(/\s+$/, '').length;
      if (trail) node.splitText(text.length - trail);
      if (lead) node = node.splitText(lead);
      var span = document.createElement('span');
      span.className = 'redact';
      span.setAttribute('data-group', group);
      span.setAttribute('aria-label', '已遮蔽');
      var key = group + '-' + Math.random().toString(36).slice(2, 8);
      span.setAttribute('data-rid', key);
      originals[key] = node.data;
      span.textContent = maskText(node.data);
      node.parentNode.replaceChild(span, node);
    });
    window.getSelection().removeAllRanges();
    refresh();
  }

  function unredact(group) {
    mail.querySelectorAll('.redact[data-group="' + group + '"]').forEach(function (span) {
      var key = span.getAttribute('data-rid') || group;
      var text = document.createTextNode(originals[key] || '');
      var parent = span.parentNode;
      parent.replaceChild(text, span);
      parent.normalize();
    });
  }

  function refresh() {
    redactBtn.disabled = !currentRange();
  }

  document.addEventListener('selectionchange', refresh);
  redactBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
  redactBtn.addEventListener('click', redactSelection);
  document.addEventListener('keydown', function (e) {
    if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey && !e.altKey && currentRange()) {
      e.preventDefault();
      redactSelection();
    }
  });
  mail.addEventListener('click', function (e) {
    var bar = e.target.closest('.redact');
    if (bar && window.getSelection().isCollapsed) unredact(bar.getAttribute('data-group'));
  });
  resetBtn.addEventListener('click', function () {
    mail.innerHTML = initialHtml;
    refresh();
  });

  document.querySelectorAll('.demo-themes button').forEach(function (btn) {
    btn.addEventListener('click', function () {
      stage.setAttribute('data-look', btn.getAttribute('data-look'));
      document.querySelectorAll('.demo-themes button').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b === btn));
      });
    });
  });
})();
