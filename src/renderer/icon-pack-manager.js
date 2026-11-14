// Icon Pack Manager & Custom SVG Morph System
(() => {
  function applyIconPack(pack) {
    const validPacks = ['material', 'material-rounded', 'material-filled', 'material-sharp', 'sf', 'lucide', 'solar'];
    if (!validPacks.includes(pack)) pack = 'material';
    document.body.setAttribute('data-icon-pack', pack);

    let msLink = document.getElementById('google-fonts-material-symbols');
    if (!msLink) {
      msLink = document.createElement('link');
      msLink.id = 'google-fonts-material-symbols';
      msLink.rel = 'stylesheet';
      msLink.href = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&family=Material+Symbols+Sharp:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap';
      document.head.appendChild(msLink);
    }

    const msFont = pack === 'material-sharp' ? "'Material Symbols Sharp'" : (pack === 'material' ? "'Material Symbols Outlined'" : "'Material Symbols Rounded'");
    const msFill = (pack === 'material-filled' || localStorage.getItem('ailu_icon_fill') === '1') ? '1' : '0';
    document.body.setAttribute('data-icon-fill', msFill);
    const msWght = localStorage.getItem('ailu_icon_wght') || '400';
    const svgStrokeW = ((parseInt(msWght, 10) / 400) * 2).toFixed(2) + 'px';
    const svgLinejoin = pack === 'material-sharp' ? 'miter' : 'round';
    const svgLinecap = pack === 'material-sharp' ? 'butt' : 'round';

    document.documentElement.style.setProperty('--ms-icon-font', msFont);
    document.documentElement.style.setProperty('--ms-icon-fill', msFill);
    document.documentElement.style.setProperty('--ms-icon-wght', msWght);
    document.documentElement.style.setProperty('--svg-stroke-w', svgStrokeW);
    document.documentElement.style.setProperty('--svg-linejoin', svgLinejoin);
    document.documentElement.style.setProperty('--svg-linecap', svgLinecap);

    const allSelectors = new Set([
      ...Object.keys(ICON_PACKS.sf),
      ...Object.keys(ICON_PACKS.lucide),
      ...Object.keys(ICON_PACKS.solar)
    ]);

    allSelectors.forEach(sel => {
      const elSvg = document.querySelector(sel);
      if (!elSvg) return;
      if (!elSvg.dataset.origSvg) {
        elSvg.dataset.origSvg = elSvg.innerHTML;
      }
      if (pack.startsWith('material')) {
        elSvg.innerHTML = elSvg.dataset.origSvg;
      } else {
        const packDef = ICON_PACKS[pack];
        if (packDef && packDef[sel]) {
          elSvg.innerHTML = packDef[sel];
        }
      }
    });

    document.querySelectorAll('#sidebar .nav-indicator').forEach(ind => {
      Array.from(ind.children).forEach(child => {
        if (!child.matches('svg, .nav-badge, img, .ms-injected-icon, [class*="material-symbols-"]')) {
          child.remove();
        }
      });
      const svgs = ind.querySelectorAll('svg');
      for (let i = 1; i < svgs.length; i++) {
        svgs[i].remove();
      }
    });
    document.querySelectorAll('#sidebar .nav-item').forEach(item => {
      Array.from(item.children).forEach(child => {
        if (!child.matches('.nav-indicator, .nav-item-label, .sb-home-banner-content, .sb-home-banner-fx, .ripple-host')) {
          child.remove();
        }
      });
    });

    const isMaterialSymbol = pack.startsWith('material');
    const msClass = pack === 'material-sharp' ? 'material-symbols-sharp' : (pack === 'material' ? 'material-symbols-outlined' : 'material-symbols-rounded');

    if (isMaterialSymbol) {
      Object.entries(MATERIAL_SYMBOL_NAMES).forEach(([sel, ligature]) => {
        const svg = document.querySelector(sel);
        if (!svg) return;
        svg.style.setProperty('display', 'none', 'important');
        let msSpan = svg.parentElement ? svg.parentElement.querySelector(':scope > .ms-injected-icon') : null;
        if (!msSpan) {
          msSpan = document.createElement('span');
          svg.insertAdjacentElement('afterend', msSpan);
        }
        msSpan.className = `ms-injected-icon ${msClass}${msFill === '1' ? ' filled' : ''}`;
        msSpan.textContent = ligature;
        msSpan.style.cssText = `font-family: var(--ms-icon-font) !important; font-variation-settings: 'FILL' ${msFill}, 'wght' ${msWght}, 'GRAD' 0, 'opsz' 24 !important; font-size: 22px; line-height: 1; display: inline-flex; align-items: center; justify-content: center; user-select: none;`;
      });

      document.querySelectorAll('.material-symbols-outlined:not(.ms-injected-icon), .material-symbols-rounded:not(.ms-injected-icon), .material-symbols-sharp:not(.ms-injected-icon)').forEach(el => {
        el.classList.remove('material-symbols-outlined', 'material-symbols-rounded', 'material-symbols-sharp');
        el.classList.add(msClass);
        el.classList.toggle('filled', msFill === '1');
        el.style.setProperty('font-variation-settings', `'FILL' ${msFill}, 'wght' ${msWght}, 'GRAD' 0, 'opsz' 24`, 'important');
      });
    } else {
      document.querySelectorAll('.ms-injected-icon').forEach(span => span.remove());
      Object.keys(MATERIAL_SYMBOL_NAMES).forEach(sel => {
        const svg = document.querySelector(sel);
        if (svg) {
          svg.style.removeProperty('display');
        }
      });
    }

    const packLabels = {
      material: 'Material Outlined (Default)',
      'material-rounded': 'Material Symbols Rounded',
      'material-filled': 'Material Symbols Filled',
      'material-sharp': 'Material Symbols Sharp',
      sf: 'iOS / SF Symbols',
      lucide: 'Lucide Crisp',
      solar: 'Solar Duotone'
    };
    const labelEl = document.getElementById('icon-pack-label');
    if (labelEl) labelEl.textContent = packLabels[pack] || packLabels.material;

    const menu = document.getElementById('icon-pack-menu');
    if (menu) {
      menu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        opt.classList.toggle('selected', opt.dataset.value === pack);
      });
    }

    const sliderRoundness = document.getElementById('slider-icon-roundness');
    const valRoundness = document.getElementById('val-icon-roundness');
    if (sliderRoundness) {
      const roundVal = pack === 'material-sharp' ? 0 : (pack === 'material' ? 1 : 2);
      sliderRoundness.value = roundVal;
      if (valRoundness) {
        valRoundness.textContent = roundVal === 0 ? 'Sharp' : (roundVal === 1 ? 'Outlined' : 'Rounded');
      }
    }

    const sliderWeight = document.getElementById('slider-icon-weight');
    const valWeight = document.getElementById('val-icon-weight');
    if (sliderWeight) {
      sliderWeight.value = msWght;
      if (valWeight) {
        valWeight.textContent = msWght;
      }
    }

    const btnFilled = document.getElementById('btn-icon-filled');
    if (btnFilled) {
      btnFilled.classList.toggle('active', msFill === '1');
    }

    if (typeof deduplicateSidebarNavIcons === 'function') {
      deduplicateSidebarNavIcons();
    }
    applyPlaybarHardcodedIcons();
  }

  const savedIconPack = localStorage.getItem('ailu_icon_pack') || 'material';
  applyIconPack(savedIconPack);
  applyPlaybarHardcodedIcons();

  const iconPackDropdown = document.getElementById('icon-pack-dropdown');
  const iconPackTrigger = document.getElementById('icon-pack-trigger');
  const iconPackMenu = document.getElementById('icon-pack-menu');
  if (iconPackDropdown && iconPackTrigger && iconPackMenu) {
    iconPackTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      iconPackDropdown.classList.toggle('open');
    });

    iconPackMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        if (val === 'material-filled') {
          localStorage.setItem('ailu_icon_fill', '1');
        } else if (val.startsWith('material')) {
          localStorage.setItem('ailu_icon_fill', '0');
        }
        localStorage.setItem('ailu_icon_pack', val);
        applyIconPack(val);
        iconPackDropdown.classList.remove('open');
      });
    });

    document.addEventListener('click', () => {
      iconPackDropdown.classList.remove('open');
    });
  }

  const sliderIconRoundness = document.getElementById('slider-icon-roundness');
  const valIconRoundness = document.getElementById('val-icon-roundness');
  if (sliderIconRoundness) {
    sliderIconRoundness.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      const isFilled = (localStorage.getItem('ailu_icon_fill') || '0') === '1';
      let newPack = 'material';
      if (val === 0) {
        newPack = 'material-sharp';
        if (valIconRoundness) valIconRoundness.textContent = 'Sharp';
      } else if (val === 1) {
        newPack = 'material';
        if (valIconRoundness) valIconRoundness.textContent = 'Outlined';
      } else {
        newPack = isFilled ? 'material-filled' : 'material-rounded';
        if (valIconRoundness) valIconRoundness.textContent = 'Rounded';
      }
      localStorage.setItem('ailu_icon_pack', newPack);
      applyIconPack(newPack);
    });
  }

  const sliderIconWeight = document.getElementById('slider-icon-weight');
  const valIconWeight = document.getElementById('val-icon-weight');
  if (sliderIconWeight) {
    sliderIconWeight.addEventListener('input', (e) => {
      const wght = e.target.value;
      if (valIconWeight) valIconWeight.textContent = wght;
      localStorage.setItem('ailu_icon_wght', wght);
      const strokeW = ((parseInt(wght, 10) / 400) * 2).toFixed(2) + 'px';
      document.documentElement.style.setProperty('--ms-icon-wght', wght);
      const fillVal = (localStorage.getItem('ailu_icon_fill') || '0') === '1' ? '1' : '0';
      document.body.setAttribute('data-icon-fill', fillVal);
      document.querySelectorAll('.ms-injected-icon, .material-symbols-outlined, .material-symbols-rounded, .material-symbols-sharp').forEach(span => {
        span.style.setProperty('font-variation-settings', `'FILL' ${fillVal}, 'wght' ${wght}, 'GRAD' 0, 'opsz' 24`, 'important');
      });
    });
  }

  const btnIconFilled = document.getElementById('btn-icon-filled');
  if (btnIconFilled) {
    btnIconFilled.addEventListener('click', (e) => {
      e.stopPropagation();
      const curPack = localStorage.getItem('ailu_icon_pack') || 'material';
      const curFill = (localStorage.getItem('ailu_icon_fill') || '0') === '1' || curPack === 'material-filled';
      const nextFill = curFill ? '0' : '1';
      localStorage.setItem('ailu_icon_fill', nextFill);
      btnIconFilled.classList.toggle('active', nextFill === '1');
      document.documentElement.style.setProperty('--ms-icon-fill', nextFill);

      let newPack = curPack;
      if (nextFill === '1' && (curPack === 'material' || curPack === 'material-rounded')) {
        newPack = 'material-filled';
      } else if (nextFill === '0' && curPack === 'material-filled') {
        newPack = 'material-rounded';
      }
      localStorage.setItem('ailu_icon_pack', newPack);
      applyIconPack(newPack);
    });
  }


  window.applyIconPack = applyIconPack;
})();
