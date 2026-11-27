// ==UserScript==
// @name         ttyd 移动端方向键
// @namespace    https://userhali.com/
// @version      1.0.0
// @description  给 ttyd 网页终端加悬浮方向键（↑↓←→/回车/Esc/Tab/Ctrl+C），手机上能操作 agy 这类 TUI。按键直接走 ttyd 的 WebSocket 发，不依赖输入框焦点；按钮用 pointerdown + preventDefault，不抢焦点，手机键盘不会被点没。
// @author       Hali
// @match        http://127.0.0.1:*/*
// @match        http://localhost:*/*
// @include      /^http:\/\/127\.0\.0\.1:\d+\//
// @include      /^http:\/\/localhost:\d+\//
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  /* ---- ttyd 协议：客户端发给服务端的输入帧 = '0' + 内容 ---- */
  var KEYS = {
    up: '\x1b[A', down: '\x1b[B', right: '\x1b[C', left: '\x1b[D',
    enter: '\r', esc: '\x1b', tab: '\t', ctrlC: '\x03', ctrlD: '\x04',
    pgup: '\x1b[5~', pgdn: '\x1b[6~', home: '\x1b[H', end: '\x1b[F'
  };

  /* ---- 拦截 WebSocket，抓到 ttyd 的那条连接 ---- */
  var ttydSockets = [];
  var NativeWS = window.WebSocket;
  function PatchedWS(url, protocols) {
    var ws = protocols === undefined ? new NativeWS(url) : new NativeWS(url, protocols);
    try {
      var u = String(url);
      if (u.indexOf('/ws') !== -1 || u.indexOf('ttyd') !== -1) ttydSockets.push(ws);
    } catch (e) { /* ignore */ }
    return ws;
  }
  PatchedWS.prototype = NativeWS.prototype;
  PatchedWS.CONNECTING = NativeWS.CONNECTING;
  PatchedWS.OPEN = NativeWS.OPEN;
  PatchedWS.CLOSING = NativeWS.CLOSING;
  PatchedWS.CLOSED = NativeWS.CLOSED;
  window.WebSocket = PatchedWS;

  function sendRaw(data) {
    var sent = false;
    for (var i = 0; i < ttydSockets.length; i++) {
      var ws = ttydSockets[i];
      if (ws && ws.readyState === 1) { try { ws.send('0' + data); sent = true; } catch (e) { /* ignore */ } }
    }
    return sent;
  }

  /* ---- 兜底：合成 keydown 发给 xterm 的输入框 ---- */
  function sendViaTextarea(key, code, keyCode) {
    var ta = document.querySelector('.xterm-helper-textarea')
      || document.querySelector('.xterm textarea')
      || document.querySelector('textarea');
    if (!ta) return false;
    var ev;
    try {
      ev = new KeyboardEvent('keydown', { key: key, code: code, bubbles: true, cancelable: true });
      Object.defineProperty(ev, 'keyCode', { value: keyCode });
      Object.defineProperty(ev, 'which', { value: keyCode });
    } catch (e) { return false; }
    ta.dispatchEvent(ev);
    return true;
  }
  var TEXTAREA_KEYS = {
    up: ['ArrowUp', 'ArrowUp', 38], down: ['ArrowDown', 'ArrowDown', 40],
    right: ['ArrowRight', 'ArrowRight', 39], left: ['ArrowLeft', 'ArrowLeft', 37],
    enter: ['Enter', 'Enter', 13], esc: ['Escape', 'Escape', 27], tab: ['Tab', 'Tab', 9]
  };

  function sendKey(name) {
    var data = KEYS[name];
    if (data === undefined) return;
    if (sendRaw(data)) return;
    var t = TEXTAREA_KEYS[name];
    if (t) sendViaTextarea(t[0], t[1], t[2]);
    else if (name === 'ctrlC') sendViaTextarea('c', 'KeyC', 67);
  }

  /* ---- 悬浮键盘 UI ---- */
  var PANEL_ID = 'ttyd-mk-panel';
  function css() {
    var s = document.createElement('style');
    s.textContent = [
      '#' + PANEL_ID + '{position:fixed;right:10px;bottom:76px;z-index:2147483647;',
      'font-family:system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none}',
      '#' + PANEL_ID + ' .mk-box{background:rgba(20,22,26,.92);border:1px solid #3a3f46;border-radius:14px;',
      'padding:8px;box-shadow:0 8px 28px rgba(0,0,0,.5)}',
      '#' + PANEL_ID + ' .mk-head{display:flex;align-items:center;justify-content:space-between;',
      'color:#9aa0a8;font-size:11px;padding:0 4px 6px;cursor:grab;touch-action:none}',
      '#' + PANEL_ID + ' .mk-head b{color:#e8eaed;font-weight:600}',
      '#' + PANEL_ID + ' .mk-hide{background:none;border:none;color:#9aa0a8;font-size:14px;padding:2px 6px}',
      '#' + PANEL_ID + ' .mk-grid{display:grid;grid-template-columns:repeat(3,52px);gap:6px}',
      '#' + PANEL_ID + ' .mk-row2{display:grid;grid-template-columns:repeat(3,52px);gap:6px;margin-top:6px}',
      '#' + PANEL_ID + ' button.mk{height:46px;border:1px solid #4a5058;border-radius:10px;background:#2a2e35;',
      'color:#f2f3f5;font-size:17px;font-weight:600;padding:0}',
      '#' + PANEL_ID + ' button.mk:active{background:#4a5058}',
      '#' + PANEL_ID + ' button.mk.fn{font-size:12px}',
      '#' + PANEL_ID + ' button.mk.enter{grid-column:span 2;width:auto}',
      '#' + PANEL_ID + ' .mk-dot{position:fixed;right:10px;bottom:76px;z-index:2147483647;width:44px;height:44px;',
      'border-radius:50%;border:1px solid #4a5058;background:rgba(20,22,26,.92);color:#f2f3f5;font-size:19px}'
    ].join('\n');
    return s;
  }

  function makeBtn(label, name, cls) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'mk' + (cls ? ' ' + cls : '');
    b.textContent = label;
    b.tabIndex = -1; // 不可聚焦：点它不会抢走终端焦点，手机键盘不关闭
    bindKey(b, name);
    return b;
  }

  /* 按住连发：400ms 后每 90ms 重发一次，松开停 */
  function bindKey(btn, name) {
    var timer = null, repeat = null;
    function start(e) {
      if (e.cancelable) e.preventDefault(); // 关键：阻止默认焦点切换，键盘保持打开
      e.stopPropagation();
      sendKey(name);
      clearTimeout(timer); clearInterval(repeat);
      timer = setTimeout(function () {
        repeat = setInterval(function () { sendKey(name); }, 90);
      }, 400);
    }
    function stop() { clearTimeout(timer); clearInterval(repeat); timer = repeat = null; }
    btn.addEventListener('pointerdown', start);
    btn.addEventListener('pointerup', stop);
    btn.addEventListener('pointerleave', stop);
    btn.addEventListener('pointercancel', stop);
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function buildPanel() {
    if (document.getElementById(PANEL_ID)) return;
    document.head.appendChild(css());

    var panel = document.createElement('div');
    panel.id = PANEL_ID;
    var box = document.createElement('div');
    box.className = 'mk-box';

    var head = document.createElement('div');
    head.className = 'mk-head';
    var title = document.createElement('b'); title.textContent = 'ttyd 方向键';
    var hide = document.createElement('button');
    hide.type = 'button'; hide.className = 'mk-hide'; hide.textContent = '—'; hide.tabIndex = -1;
    head.appendChild(title); head.appendChild(hide);
    box.appendChild(head);

    var grid = document.createElement('div');
    grid.className = 'mk-grid';
    grid.appendChild(document.createElement('span'));
    grid.appendChild(makeBtn('↑', 'up'));
    grid.appendChild(document.createElement('span'));
    grid.appendChild(makeBtn('←', 'left'));
    grid.appendChild(makeBtn('↓', 'down'));
    grid.appendChild(makeBtn('→', 'right'));
    box.appendChild(grid);

    var row2 = document.createElement('div');
    row2.className = 'mk-row2';
    row2.appendChild(makeBtn('Esc', 'esc', 'fn'));
    row2.appendChild(makeBtn('Tab', 'tab', 'fn'));
    row2.appendChild(makeBtn('^C', 'ctrlC', 'fn'));
    box.appendChild(row2);

    var row3 = document.createElement('div');
    row3.className = 'mk-row2';
    row3.appendChild(makeBtn('PgUp', 'pgup', 'fn'));
    row3.appendChild(makeBtn('PgDn', 'pgdn', 'fn'));
    row3.appendChild(makeBtn('回车', 'enter', 'fn enter'));
    box.appendChild(row3);

    panel.appendChild(box);
    document.body.appendChild(panel);

    /* 收起后留一个圆按钮点回来 */
    var dot = document.createElement('button');
    dot.type = 'button'; dot.className = 'mk-dot'; dot.textContent = '⌨';
    dot.tabIndex = -1; dot.style.display = 'none';
    dot.addEventListener('pointerdown', function (e) { if (e.cancelable) e.preventDefault(); e.stopPropagation(); });
    dot.addEventListener('click', function () { panel.style.display = ''; dot.style.display = 'none'; });
    document.body.appendChild(dot);
    hide.addEventListener('pointerdown', function (e) { if (e.cancelable) e.preventDefault(); e.stopPropagation(); });
    hide.addEventListener('click', function () { panel.style.display = 'none'; dot.style.display = ''; });

    /* 拖动标题栏移动面板 */
    var sx, sy, ox, oy, dragging = false;
    head.addEventListener('pointerdown', function (e) {
      if (e.target === hide) return;
      if (e.cancelable) e.preventDefault();
      dragging = true; sx = e.clientX; sy = e.clientY;
      var r = panel.getBoundingClientRect(); ox = r.left; oy = r.top;
      panel.style.left = ox + 'px'; panel.style.top = oy + 'px';
      panel.style.right = 'auto'; panel.style.bottom = 'auto';
    });
    document.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      panel.style.left = Math.max(0, ox + e.clientX - sx) + 'px';
      panel.style.top = Math.max(0, oy + e.clientY - sy) + 'px';
    });
    document.addEventListener('pointerup', function () { dragging = false; });
  }

  /* 只在 ttyd 页面显示：等 xterm 出现，或已抓到 /ws 连接 */
  function ready() {
    return !!document.querySelector('.xterm') || ttydSockets.length > 0;
  }
  function init() {
    if (!document.body) return;
    if (ready()) { buildPanel(); return; }
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      if (ready() || tries > 30) { clearInterval(iv); if (ready()) buildPanel(); }
    }, 500);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
