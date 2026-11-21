import { app } from '../../runtime/app-context.js';


function updateEngineWidthVar() {
    const container = document.querySelector('.platform-switch-container');
    if (!container) return;
    const isHidden = document.body.classList.contains('hide-engine-btns') || document.body.classList.contains('ailu-library-on');
    if (isHidden) {
      document.documentElement.style.setProperty('--engine-w', '0px');
      document.documentElement.style.setProperty('--engine-gap', '0px');
    } else {
      const isCompact = document.body.classList.contains('compact-engine-btns');
      const w = isCompact ? 124 : (container.offsetWidth || 435);
      if (w > 0) {
        document.documentElement.style.setProperty('--engine-w', `${w}px`);
        document.documentElement.style.setProperty('--engine-gap', '16px');
      }
    }
  }

function updateVolumeSliderFill() {
    const slider = (app.vars.el && app.vars.el.volumeSlider) || document.getElementById('volume-slider');
    if (!slider) return;
    const slBox = slider.closest('.sl') || slider.parentElement;
    const v = app.vars.state.isMuted ? 0 : (app.vars.state.volume !== undefined ? app.vars.state.volume : parseFloat(slider.value) || 0);
    if (slBox && slBox.classList.contains('sl')) slBox.style.setProperty('--v', String(v));
    slider.style.setProperty('--v', String(v));
  }

function ensureVolumeSliderDOM() {
    const slider = (app.vars.el && app.vars.el.volumeSlider) || document.getElementById('volume-slider');
    if (!slider) return;
    if (slider.parentElement && slider.parentElement.classList.contains('sl')) {
      updateVolumeSliderFill();
      return;
    }
    const wrap = document.createElement('div');
    wrap.className = 'sl volume-sl';
    wrap.dataset.enhanced = 'true';
    wrap.innerHTML = '<div class="sl-inactive"></div><div class="sl-active"></div>';
    slider.parentNode.insertBefore(wrap, slider);
    wrap.appendChild(slider);
    slider.classList.add('sl-done');
    slider.dataset.enhanced = 'true';
    updateVolumeSliderFill();
  }

function persistVolumeState() {
    try {
      localStorage.setItem('ailu_volume', String(app.vars.state.volume));
      localStorage.setItem('ailu_muted', app.vars.state.isMuted ? '1' : '0');
    } catch (e) {}
    updateVolumeSliderFill();
  }

function setCpmTab(tab, animate = true) {
    const tabs = document.querySelectorAll('#cpm-tabs button');
    const paneNew = document.getElementById('cpm-pane-new');
    const paneImport = document.getElementById('cpm-pane-import');
    if (!paneNew || !paneImport) return;

    tabs.forEach(b => {
      b.classList.toggle('active', b.dataset.cpmTab === tab);
    });

    if (tab === 'new') {
      paneNew.classList.remove('hidden');
      paneImport.classList.add('hidden');
      if (animate) {
        paneNew.classList.remove('cpmSlideIn');
        void paneNew.offsetWidth;
        paneNew.classList.add('cpmSlideIn');
      }
      if (app.vars.el.newPlaylistInput) app.vars.el.newPlaylistInput.focus();
    } else {
      paneImport.classList.remove('hidden');
      paneNew.classList.add('hidden');
      if (animate) {
        paneImport.classList.remove('cpmSlideIn');
        void paneImport.offsetWidth;
        paneImport.classList.add('cpmSlideIn');
      }
    }
  }

function returnToCreatePlaylistImport() {
    [
      document.getElementById('link-import-modal'),
      document.getElementById('spotify-import-modal'),
      document.getElementById('apple-import-modal')
    ].forEach(m => {
      if (m) {
        m.classList.remove('visible');
        m.classList.add('hidden');
      }
    });
    const cpm = document.getElementById('create-playlist-modal');
    if (cpm) {
      setCpmTab('import', false);
      app.fn.openModal(cpm);
      const card = cpm.querySelector('.dialog-card');
      if (card) {
        card.classList.remove('cpm-slide-from-left');
        void card.offsetWidth;
        card.classList.add('cpm-slide-from-left');
        setTimeout(() => card.classList.remove('cpm-slide-from-left'), 250);
      }
    }
  }

function createDropletSpring(el, opts) {
    opts = opts || {};
    const STIFFNESS = 0.12;
    const DAMPING = 0.68;
    const dir = opts.from === 'top' ? -1 : 1;
    const baseX = opts.baseX || '0px';

    let isOpen = false, animT = 0, velocity = 0, rafId = null;

    function render() {
      const translateY = Math.max(0, (1 - animT) * 100) * dir;
      const scaleX = 1 - velocity * 0.12;
      const scaleY = 1 + velocity * 0.12;
      el.style.transform = 'translate3d(' + baseX + ', ' + translateY + '%, 0) scale(' + scaleX + ', ' + scaleY + ')';
    }

    function isReduced() {
      return document.body.classList.contains('perf') ||
        (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function step() {
      if (isOpen) {
        const force = (1 - animT) * STIFFNESS;
        velocity = (velocity + force) * DAMPING;
        animT += velocity;
        if (Math.abs(1 - animT) < 0.002 && Math.abs(velocity) < 0.002) {
          animT = 1;
          velocity = 0;
          render();
          rafId = null;
          if (opts.onOpened) opts.onOpened();
          return;
        }
      } else {
        velocity = (velocity - animT * 0.18) * 0.62;
        animT = Math.max(0, animT + velocity);
        if (animT <= 0.003) {
          animT = 0;
          velocity = 0;
          render();
          rafId = null;
          if (opts.onClosed) opts.onClosed();
          return;
        }
      }
      render();
      rafId = requestAnimationFrame(step);
    }

    function open() {
      if (isReduced()) {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        isOpen = true;
        animT = 1;
        velocity = 0;
        el.style.transition = 'transform 150ms ease';
        el.style.transform = 'translate3d(' + baseX + ', 0%, 0) scale(1, 1)';
        setTimeout(() => {
          if (isOpen) {
            el.style.transition = '';
            if (opts.onOpened) opts.onOpened();
          }
        }, 150);
        return;
      }
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      isOpen = true;
      el.style.transition = '';
      if (animT === 0) {
        velocity = 0;
        render();
      }
      rafId = requestAnimationFrame(step);
    }

    function close() {
      if (isReduced()) {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        isOpen = false;
        animT = 0;
        velocity = 0;
        el.style.transition = 'transform 150ms ease';
        el.style.transform = 'translate3d(' + baseX + ', ' + (100 * dir) + '%, 0) scale(1, 1)';
        setTimeout(() => {
          if (!isOpen) {
            el.style.transition = '';
            if (opts.onClosed) opts.onClosed();
          }
        }, 150);
        return;
      }
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      isOpen = false;
      el.style.transition = '';
      rafId = requestAnimationFrame(step);
    }

    function toggle(forceOpen) {
      const target = forceOpen !== undefined ? forceOpen : !isOpen;
      if (target) open();
      else close();
    }

    return {
      open,
      close,
      toggle,
      get isOpen() { return isOpen; },
      render,
      step
    };
  }

function attachWheelStepCarousel(track, itemSelector) {
    if (!track || track._wheelStepBound) return;
    track._wheelStepBound = true;
    let activeIdx = 0;
    let scrollPos = 0;
    let targetRaf = null;
    let wheelDebounceTimer = null;

    function snapStep() {
      const items = itemSelector ? track.querySelectorAll(itemSelector) : track.children;
      if (!items.length) { targetRaf = null; return; }
      activeIdx = Math.max(0, Math.min(items.length - 1, activeIdx));
      scrollPos += (activeIdx - scrollPos) * 0.25;
      const targetItem = items[activeIdx];
      const targetOffset = targetItem ? (targetItem.offsetLeft - track.offsetLeft) : 0;
      const currentOffset = track.scrollLeft;
      const nextScroll = currentOffset + (targetOffset - currentOffset) * 0.25;
      track.scrollLeft = nextScroll;
      if (Math.abs(targetOffset - nextScroll) > 0.5) {
        targetRaf = requestAnimationFrame(snapStep);
      } else {
        track.scrollLeft = targetOffset;
        scrollPos = activeIdx;
        targetRaf = null;
      }
    }

    track.addEventListener('wheel', (e) => {
      const items = itemSelector ? track.querySelectorAll(itemSelector) : track.children;
      if (items.length <= 1) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(delta) < 2) return;
      e.preventDefault();
      if (wheelDebounceTimer) return;
      wheelDebounceTimer = setTimeout(() => { wheelDebounceTimer = null; }, 65);

      if (delta > 0 && activeIdx < items.length - 1) {
        activeIdx++;
      } else if (delta < 0 && activeIdx > 0) {
        activeIdx--;
      }
      if (!targetRaf) targetRaf = requestAnimationFrame(snapStep);
    }, { passive: false });
  }

function closeConnected() {
    if (!app.vars.audioCard?.classList.contains('connected-editor')) return;
    app.vars.audioCard.classList.add('connected-closing');
    if (typeof app.fn.syncAudioEditorObserverState === 'function') app.fn.syncAudioEditorObserverState();
    setTimeout(() => {
      app.vars.audioCard.classList.remove('connected-editor', 'connected-closing', 'connected-entering');
      app.vars.audioCard.style.transform = '';
      if (app.vars.el.audioSettingsModal) app.vars.el.audioSettingsModal.appendChild(app.vars.audioCard);
      if (typeof app.fn.syncAudioEditorObserverState === 'function') app.fn.syncAudioEditorObserverState();
    }, 190);
  }

function toggleConnectedAudio(open) {
    const playbar = document.getElementById('playbar');
    if (!getAdv('connected_audio', true)) {
      if (app.vars.audioCard && app.vars.el.audioSettingsModal && app.vars.audioCard.parentElement !== app.vars.el.audioSettingsModal) {
        app.vars.audioCard.classList.remove('connected-editor', 'connected-closing', 'connected-entering');
        app.vars.audioCard.style.transform = '';
        app.vars.el.audioSettingsModal.appendChild(app.vars.audioCard);
      }
      if (open !== false && app.vars.el.audioSettingsModal) app.fn.openModal(app.vars.el.audioSettingsModal);
      if (typeof app.fn.syncAudioEditorObserverState === 'function') app.fn.syncAudioEditorObserverState();
      return;
    }
    const isOpen = app.vars.audioCard?.classList.contains('connected-editor');
    if (open === false || (open === undefined && isOpen)) {
      closeConnected();
    } else if (app.vars.audioCard && playbar) {
      app.vars.audioCard.classList.remove('connected-closing');
      app.vars.audioCard.classList.add('connected-editor', 'connected-entering');
      app.vars.audioCard.style.transform = '';
      playbar.parentNode.insertBefore(app.vars.audioCard, playbar);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          app.vars.audioCard.classList.remove('connected-entering');
        });
      });
      if (typeof app.fn.syncAudioEditorObserverState === 'function') app.fn.syncAudioEditorObserverState();
    }
  }

export function register() {
  app.fn.updateEngineWidthVar = updateEngineWidthVar;
  app.fn.updateVolumeSliderFill = updateVolumeSliderFill;
  app.fn.ensureVolumeSliderDOM = ensureVolumeSliderDOM;
  app.fn.persistVolumeState = persistVolumeState;
  app.fn.setCpmTab = setCpmTab;
  app.fn.returnToCreatePlaylistImport = returnToCreatePlaylistImport;
  app.fn.createDropletSpring = createDropletSpring;
  app.fn.attachWheelStepCarousel = attachWheelStepCarousel;
  app.fn.toggleConnectedAudio = toggleConnectedAudio;
}

export async function init() {

}
