import { app } from '../../runtime/app-context.js';


function applyCssEditorTheme(textarea) {
    const cs = getComputedStyle(document.documentElement);
    const hex = (name, fallback) => {
      const v = cs.getPropertyValue(name).trim();
      return /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;
    };
    const bg = hex('--md-sys-color-surface-container-lowest-solid', '#141218');
    const primary = hex('--md-sys-color-primary', '#d0bcff');
    const lum = (h) => {
      const n = parseInt(h.slice(1), 16);
      return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    };
    const isDark = lum(bg) < 0.5;
    const fg = isDark ? '#e6e1e5' : '#1c1b1f';
    textarea.style.backgroundColor = bg;
    textarea.style.color = fg;
    textarea.style.caretColor = primary;
  }

function createNativeCssEditor(host, initialValue, onChange) {
    host.textContent = '';
    const textarea = document.createElement('textarea');
    textarea.className = 'css-editor-textarea';
    textarea.setAttribute('aria-label', 'Custom CSS editor');
    textarea.spellcheck = false;
    textarea.autocapitalize = 'off';
    textarea.autocomplete = 'off';
    textarea.value = initialValue;
    Object.assign(textarea.style, {
      display: 'block',
      width: '100%',
      height: '100%',
      boxSizing: 'border-box',
      border: 'none',
      outline: 'none',
      resize: 'none',
      padding: '16px 20px',
      fontSize: '14px',
      lineHeight: '1.6',
      fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
      tabSize: '2',
      whiteSpace: 'pre-wrap',
      overflowWrap: 'break-word'
    });
    applyCssEditorTheme(textarea);

    textarea.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      e.preventDefault();
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      if (e.shiftKey) {
        const lineStart = textarea.value.lastIndexOf('\n', start - 1) + 1;
        const prefix = textarea.value.slice(lineStart, lineStart + 2);
        const removeCount = prefix === '  ' ? 2 : (prefix.startsWith('\t') || prefix.startsWith(' ') ? 1 : 0);
        if (removeCount > 0) {
          textarea.selectionStart = lineStart;
          textarea.selectionEnd = lineStart + removeCount;
          if (!document.execCommand || !document.execCommand('delete')) {
            textarea.value = textarea.value.slice(0, lineStart) + textarea.value.slice(lineStart + removeCount);
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
          }
          textarea.selectionStart = Math.max(lineStart, start - removeCount);
          textarea.selectionEnd = Math.max(lineStart, end - removeCount);
        }
        return;
      }
      if (!document.execCommand || !document.execCommand('insertText', false, '  ')) {
        textarea.value = textarea.value.slice(0, start) + '  ' + textarea.value.slice(end);
        textarea.selectionStart = textarea.selectionEnd = start + 2;
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });

    let saveTimer = 0;
    textarea.addEventListener('input', () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        onChange(textarea.value);
      }, 350);
    });

    host.appendChild(textarea);

    return {
      element: textarea,
      getValue() {
        return textarea.value;
      },
      setValue(nextValue) {
        clearTimeout(saveTimer);
        textarea.value = typeof nextValue === 'string' ? nextValue : '';
        onChange(textarea.value);
      },
      focus() {
        textarea.focus();
      },
      layout() {
        applyCssEditorTheme(textarea);
      }
    };
  }

async function openCssEditor() {
    if (typeof app.fn.closeSettingsModal === 'function') {
      app.fn.closeSettingsModal();
    }
    const overlay = document.getElementById('css-editor');
    overlay.classList.remove('hidden');
    if (app.vars.cssEditorInstance) {
      app.vars.cssEditorInstance.layout();
      app.vars.cssEditorInstance.focus();
      return;
    }
    const host = document.getElementById('css-editor-host');
    if (!host) {
      overlay.classList.add('hidden');
      app.vars.showToast('Could not load the CSS editor', 'error');
      return;
    }
    const initialCss = localStorage.getItem('ailu_custom_css') || '/* Your CSS goes here. Example:\n.btn-pill-primary { border-radius: 8px; }\n*/\n';
    app.vars.cssEditorInstance = createNativeCssEditor(host, initialCss, (cssText) => {
      localStorage.setItem('ailu_custom_css', cssText);
      app.fn.applyCustomStyles();
    });
    setTimeout(() => {
      if (app.vars.cssEditorInstance) {
        app.vars.cssEditorInstance.layout();
        app.vars.cssEditorInstance.focus();
      }
    }, 60);
  }

function addSliderTicks(input) {
    const item = input.closest('.setting-item') || input.parentElement;
    const hints = item ? item.querySelector('.setting-hints') : null;
    const spans = hints ? [...hints.querySelectorAll('span')].map(s => s.textContent) : [];
    const min = +input.min, max = +input.max, step = +input.step || 1;
    const def = +input.getAttribute('value');
    const labels = {};
    if (spans.length === 3) { labels[min] = spans[0]; labels[def] = spans[1]; labels[max] = spans[2]; }
    else if (spans.length === 2) { labels[min] = spans[0]; labels[max] = spans[1]; }
    const wrap = document.createElement('div'); wrap.className = 'slider-ticks';
    for (let v = min; v <= max; v += step) {
      const t = document.createElement('i'); t.style.setProperty('--p', (v - min) / (max - min));
      if (labels[v] != null) { t.className = 'major'; const s = document.createElement('span'); s.textContent = labels[v]; t.appendChild(s); }
      wrap.appendChild(t);
    }
    const host = input.closest('.sl') || input;
    host.insertAdjacentElement('afterend', wrap);
    if (hints) hints.remove();
  }

function decorateSwitches(root) {
    (root || document).querySelectorAll('.effect-switch-btn .thumb:not(.has-icon):not([data-enhanced="true"])').forEach((t) => {
      if (t.dataset.enhanced === 'true' || t.classList.contains('has-icon')) return;
      t.dataset.enhanced = 'true';
      t.classList.add('has-icon');
      t.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="sw-icon"/></svg>';
    });
  }

function getAudioEditorContainer() {
    return document.getElementById('audio-editor') ||
           document.getElementById('audio-settings-modal') ||
           document.querySelector('.audio-settings-modal') ||
           document.querySelector('.audio-menu-card');
  }

function isAudioEditorOpen() {
    const modal = document.getElementById('audio-editor') ||
                  document.getElementById('audio-settings-modal') ||
                  document.querySelector('.audio-settings-modal');
    if (modal && !modal.classList.contains('hidden')) {
      return true;
    }
    const card = document.querySelector('.audio-menu-card');
    if (card && card.classList.contains('connected-editor') && !card.classList.contains('connected-closing')) {
      return true;
    }
    return false;
  }

function stopAudioEditorObserver() {
    if (app.vars.audioEditorMaintTimer) {
      clearTimeout(app.vars.audioEditorMaintTimer);
      app.vars.audioEditorMaintTimer = null;
    }
    if (app.vars.audioEditorObserver) {
      app.vars.audioEditorObserver.disconnect();
      app.vars.audioEditorObserver = null;
    }
  }

function runAudioEditorMaintenance() {
    if (!isAudioEditorOpen()) {
      stopAudioEditorObserver();
      return;
    }
    const container = getAudioEditorContainer();
    if (!container) return;

    const unenhancedSliders = container.querySelectorAll('input[type="range"]:not(.sl-done):not([data-enhanced="true"]):not(#slider-theme-hue)');
    const unenhancedSwitches = container.querySelectorAll('.effect-switch-btn .thumb:not(.has-icon):not([data-enhanced="true"])');
    const needsDomUpgrade = container.dataset.enhanced !== 'true';

    if (unenhancedSliders.length === 0 && unenhancedSwitches.length === 0 && !needsDomUpgrade) {
      return;
    }

    if (app.vars.audioEditorObserver) {
      app.vars.audioEditorObserver.disconnect();
    }

    try {
      app.fn.upgradeAudioEditorDOM();
      app.fn.enhanceSliders(container);
      decorateSwitches(container);
      if (typeof app.fn.scheduleI18nApply === 'function') {
        app.fn.scheduleI18nApply();
      }
    } finally {
      if (isAudioEditorOpen() && app.vars.audioEditorObserver && container) {
        try {
          app.vars.audioEditorObserver.observe(container, { childList: true, subtree: true });
        } catch (_) {}
      }
    }
  }

function startAudioEditorObserver() {
    if (!isAudioEditorOpen()) {
      stopAudioEditorObserver();
      return;
    }
    const container = getAudioEditorContainer();
    if (!container) return;

    if (!app.vars.audioEditorObserver) {
      app.vars.audioEditorObserver = new MutationObserver((mutations) => {
        let hasRelevantAdd = false;
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (!m.addedNodes || m.addedNodes.length === 0) continue;
          for (let j = 0; j < m.addedNodes.length; j++) {
            const node = m.addedNodes[j];
            if (!node || node.nodeType !== 1) continue;
            if (node.dataset?.enhanced === 'true' || node.classList?.contains('sl') || node.classList?.contains('sl-ruler') || node.classList?.contains('sl-stepper-row')) {
              continue;
            }
            if (
              node.matches?.('input[type="range"]:not([data-enhanced="true"]):not(.sl-done)') ||
              node.matches?.('.effect-switch-btn .thumb:not([data-enhanced="true"]):not(.has-icon)') ||
              node.querySelector?.('input[type="range"]:not([data-enhanced="true"]):not(.sl-done)') ||
              node.querySelector?.('.effect-switch-btn .thumb:not([data-enhanced="true"]):not(.has-icon)')
            ) {
              hasRelevantAdd = true;
              break;
            }
          }
          if (hasRelevantAdd) break;
        }

        if (!hasRelevantAdd) return;

        if (app.vars.audioEditorMaintTimer) {
          clearTimeout(app.vars.audioEditorMaintTimer);
          app.vars.audioEditorMaintTimer = null;
        }
        app.vars.audioEditorMaintTimer = setTimeout(() => {
          app.vars.audioEditorMaintTimer = null;
          runAudioEditorMaintenance();
        }, 250);
      });
    }

    try {
      app.vars.audioEditorObserver.observe(container, { childList: true, subtree: true });
    } catch (_) {}

    runAudioEditorMaintenance();
  }

function syncAudioEditorObserverState() {
    if (isAudioEditorOpen()) {
      startAudioEditorObserver();
    } else {
      stopAudioEditorObserver();
    }
  }

export function register() {
  app.fn.openCssEditor = openCssEditor;
  app.fn.addSliderTicks = addSliderTicks;
  app.fn.decorateSwitches = decorateSwitches;
  app.fn.getAudioEditorContainer = getAudioEditorContainer;
  app.fn.isAudioEditorOpen = isAudioEditorOpen;
  app.fn.syncAudioEditorObserverState = syncAudioEditorObserverState;
}

export async function init() {

}
