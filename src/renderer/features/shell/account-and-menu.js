import { app } from '../../runtime/app-context.js';


function confirmChain({ title = 'Import Ailu account', message = 'Importing an account will replace your existing playlists, favorites, custom styles, and settings. Ailu will restart immediately.', confirmLabel = 'Import & Restart', seconds = 3 } = {}) {
    return new Promise((resolve) => {
      let modal = document.getElementById('confirm-chain-modal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'confirm-chain-modal';
        modal.className = 'modal-backdrop hidden';
        document.body.appendChild(modal);
      }
      let count = seconds;
      modal.innerHTML = `
        <div class="dialog-card" style="max-width: 420px;">
          <h3 style="margin-top: 0;">${app.vars.escapeHtml(title)}</h3>
          <p style="margin: 8px 0 18px; color: var(--md-sys-color-on-surface-variant); font-size: calc(13px * var(--font-scale, 1)); line-height: 1.45;">${app.vars.escapeHtml(message)}</p>
          <div class="dialog-actions" style="display: flex; justify-content: flex-end; gap: 10px;">
            <button type="button" class="btn-outline-pill" id="btn-confirm-chain-cancel">Cancel</button>
            <button type="button" class="btn-pill-primary" id="btn-confirm-chain-action" disabled style="opacity: 0.55; cursor: not-allowed;">${app.vars.escapeHtml(confirmLabel)} (${count})</button>
          </div>
        </div>
      `;
      app.fn.openModal(modal);

      const btnCancel = modal.querySelector('#btn-confirm-chain-cancel');
      const btnAction = modal.querySelector('#btn-confirm-chain-action');
      let timer = null;

      const cleanup = () => {
        if (timer) clearInterval(timer);
        app.fn.closeModal(modal);
      };

      btnCancel.onclick = () => {
        cleanup();
        resolve(false);
      };

      timer = setInterval(() => {
        count--;
        if (count > 0) {
          btnAction.textContent = `${confirmLabel} (${count})`;
        } else {
          clearInterval(timer);
          timer = null;
          btnAction.disabled = false;
          btnAction.style.opacity = '1';
          btnAction.style.cursor = 'pointer';
          btnAction.textContent = confirmLabel;
        }
      }, 1000);

      btnAction.onclick = () => {
        if (btnAction.disabled) return;
        cleanup();
        resolve(true);
      };
    });
  }

function updateAccountHeroColors(imgSrc) {
    const hero = document.getElementById('tg-account-hero');
    if (!hero || !imgSrc) return;
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 16;
        c.height = 16;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let rS = 0, gS = 0, bS = 0, cnt = 0;
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          const r = data[i], g = data[i + 1], b = data[i + 2];
          if (a > 70 && (r + g + b) > 40 && (r + g + b) < 700) {
            rS += r; gS += g; bS += b; cnt++;
          }
        }
        const avgR = cnt > 0 ? Math.round(rS / cnt) : 120;
        const avgG = cnt > 0 ? Math.round(gS / cnt) : 60;
        const avgB = cnt > 0 ? Math.round(bS / cnt) : 90;
        const hsl = rgbToHsl(avgR, avgG, avgB);
        const h = hsl.h;
        const s = Math.max(24, Math.min(54, hsl.s || 40));
        hero.style.setProperty('--acc-c1', hslToHex(h, s, 38));
        hero.style.setProperty('--acc-c2', hslToHex((h + 8) % 360, Math.max(18, s - 8), 18));
      } catch (_) {}
    };
    img.src = imgSrc;
  }

async function loadEasterMemes() {
    const memeEl = document.getElementById('tg-easter-meme');
    if (!memeEl) return;
    if (app.vars.devsizeMemes.length === 0) {
      try {
        const port = app.vars.state.serverPort || 38472;
        const res = await fetch(`http://127.0.0.1:${port}/api/devsize-memes`);
        const data = await res.json();
        if (data && data.success && Array.isArray(data.files) && data.files.length > 0) {
          app.vars.devsizeMemes = data.files;
          const initial = app.vars.devsizeMemes[Math.floor(Math.random() * app.vars.devsizeMemes.length)];
          app.vars.lastMemeUrl = initial;
          memeEl.src = initial;
        }
      } catch (_) {}
    } else if (!memeEl.src || memeEl.src.endsWith('/')) {
      const initial = app.vars.devsizeMemes[Math.floor(Math.random() * app.vars.devsizeMemes.length)];
      app.vars.lastMemeUrl = initial;
      memeEl.src = initial;
    }
  }

function syncLocalAccountUI() {
    const nick = (localStorage.getItem('ailu_user_nickname') || '').trim() || 'User';
    const avatar = (localStorage.getItem('ailu_user_avatar') || '').trim() || app.vars.DEFAULT_USER_AVATAR;
    const navName = document.getElementById('settings-nav-account-name');
    const nickInput = document.getElementById('account-nickname-input');
    const navAvatar = document.getElementById('settings-nav-avatar');
    const profAvatar = document.getElementById('account-profile-avatar');
    const topAvatar = document.getElementById('top-nav-avatar');

    if (navName) navName.textContent = nick;
    if (nickInput && document.activeElement !== nickInput) nickInput.value = nick;
    [navAvatar, profAvatar, topAvatar].forEach(img => {
      if (img) {
        img.onerror = () => { img.src = app.vars.DEFAULT_USER_AVATAR; };
        img.src = avatar;
      }
    });

    if (!avatar.startsWith('data:image/svg+xml')) {
      updateAccountHeroColors(avatar);
    }
    loadEasterMemes();
  }

function showTopAppMenu(e) {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    app.fn.showInAppContextMenu(e, [
      {
        label: typeof app.fn.t === 'function' ? app.fn.t('Settings') : 'Settings',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
        action: () => app.fn.openSettingsModal('interface')
      },
      {
        label: typeof app.fn.t === 'function' ? app.fn.t('Account') : 'Account',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
        action: () => app.fn.openSettingsModal('account')
      }
    ]);
  }

export function register() {
  app.fn.confirmChain = confirmChain;
  app.fn.syncLocalAccountUI = syncLocalAccountUI;
  app.fn.showTopAppMenu = showTopAppMenu;
}

export async function init() {

}
