'use strict';

const { SMART_PLAYLIST_TEMPLATES, normalizeSmartRules, evaluateSmartPlaylist } = require('./smart-playlists');
const { findDuplicateTracks } = require('./playlist-dedupe');

function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function createSmartPlaylistUI(deps) {
  const {
    getLibrarySnapshot,
    onSaveSmartPlaylist,
    onApplyDedupe,
    showToast
  } = deps || {};

  const smartModal = document.getElementById('smart-playlist-modal');
  const dedupeModal = document.getElementById('dedupe-playlist-modal');

  let editingPlaylistId = null;
  let currentRules = [];
  let pendingDedupeCtx = null;

  function renderTemplates() {
    const host = document.getElementById('sp-builder-templates');
    if (!host || host.dataset.ready) return;
    host.dataset.ready = '1';
    host.innerHTML = SMART_PLAYLIST_TEMPLATES.map(tpl => (
      `<button type="button" class="dsp-preset-pill sp-template-pill" data-template-id="${esc(tpl.id)}">${esc(tpl.name)}</button>`
    )).join('');
    host.addEventListener('click', (e) => {
      const btn = e.target.closest('.sp-template-pill');
      if (!btn) return;
      const tpl = SMART_PLAYLIST_TEMPLATES.find(t => t.id === btn.dataset.templateId);
      if (!tpl) return;
      const nameEl = document.getElementById('sp-builder-name');
      if (nameEl) nameEl.value = tpl.name;
      applyRulesToForm(tpl.smartRules);
      updatePreviewCount();
    });
  }

  function renderRuleRows() {
    const list = document.getElementById('sp-builder-rules');
    if (!list) return;
    if (currentRules.length === 0) {
      list.innerHTML = '<div class="sp-builder-empty">No filter rules (matches all tracks from selected sources)</div>';
      return;
    }
    list.innerHTML = currentRules.map((rule, idx) => `
      <div class="sp-rule-row" data-rule-idx="${idx}">
        <select class="pill-select sp-rule-field">
          <option value="artist" ${rule.field === 'artist' ? 'selected' : ''}>Artist</option>
          <option value="title" ${rule.field === 'title' ? 'selected' : ''}>Title</option>
          <option value="album" ${rule.field === 'album' ? 'selected' : ''}>Album</option>
          <option value="duration" ${rule.field === 'duration' ? 'selected' : ''}>Duration (sec)</option>
          <option value="source" ${rule.field === 'source' ? 'selected' : ''}>Source</option>
          <option value="addedDaysAgo" ${rule.field === 'addedDaysAgo' ? 'selected' : ''}>Added days ago</option>
        </select>
        <select class="pill-select sp-rule-op">
          <option value="contains" ${rule.op === 'contains' ? 'selected' : ''}>contains</option>
          <option value="not_contains" ${rule.op === 'not_contains' ? 'selected' : ''}>does not contain</option>
          <option value="equals" ${rule.op === 'equals' ? 'selected' : ''}>equals</option>
          <option value="gt" ${rule.op === 'gt' ? 'selected' : ''}>&gt;</option>
          <option value="gte" ${rule.op === 'gte' ? 'selected' : ''}>&gt;=</option>
          <option value="lt" ${rule.op === 'lt' ? 'selected' : ''}>&lt;</option>
          <option value="lte" ${rule.op === 'lte' ? 'selected' : ''}>&lt;=</option>
        </select>
        <input type="text" class="pill-text-input sp-rule-value" value="${esc(rule.value ?? '')}" placeholder="Value...">
        <button type="button" class="sp-rule-remove" title="Remove rule" aria-label="Remove rule">&times;</button>
      </div>
    `).join('');
  }

  function readRulesFromForm() {
    const matchEl = document.getElementById('sp-builder-match');
    const sortEl = document.getElementById('sp-builder-sort');
    const limitEl = document.getElementById('sp-builder-limit');
    const sources = [];
    document.querySelectorAll('#smart-playlist-modal .sp-source-chk').forEach(chk => {
      if (chk.checked && chk.value) sources.push(chk.value);
    });
    const rows = document.querySelectorAll('#sp-builder-rules .sp-rule-row');
    const rules = [];
    rows.forEach(row => {
      const field = row.querySelector('.sp-rule-field')?.value || 'artist';
      const op = row.querySelector('.sp-rule-op')?.value || 'contains';
      const value = row.querySelector('.sp-rule-value')?.value ?? '';
      rules.push({ field, op, value });
    });
    return normalizeSmartRules({
      match: matchEl ? matchEl.value : 'all',
      sources: sources.length > 0 ? sources : ['favorites'],
      rules,
      sortBy: sortEl ? sortEl.value : 'added_desc',
      limit: limitEl ? parseInt(limitEl.value, 10) || 100 : 100
    });
  }

  function applyRulesToForm(rawRules) {
    const cfg = normalizeSmartRules(rawRules);
    const matchEl = document.getElementById('sp-builder-match');
    const sortEl = document.getElementById('sp-builder-sort');
    const limitEl = document.getElementById('sp-builder-limit');
    if (matchEl) matchEl.value = cfg.match;
    if (sortEl) sortEl.value = cfg.sortBy;
    if (limitEl) limitEl.value = String(cfg.limit);
    document.querySelectorAll('#smart-playlist-modal .sp-source-chk').forEach(chk => {
      chk.checked = cfg.sources.includes(chk.value);
    });
    currentRules = cfg.rules.map(r => ({ ...r }));
    renderRuleRows();
  }

  function updatePreviewCount() {
    const previewEl = document.getElementById('sp-builder-preview');
    if (!previewEl || typeof getLibrarySnapshot !== 'function') return;
    const cfg = readRulesFromForm();
    const matched = evaluateSmartPlaylist(cfg, getLibrarySnapshot());
    previewEl.textContent = `${matched.length} matching track${matched.length === 1 ? '' : 's'}`;
  }

  function openSmartPlaylistModal(existingPlaylist = null) {
    if (!smartModal) return;
    renderTemplates();
    editingPlaylistId = existingPlaylist ? existingPlaylist.id : null;
    const titleEl = document.getElementById('sp-builder-heading');
    const nameEl = document.getElementById('sp-builder-name');
    const saveBtn = document.getElementById('btn-save-smart-playlist');
    if (titleEl) titleEl.textContent = existingPlaylist ? 'Edit Smart Playlist' : 'New Smart Playlist';
    if (saveBtn) saveBtn.textContent = existingPlaylist ? 'Save Rules' : 'Create Smart Playlist';
    if (nameEl) nameEl.value = existingPlaylist ? (existingPlaylist.name || '') : '';

    if (existingPlaylist && existingPlaylist.smartRules) {
      applyRulesToForm(existingPlaylist.smartRules);
    } else {
      applyRulesToForm({
        match: 'all',
        sources: ['favorites', 'playlists', 'local'],
        rules: [{ field: 'artist', op: 'contains', value: '' }],
        sortBy: 'added_desc',
        limit: 100
      });
    }
    updatePreviewCount();
    smartModal.classList.remove('hidden');
    if (nameEl) setTimeout(() => nameEl.focus(), 40);
  }

  function closeSmartPlaylistModal() {
    if (smartModal) smartModal.classList.add('hidden');
    editingPlaylistId = null;
  }

  function openDedupeModal(ctx) {
    if (!dedupeModal || !ctx || !Array.isArray(ctx.tracks)) return;
    const result = findDuplicateTracks(ctx.tracks);
    if (result.removedCount === 0) {
      if (typeof showToast === 'function') {
        showToast(`No duplicates found in ${ctx.label || 'playlist'}`);
      }
      return;
    }
    pendingDedupeCtx = { ...ctx, result };
    const titleEl = document.getElementById('dedupe-modal-title');
    const summaryEl = document.getElementById('dedupe-modal-summary');
    const listEl = document.getElementById('dedupe-modal-list');
    const confirmBtn = document.getElementById('btn-confirm-dedupe');

    if (titleEl) titleEl.textContent = `Duplicates in ${ctx.label || 'Playlist'}`;
    if (summaryEl) {
      summaryEl.textContent = `Found ${result.removedCount} duplicate track${result.removedCount === 1 ? '' : 's'} across ${result.groups.length} group${result.groups.length === 1 ? '' : 's'}.`;
    }
    if (confirmBtn) {
      confirmBtn.textContent = `Remove ${result.removedCount} duplicate${result.removedCount === 1 ? '' : 's'}`;
    }
    if (listEl) {
      listEl.innerHTML = result.groups.map(group => {
        const kept = group.keptTrack || {};
        const badge = group.matchType === 'exact' ? 'Exact ID' : 'Similar';
        const dupLines = group.duplicates.map(d => (
          `<div class="dedupe-item-remove">Remove: ${esc(d.track?.title || 'Untitled')} — ${esc(d.track?.artist || 'Unknown')}</div>`
        )).join('');
        return `
          <div class="dedupe-group-card">
            <div class="dedupe-group-head">
              <span class="dedupe-item-keep">Keep: ${esc(kept.title || 'Untitled')} — ${esc(kept.artist || 'Unknown')}</span>
              <span class="dedupe-match-badge">${badge}</span>
            </div>
            ${dupLines}
          </div>
        `;
      }).join('');
    }
    dedupeModal.classList.remove('hidden');
  }

  function closeDedupeModal() {
    if (dedupeModal) dedupeModal.classList.add('hidden');
    pendingDedupeCtx = null;
  }

  if (smartModal && !smartModal.dataset.bound) {
    smartModal.dataset.bound = '1';
    const rulesList = document.getElementById('sp-builder-rules');
    const addBtn = document.getElementById('btn-add-smart-rule');
    const cancelBtn = document.getElementById('btn-cancel-smart-playlist');
    const closeX = document.getElementById('btn-close-smart-playlist');
    const saveBtn = document.getElementById('btn-save-smart-playlist');

    if (addBtn) {
      addBtn.addEventListener('click', () => {
        currentRules = readRulesFromForm().rules;
        currentRules.push({ field: 'artist', op: 'contains', value: '' });
        renderRuleRows();
        updatePreviewCount();
      });
    }
    if (rulesList) {
      rulesList.addEventListener('click', (e) => {
        const rm = e.target.closest('.sp-rule-remove');
        if (!rm) return;
        const row = rm.closest('.sp-rule-row');
        const idx = row ? parseInt(row.dataset.ruleIdx, 10) : -1;
        currentRules = readRulesFromForm().rules;
        if (idx >= 0 && idx < currentRules.length) {
          currentRules.splice(idx, 1);
          renderRuleRows();
          updatePreviewCount();
        }
      });
      rulesList.addEventListener('input', updatePreviewCount);
      rulesList.addEventListener('change', updatePreviewCount);
    }
    smartModal.addEventListener('change', (e) => {
      if (e.target.closest('#sp-builder-rules')) return;
      updatePreviewCount();
    });
    if (cancelBtn) cancelBtn.addEventListener('click', closeSmartPlaylistModal);
    if (closeX) closeX.addEventListener('click', closeSmartPlaylistModal);
    smartModal.addEventListener('click', (e) => {
      if (e.target === smartModal) closeSmartPlaylistModal();
    });
    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        const nameEl = document.getElementById('sp-builder-name');
        const name = (nameEl && nameEl.value ? nameEl.value.trim() : '') || 'Smart Playlist';
        const smartRules = readRulesFromForm();
        const tracks = typeof getLibrarySnapshot === 'function'
          ? evaluateSmartPlaylist(smartRules, getLibrarySnapshot())
          : [];
        if (typeof onSaveSmartPlaylist === 'function') {
          onSaveSmartPlaylist({
            editingPlaylistId,
            name,
            smartRules,
            tracks
          });
        }
        closeSmartPlaylistModal();
      });
    }
  }

  if (dedupeModal && !dedupeModal.dataset.bound) {
    dedupeModal.dataset.bound = '1';
    const cancelBtn = document.getElementById('btn-cancel-dedupe');
    const closeX = document.getElementById('btn-close-dedupe');
    const confirmBtn = document.getElementById('btn-confirm-dedupe');
    if (cancelBtn) cancelBtn.addEventListener('click', closeDedupeModal);
    if (closeX) closeX.addEventListener('click', closeDedupeModal);
    dedupeModal.addEventListener('click', (e) => {
      if (e.target === dedupeModal) closeDedupeModal();
    });
    if (confirmBtn) {
      confirmBtn.addEventListener('click', () => {
        if (pendingDedupeCtx && typeof onApplyDedupe === 'function') {
          onApplyDedupe(pendingDedupeCtx);
        }
        closeDedupeModal();
      });
    }
  }

  return {
    openSmartPlaylistModal,
    closeSmartPlaylistModal,
    openDedupeModal,
    closeDedupeModal
  };
}

module.exports = {
  createSmartPlaylistUI
};
