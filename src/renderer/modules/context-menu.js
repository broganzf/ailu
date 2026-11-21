'use strict';

function defaultEscapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Computes viewport-clamped menu coordinates.
 * When `anchor.isSubmenu` is true, flips left if the right edge overflows.
 */
function computeMenuPosition(anchor, menuSize, viewport, margin = 8) {
  const vw = Math.max(200, Number(viewport && viewport.width) || 1280);
  const vh = Math.max(200, Number(viewport && viewport.height) || 800);
  const mw = Math.max(0, Number(menuSize && menuSize.width) || 220);
  const mh = Math.max(0, Number(menuSize && menuSize.height) || 200);

  let x;
  let y;

  if (anchor && anchor.isSubmenu) {
    const rightX = (anchor.right || 0) + 4;
    const leftX = (anchor.left || 0) - mw - 4;
    x = (rightX + mw + margin <= vw) ? rightX : leftX;
    y = (anchor.top || 0) - 6;
  } else {
    const cx = Number(anchor && anchor.x) || 0;
    const cy = Number(anchor && anchor.y) || 0;
    x = (cx + mw + margin > vw) ? (cx - mw) : cx;
    y = (cy + mh + margin > vh) ? (cy - mh) : cy;
  }

  x = Math.max(margin, Math.min(vw - mw - margin, x));
  y = Math.max(margin, Math.min(vh - mh - margin, y));
  return { x: Math.round(x), y: Math.round(y) };
}

/**
 * Cleans up menu item arrays by removing empty submenus, empty sections,
 * and leading, trailing, or consecutive dividers.
 */
function normalizeMenuItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];

  const filtered = [];
  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    if (item.header) {
      filtered.push(item);
      continue;
    }
    if (Array.isArray(item.quickActions)) {
      const qa = item.quickActions.filter(Boolean);
      if (qa.length > 0) filtered.push({ ...item, quickActions: qa });
      continue;
    }
    if (Array.isArray(item.submenu)) {
      const sub = normalizeMenuItems(item.submenu);
      if (sub.length > 0) filtered.push({ ...item, submenu: sub });
      continue;
    }
    filtered.push(item);
  }

  // Drop empty sections (a section followed immediately by another section, divider, or end)
  const withoutEmptySections = [];
  for (let i = 0; i < filtered.length; i++) {
    const cur = filtered[i];
    if (cur.section) {
      let hasActionInSection = false;
      for (let j = i + 1; j < filtered.length; j++) {
        const next = filtered[j];
        if (next.section || next.divider) break;
        hasActionInSection = true;
        break;
      }
      if (!hasActionInSection) continue;
    }
    withoutEmptySections.push(cur);
  }

  // Strip leading, trailing, and consecutive dividers
  const result = [];
  for (const item of withoutEmptySections) {
    if (item.divider) {
      if (result.length === 0) continue;
      const prev = result[result.length - 1];
      if (prev.divider || prev.section) continue;
    }
    result.push(item);
  }
  while (result.length > 0 && result[result.length - 1].divider) {
    result.pop();
  }
  return result;
}

const CHEVRON_SVG = '<svg class="ailu-ctx-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';

function createContextMenuController(options = {}) {
  const translate = typeof options.translate === 'function' ? options.translate : (s) => s;
  const esc = typeof options.escapeHtml === 'function' ? options.escapeHtml : defaultEscapeHtml;

  let menuEl = null;
  let submenuEl = null;
  let activeSubmenuTrigger = null;
  let submenuCloseTimer = null;
  let openedAt = 0;

  function clearSubmenuTimer() {
    if (submenuCloseTimer) {
      clearTimeout(submenuCloseTimer);
      submenuCloseTimer = null;
    }
  }

  function closeSubmenu() {
    clearSubmenuTimer();
    if (activeSubmenuTrigger) {
      activeSubmenuTrigger.classList.remove('submenu-open');
      activeSubmenuTrigger.setAttribute('aria-expanded', 'false');
      activeSubmenuTrigger = null;
    }
    if (submenuEl) {
      submenuEl.classList.remove('open');
      submenuEl.innerHTML = '';
    }
  }

  function close() {
    closeSubmenu();
    if (menuEl) menuEl.classList.remove('open');
  }

  function isOpen() {
    return !!(menuEl && menuEl.classList.contains('open'));
  }

  function getFocusableItems(container) {
    if (!container) return [];
    return Array.from(container.querySelectorAll('.ailu-ctx-item:not([disabled])'));
  }

  function ensureElements() {
    if (!menuEl) {
      menuEl = document.createElement('div');
      menuEl.className = 'ailu-ctx-menu';
      menuEl.setAttribute('role', 'menu');
      document.body.appendChild(menuEl);

      submenuEl = document.createElement('div');
      submenuEl.className = 'ailu-ctx-menu ailu-ctx-submenu';
      submenuEl.setAttribute('role', 'menu');
      document.body.appendChild(submenuEl);

      submenuEl.addEventListener('pointerenter', () => {
        clearSubmenuTimer();
      });
      submenuEl.addEventListener('pointerleave', () => {
        scheduleSubmenuClose();
      });

      document.addEventListener('pointerdown', (ev) => {
        if (!isOpen()) return;
        if (performance.now() - openedAt < 180) return;
        if (menuEl.contains(ev.target) || (submenuEl && submenuEl.contains(ev.target))) return;
        close();
      });

      window.addEventListener('wheel', (ev) => {
        if (!isOpen()) return;
        if (
          menuEl.contains(ev.target) ||
          menuEl.matches(':hover') ||
          (submenuEl && (submenuEl.contains(ev.target) || submenuEl.matches(':hover')))
        ) {
          return;
        }
        close();
      }, { passive: true });

      window.addEventListener('keydown', (ev) => {
        if (!isOpen()) return;
        if (ev.key === 'Escape') {
          ev.preventDefault();
          if (submenuEl && submenuEl.classList.contains('open')) {
            const trigger = activeSubmenuTrigger;
            closeSubmenu();
            if (trigger) trigger.focus();
          } else {
            close();
          }
          return;
        }
        const activeInSub = submenuEl && submenuEl.classList.contains('open') && submenuEl.contains(document.activeElement);
        const activeContainer = activeInSub ? submenuEl : menuEl;
        const focusables = getFocusableItems(activeContainer);
        if (focusables.length === 0) return;
        const idx = focusables.indexOf(document.activeElement);

        if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          focusables[(idx + 1) % focusables.length].focus();
        } else if (ev.key === 'ArrowUp') {
          ev.preventDefault();
          focusables[(idx <= 0 ? focusables.length - 1 : idx - 1)].focus();
        } else if (ev.key === 'ArrowRight' && !activeInSub) {
          const cur = document.activeElement;
          if (cur && cur._openSubmenu) {
            ev.preventDefault();
            cur._openSubmenu(true);
          }
        } else if (ev.key === 'ArrowLeft' && activeInSub) {
          ev.preventDefault();
          const trigger = activeSubmenuTrigger;
          closeSubmenu();
          if (trigger) trigger.focus();
        }
      });
    }
    return menuEl;
  }

  function scheduleSubmenuClose() {
    clearSubmenuTimer();
    submenuCloseTimer = setTimeout(() => {
      closeSubmenu();
    }, 140);
  }

  function renderEntries(container, items, isSubmenu) {
    container.innerHTML = '';
    const cleaned = normalizeMenuItems(items);

    cleaned.forEach((it) => {
      if (it.header) {
        const hdr = document.createElement('div');
        hdr.className = 'ailu-ctx-header';
        const thumbHtml = it.header.thumb
          ? `<img class="ailu-ctx-header-thumb" src="${esc(it.header.thumb)}" alt="" onerror="this.style.display='none'">`
          : '';
        hdr.innerHTML = `
          ${thumbHtml}
          <div class="ailu-ctx-header-meta">
            <div class="ailu-ctx-header-title">${esc(it.header.title || '')}</div>
            ${it.header.subtitle ? `<div class="ailu-ctx-header-sub">${esc(it.header.subtitle)}</div>` : ''}
          </div>
        `;
        container.appendChild(hdr);
        return;
      }

      if (Array.isArray(it.quickActions)) {
        const row = document.createElement('div');
        row.className = 'ailu-ctx-quick-row';
        it.quickActions.forEach((qa) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ailu-ctx-quick-btn' + (qa.active ? ' is-active' : '');
          const lbl = translate(qa.label);
          btn.title = translate(qa.tooltip || qa.label);
          btn.innerHTML = `${qa.icon || ''}<span>${esc(lbl)}</span>`;
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            close();
            if (typeof qa.action === 'function') qa.action();
          });
          row.appendChild(btn);
        });
        container.appendChild(row);
        return;
      }

      if (it.section) {
        const sec = document.createElement('div');
        sec.className = 'ailu-ctx-section';
        sec.textContent = translate(it.section);
        container.appendChild(sec);
        return;
      }

      if (it.divider) {
        const div = document.createElement('div');
        div.className = 'ailu-ctx-divider';
        container.appendChild(div);
        return;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'menuitem');
      const hasSubmenu = Array.isArray(it.submenu) && it.submenu.length > 0;
      btn.className = 'ailu-ctx-item'
        + (it.active ? ' is-active' : '')
        + (it.danger ? ' danger' : '')
        + (hasSubmenu ? ' has-submenu' : '');

      const lbl = translate(it.label);

      if (typeof it.renderCustom === 'function') {
        it.renderCustom(btn, lbl);
      } else {
        btn.innerHTML = `${it.icon || ''}<span class="ailu-ctx-label">${esc(lbl)}</span>${hasSubmenu ? CHEVRON_SVG : ''}`;
      }

      if (hasSubmenu && !isSubmenu) {
        btn.setAttribute('aria-haspopup', 'menu');
        btn.setAttribute('aria-expanded', 'false');

        const openSub = (focusFirst = false) => {
          clearSubmenuTimer();
          if (activeSubmenuTrigger && activeSubmenuTrigger !== btn) {
            activeSubmenuTrigger.classList.remove('submenu-open');
            activeSubmenuTrigger.setAttribute('aria-expanded', 'false');
          }
          activeSubmenuTrigger = btn;
          btn.classList.add('submenu-open');
          btn.setAttribute('aria-expanded', 'true');

          renderEntries(submenuEl, it.submenu, true);
          submenuEl.classList.remove('open');
          submenuEl.style.left = '0px';
          submenuEl.style.top = '0px';

          const triggerRect = btn.getBoundingClientRect();
          const subRect = submenuEl.getBoundingClientRect();
          const pos = computeMenuPosition(
            {
              isSubmenu: true,
              left: triggerRect.left,
              right: triggerRect.right,
              top: triggerRect.top
            },
            { width: subRect.width, height: subRect.height },
            { width: window.innerWidth, height: window.innerHeight }
          );
          submenuEl.style.left = `${pos.x}px`;
          submenuEl.style.top = `${pos.y}px`;
          requestAnimationFrame(() => {
            if (submenuEl && activeSubmenuTrigger === btn) {
              submenuEl.classList.add('open');
              if (focusFirst) {
                const first = getFocusableItems(submenuEl)[0];
                if (first) first.focus();
              }
            }
          });
        };

        btn._openSubmenu = openSub;

        btn.addEventListener('pointerenter', () => {
          openSub(false);
        });
        btn.addEventListener('pointerleave', () => {
          scheduleSubmenuClose();
        });
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (activeSubmenuTrigger === btn && submenuEl.classList.contains('open')) {
            closeSubmenu();
          } else {
            openSub(false);
          }
        });
      } else {
        if (!isSubmenu) {
          btn.addEventListener('pointerenter', () => {
            if (activeSubmenuTrigger) scheduleSubmenuClose();
          });
        }
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          close();
          if (typeof it.action === 'function') it.action();
        });
      }

      container.appendChild(btn);
    });
  }

  function show(e, items) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    if (isOpen()) {
      close();
      return;
    }
    openedAt = performance.now();
    ensureElements();
    closeSubmenu();

    renderEntries(menuEl, items, false);

    menuEl.classList.remove('open');
    menuEl.style.left = '0px';
    menuEl.style.top = '0px';

    const rect = menuEl.getBoundingClientRect();
    let clientX = e ? e.clientX : 0;
    let clientY = e ? e.clientY : 0;
    if ((!clientX && !clientY) && e && e.currentTarget && typeof e.currentTarget.getBoundingClientRect === 'function') {
      const b = e.currentTarget.getBoundingClientRect();
      clientX = b.left;
      clientY = b.bottom + 4;
    }

    const pos = computeMenuPosition(
      { x: clientX, y: clientY },
      { width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight }
    );
    menuEl.style.left = `${pos.x}px`;
    menuEl.style.top = `${pos.y}px`;

    requestAnimationFrame(() => {
      if (menuEl) menuEl.classList.add('open');
    });
  }

  return {
    ensureElements,
    show,
    close,
    isOpen,
    getMenuElement: () => ensureElements()
  };
}

module.exports = {
  computeMenuPosition,
  normalizeMenuItems,
  createContextMenuController
};
