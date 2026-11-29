(() => {
  const form = document.getElementById('oil-selector-form');
  if (!form) return;

  const status = document.getElementById('oil-form-status');
  const results = document.getElementById('oil-results');
  const heading = document.getElementById('oil-results-heading');
  const list = document.getElementById('oil-results-list');
  const submit = form.querySelector('button[type="submit"]');
  const siteRoot = new URL('../', document.currentScript.src);
  const productPage = new URL('pages/products-employer-feedback-r12-preview.html', siteRoot).href;
  const oemInput = form.elements.namedItem('oem');
  const claimLabel = form.elements.namedItem('claim').closest('label');
  const claimHelp = document.getElementById('oil-claim-help');
  let catalog;
  let revision = 0;

  const tidy = value => String(value ?? '').normalize('NFKC').toUpperCase().trim()
    .replace(/[‐‑‒–—−]/g, '-');
  const compact = value => tidy(value).replace(/\s+/g, '');
  const grade = (value, prefix) => compact(tidy(value).replace(new RegExp('^' + prefix + '\\s*[:–-]?\\s*'), ''));
  const oemKey = value => compact(tidy(value)
    .replace(/^MERCEDES[ -]BENZ\b/, 'MB')
    .replace(/\bAPPROVAL\b/g, '')
    .replace(/^(MB|VW|PSA|MAN|FORD|PORSCHE|FIAT|BMW)\s*-\s*/, '$1 '));

  function oemCodes(value) {
    const parts = tidy(value).split(',');
    let previousBrand = '';
    return parts.flatMap(part => {
      const brand = part.match(/\b(?:MB|VW|PSA|MAN|FORD|PORSCHE|FIAT|BMW)\b/);
      const fragment = part.trim();
      const clean = brand ? part.slice(brand.index)
        : previousBrand === 'MAN' && /^M\s*\d{4}(?:-\d+)?$/.test(fragment) ? 'MAN ' + fragment
        : fragment;
      previousBrand = brand?.[0] || previousBrand;
      const normalized = [oemKey(clean)];
      if (/^MB\b/.test(clean)) {
        return normalized.concat((clean.match(/\b\d{3}\.\d+\b/g) || []).map(code => oemKey('MB ' + code)));
      }
      if (/^VW\b/.test(clean)) {
        return normalized.concat((clean.match(/\b\d{3}\s?\d{2}\b/g) || []).map(code => oemKey('VW ' + code)));
      }
      const ford = clean.match(/^FORD\s+(WSS-M\dC\d+)-([A-Z])((?:\s*\/\s*[A-Z]\b)*)$/);
      if (ford) {
        const suffixes = [ford[2], ...(ford[3].match(/[A-Z]/g) || [])];
        return normalized.concat(suffixes.map(suffix => oemKey('FORD ' + ford[1] + '-' + suffix)));
      }
      return normalized;
    });
  }

  function findClaim(entries, code, type) {
    return (entries || []).find(entry => entry.claim_type === type && oemCodes(entry.text).includes(code));
  }

  function matchProduct(product, requirements) {
    if (product.category !== requirements.vehicle || grade(product.sae, 'SAE') !== requirements.sae) return null;
    const performance = product.technical?.performance || {};
    const api = (performance.api || []).find(code => grade(code, 'API') === requirements.api);
    const acea = (performance.acea || []).find(code => grade(code, 'ACEA') === requirements.acea);
    if ((requirements.api && !api) || (requirements.acea && !acea)) return null;
    const approved = requirements.oem && findClaim(performance.official_approvals, requirements.oem, 'official_approval');
    const meets = requirements.oem && requirements.claim === 'meets' &&
      findClaim(performance.meets, requirements.oem, 'meets');
    if (requirements.oem && !approved && !meets) return null;
    const evidence = ['SAE ' + product.sae, api && 'API ' + api, acea && 'ACEA ' + acea];
    if (approved) evidence.push('Официальное одобрение · ' + approved.text);
    else if (meets) evidence.push('Заявление о соответствии · ' + meets.text);
    return { product, evidence: evidence.filter(Boolean) };
  }

  function readRequirements() {
    const fields = new FormData(form);
    return {
      vehicle: fields.get('vehicle'),
      sae: grade(fields.get('sae'), 'SAE'),
      api: grade(fields.get('api'), 'API'),
      acea: grade(fields.get('acea'), 'ACEA'),
      oem: oemKey(fields.get('oem')),
      claim: fields.get('claim'),
      dpf: fields.get('dpf'),
    };
  }

  function renderMatches(matches) {
    for (const { product, evidence } of matches) {
      const row = document.createElement('article');
      row.className = 'oil-match';
      const name = document.createElement('h4');
      name.textContent = product.commercial_name;
      const details = document.createElement('p');
      details.textContent = evidence.join(' · ');
      const buy = document.createElement('a');
      buy.href = productPage + '#/product/' + encodeURIComponent(product.internal_id) + '/purchase';
      buy.textContent = 'Приобрести';
      buy.setAttribute('aria-label', 'Приобрести ' + product.commercial_name);
      row.append(name, details, buy);
      list.append(row);
    }
    results.hidden = false;
    heading.focus();
  }

  function hideResults() {
    results.hidden = true;
    list.replaceChildren();
  }

  function updateOemFields() {
    const hasCode = Boolean(oemInput.value.trim());
    claimLabel.hidden = !hasCode;
    claimHelp.hidden = !hasCode;
  }

  form.addEventListener('input', () => {
    revision++;
    hideResults();
    status.textContent = '';
    submit.disabled = false;
    updateOemFields();
  });
  updateOemFields();

  for (const chip of form.querySelectorAll('[data-sae]')) {
    chip.addEventListener('click', () => {
      const field = form.elements.namedItem('sae');
      field.value = chip.dataset.sae;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.focus();
    });
  }

  function revealHelp() {
    if (!['#drv-steps', '#drv-labels'].includes(location.hash)) return;
    const help = document.getElementById(location.hash.slice(1));
    if (help instanceof HTMLDetailsElement) help.open = true;
  }
  window.addEventListener('hashchange', revealHelp);
  revealHelp();

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const attempt = ++revision;
    hideResults();
    const requirements = readRequirements();
    if (!/^\d{1,2}W-\d{2}$/.test(requirements.sae)) {
      status.textContent = 'Введите полный класс SAE, например 5W-30.';
      form.elements.namedItem('sae').focus();
      return;
    }
    if (!requirements.oem && !requirements.api && !requirements.acea) {
      status.textContent = 'Внесите хотя бы одно требование из руководства: OEM, ACEA или API.';
      oemInput.focus();
      return;
    }
    if (requirements.dpf === 'yes' && !requirements.oem && !requirements.acea) {
      status.textContent = 'Для подбора с сажевым фильтром уточните в руководстве спецификацию OEM или категорию ACEA.';
      oemInput.focus();
      return;
    }
    submit.disabled = true;
    status.textContent = 'Проверяем каталог…';
    try {
      if (!catalog) {
        const response = await fetch(new URL('catalog.json', siteRoot));
        if (!response.ok) throw new Error('Catalog unavailable');
        const data = await response.json();
        if (!Array.isArray(data.products)) throw new Error('Catalog invalid');
        catalog = data.products;
      }
      if (attempt !== revision) return;
      const matches = catalog.map(product => matchProduct(product, requirements)).filter(Boolean);
      status.textContent = matches.length
        ? 'Совпадений в каталоге: ' + matches.length
        : 'В каталоге нет масла со всеми указанными характеристиками. Проверьте коды по руководству или уточните требования у дилера.';
      if (matches.length) renderMatches(matches);
    } catch {
      if (attempt === revision) status.textContent = 'Каталог не загрузился. Попробуйте ещё раз.';
    } finally {
      if (attempt === revision) submit.disabled = false;
    }
  });
})();
