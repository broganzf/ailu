import { app } from '../../runtime/app-context.js';


function getAllPresets() {
    return [...app.vars.defaultPresets, ...app.vars.state.customPresets];
  }

function renderPresets() {
    const all = getAllPresets();

    const createPresetChip = (p) => {
      const chip = document.createElement('div');
      chip.className = 'preset-chip';
      if (app.vars.state.activePresetId === p.id) chip.classList.add('active');

      const isCustom = p.id.startsWith('custom_');
      chip.dataset.isCustom = isCustom ? 'true' : 'false';
      chip.dataset.presetId = p.id;

      chip.innerHTML = `
      <span class="preset-name-label">${app.vars.escapeHtml(p.name)}</span>
      ${isCustom ? `
        <div class="preset-actions">
          <button type="button" class="preset-btn-action btn-rename-p" title="Rename" aria-label="Rename preset">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
          </button>
          <button type="button" class="preset-btn-action btn-delete-p" title="Delete" aria-label="Delete preset">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>` : ''}
      `;

      if (isCustom) {
        const btnRename = chip.querySelector('.btn-rename-p');
        const btnDelete = chip.querySelector('.btn-delete-p');
        if (btnRename) {
          btnRename.addEventListener('click', (e) => {
            e.stopPropagation();
            openRenamePresetModal(p);
          });
        }
        if (btnDelete) {
          btnDelete.addEventListener('click', (e) => {
            e.stopPropagation();
            openDeletePresetConfirm(p);
          });
        }
      }

      chip.addEventListener('click', (e) => {
        if (e.target.closest('.btn-delete-p') || e.target.closest('.btn-rename-p')) return;
        applyPreset(p);
      });

      return chip;
    };

    if (app.vars.el.presetsContainer) {
      app.vars.el.presetsContainer.innerHTML = '';
      all.forEach(p => {
        app.vars.el.presetsContainer.appendChild(createPresetChip(p));
      });
      invalidateFadeCache(app.vars.el.presetsContainer);
      updatePresetsFade();
    }
  }

function invalidateFadeCache(targetEl) {
    if (targetEl) {
      targetEl._cachedClientH = undefined;
      targetEl._cachedScrollH = undefined;
    }
  }

function updateFade(targetEl) {
    if (!targetEl) return;
    if (targetEl._fadeRaf) return;
    targetEl._fadeRaf = requestAnimationFrame(() => {
      targetEl._fadeRaf = 0;
      const st = targetEl.scrollTop;
      const needTop = st > 4;
      if (targetEl._cachedClientH === undefined || targetEl._cachedScrollH === undefined) {
        targetEl._cachedClientH = targetEl.clientHeight;
        targetEl._cachedScrollH = targetEl.scrollHeight;
      }
      const needBottom = st + targetEl._cachedClientH < targetEl._cachedScrollH - 4;
      if (targetEl._lastFadeTop !== needTop) {
        targetEl._lastFadeTop = needTop;
        targetEl.classList.toggle('fade-top', needTop);
      }
      if (targetEl._lastFadeBottom !== needBottom) {
        targetEl._lastFadeBottom = needBottom;
        targetEl.classList.toggle('fade-bottom', needBottom);
      }
    });
  }

function updatePresetsFade() {
    const pc = document.getElementById('presets-container') || app.vars.el.presetsContainer;
    if (pc) updateFade(pc);
  }

function tweenSettings(from, to, ms, apply) {
    if (app.vars.activeTweenRaf) cancelAnimationFrame(app.vars.activeTweenRaf);
    const t0 = performance.now();
    (function step(t) {
      const k = Math.min(1, (t - t0) / ms), e = k * k * (3 - 2 * k);
      const cur = {};
      for (const key in to) {
        if (typeof to[key] === 'number') cur[key] = from[key] + (to[key] - from[key]) * e;
        else if (Array.isArray(to[key])) {
          cur[key] = to[key].map((v, idx) => (from[key]?.[idx] ?? 0) + (v - (from[key]?.[idx] ?? 0)) * e);
        } else if (typeof to[key] === 'object' && to[key] !== null) {
          cur[key] = { ...from[key] };
          for (const subKey in to[key]) cur[key][subKey] = (from[key]?.[subKey] ?? 0) + (to[key][subKey] - (from[key]?.[subKey] ?? 0)) * e;
        } else cur[key] = to[key];
      }
      apply(cur);
      if (k < 1) app.vars.activeTweenRaf = requestAnimationFrame(step);
      else app.vars.activeTweenRaf = null;
    })(t0);
  }

function applyPreset(preset) {
    const normalized = app.fn.normalizePreset(preset);
    if (!normalized) return;
    app.vars.state.activePresetId = normalized.id;
    app.fn.initAudioContext();
    renderPresets();
    if (Math.abs((normalized.settings.speedPitch ?? 1.0) - 1.0) > 0.001) {
      localStorage.setItem('ailu_link_speed_pitch', '1');
    } else if (Math.abs((normalized.settings.speed ?? 1.0) - 1.0) > 0.001) {
      localStorage.setItem('ailu_link_speed_pitch', '0');
    }
    if (app.vars.activeTweenRaf) { cancelAnimationFrame(app.vars.activeTweenRaf); app.vars.activeTweenRaf = null; }
    if (localStorage.getItem('ailu_smooth_presets') === 'false') {
      app.vars.state.audioSettings = { ...normalized.settings };
      app.fn.syncSettingsSlidersToState();
      app.fn.applyAudioSettings();
      return;
    }
    const fromAudio = JSON.parse(JSON.stringify(app.vars.state.audioSettings));
    const toAudio = JSON.parse(JSON.stringify(normalized.settings));
    tweenSettings(fromAudio, toAudio, 400, (cur) => {
      app.vars.state.audioSettings = { ...app.vars.state.audioSettings, ...cur };
      app.fn.syncSettingsSlidersToState();
      app.fn.applyAudioSettings();
    });
  }

function saveCustomPreset(name) {
    if (!name || !name.trim()) return;
    const newPreset = {
      id: 'custom_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name: name.trim(),
      settings: {
        ...app.vars.state.audioSettings,
        eq: { ...(app.vars.state.audioSettings.eq || {}) },
        eqBands: [...(app.vars.state.audioSettings.eqBands || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0])]
      }
    };
    app.vars.state.customPresets.push(newPreset);
    app.vars.state.activePresetId = newPreset.id;
    localStorage.setItem('devsize_custom_presets', JSON.stringify(app.vars.state.customPresets));
    renderPresets();
    app.fn.persistSoundSettings();
  }

function openRenamePresetModal(preset) {
    app.vars.state.presetToRenameId = preset.id;
    if (app.vars.el.renamePresetName) app.vars.el.renamePresetName.value = preset.name;
    if (app.vars.el.renamePresetModal) app.fn.openModal(app.vars.el.renamePresetModal);
    if (app.vars.el.renamePresetName) app.vars.el.renamePresetName.focus();
  }

function renameCustomPreset(id, newName) {
    if (!newName || !newName.trim()) return;
    const p = app.vars.state.customPresets.find(x => x.id === id);
    if (p) {
      p.name = newName.trim();
      localStorage.setItem('devsize_custom_presets', JSON.stringify(app.vars.state.customPresets));
      renderPresets();
    }
  }

function deleteCustomPreset(id) {
    app.vars.state.customPresets = app.vars.state.customPresets.filter(p => p.id !== id);
    if (app.vars.state.activePresetId === id) app.vars.state.activePresetId = 'p_default';
    localStorage.setItem('devsize_custom_presets', JSON.stringify(app.vars.state.customPresets));
    renderPresets();
    app.fn.persistSoundSettings();
  }

function openDeletePresetConfirm(preset) {
    app.vars.state.presetToDeleteId = preset.id;
    const msg = document.getElementById('delete-preset-msg');
    if (msg) msg.textContent = `Delete preset "${preset.name}"?`;
    const modal = document.getElementById('delete-preset-modal');
    if (modal) app.fn.openModal(modal);
  }

export function register() {
  app.fn.renderPresets = renderPresets;
  app.fn.invalidateFadeCache = invalidateFadeCache;
  app.fn.updateFade = updateFade;
  app.fn.updatePresetsFade = updatePresetsFade;
  app.fn.applyPreset = applyPreset;
  app.fn.saveCustomPreset = saveCustomPreset;
  app.fn.renameCustomPreset = renameCustomPreset;
  app.fn.deleteCustomPreset = deleteCustomPreset;
}

export async function init() {

}
