(function () {
  'use strict';

  let activeToastGroup = null;
  const activeToastRows = [];
  const MAX_TOAST_ROWS = 4;

  function escapeHtml(value) {
    if (typeof window.escapeHtml === 'function') {
      return window.escapeHtml(value);
    }
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function translate(str) {
    if (typeof window.t === 'function') {
      return window.t(str);
    }
    return str;
  }

  function showToast(message, type = 'info', duration = null) {
    if (!message) return;
    if (typeof message === 'string') {
      const lower = message.toLowerCase();
      if (lower.includes('extract audio stream') || lower.includes('load audio stream') || lower.includes('locate track audio stream') || lower.includes('failed to extract')) {
        message = "Track can't be loaded";
      }
    }
    message = translate(message);

    const container = document.getElementById('toast-container');
    if (!container) return;

    const cleanMessage = String(message).charAt(0).toUpperCase() + String(message).slice(1);
    const rowLifetime = duration !== null && !isNaN(Number(duration))
      ? Number(duration)
      : (type === 'error' ? 4000 : 2600);

    const existing = activeToastRows.find(r => r.cleanMessage === cleanMessage && r.type === type);
    if (existing) {
      existing.count++;
      let badge = existing.el.querySelector('.toast-badge');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'toast-badge';
        existing.el.appendChild(badge);
      }
      badge.textContent = `x${existing.count}`;
      badge.classList.remove('badge-pop');
      void badge.offsetWidth;
      badge.classList.add('badge-pop');

      if (existing.timer) clearTimeout(existing.timer);
      existing.timer = setTimeout(() => removeToastRow(existing), rowLifetime);
      return;
    }

    if (!activeToastGroup || !activeToastGroup.isConnected || activeToastGroup.classList.contains('leaving')) {
      activeToastGroup = document.createElement('div');
      activeToastGroup.className = 'ailu-toast';
      container.appendChild(activeToastGroup);
    }

    if (activeToastRows.length >= MAX_TOAST_ROWS) {
      const oldest = activeToastRows[0];
      removeToastRow(oldest, true);
    }

    let iconSvg = '';
    if (type === 'error') {
      iconSvg = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ff5449" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    } else if (type === 'success') {
      iconSvg = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 12.5 10 17.5 19 7.5"/></svg>';
    } else if (type === 'warning') {
      iconSvg = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
    } else {
      iconSvg = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
    }

    const rowEl = document.createElement('div');
    rowEl.className = `toast-row ${type}`;
    rowEl.innerHTML = `
      ${iconSvg ? `<span class="toast-icon">${iconSvg}</span>` : ''}
      <span class="toast-text">${escapeHtml(cleanMessage)}</span>
    `;

    const rowObj = {
      el: rowEl,
      cleanMessage,
      type,
      count: 1,
      timer: null
    };

    rowEl.addEventListener('click', (e) => {
      e.stopPropagation();
      removeToastRow(rowObj);
    });

    activeToastRows.push(rowObj);
    activeToastGroup.appendChild(rowEl);

    rowObj.timer = setTimeout(() => {
      removeToastRow(rowObj);
    }, rowLifetime);
  }

  function removeToastRow(rowObj, immediate = false) {
    if (rowObj.timer) {
      clearTimeout(rowObj.timer);
      rowObj.timer = null;
    }
    const idx = activeToastRows.indexOf(rowObj);
    if (idx !== -1) {
      activeToastRows.splice(idx, 1);
    }

    const isLast = activeToastRows.length === 0;
    if (isLast && activeToastGroup) {
      const groupToDismiss = activeToastGroup;
      activeToastGroup = null;
      if (immediate) {
        groupToDismiss.remove();
      } else {
        groupToDismiss.classList.add('leaving');
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          groupToDismiss.remove();
        };
        groupToDismiss.addEventListener('animationend', finish, { once: true });
        setTimeout(finish, 220);
      }
      return;
    }

    if (immediate) {
      rowObj.el.remove();
    } else {
      rowObj.el.classList.add('row-leaving');
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        rowObj.el.remove();
      };
      rowObj.el.addEventListener('animationend', finish, { once: true });
      setTimeout(finish, 240);
    }
  }

  window.showToast = showToast;
  window.removeToastRow = removeToastRow;
})();
