const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright-core');

const base = new URL(process.argv[2]);
const home = 'design/hero/prototypes/hero-4s-k-views/ARAL_home_employer_feedback_r12_preview.html';
const company = 'index-employer-feedback-r12-preview.html';
const section = name => 'pages/' + name + '-employer-feedback-r12-preview.html';
const catalog = section('products');
const routes = [
  [home, '#home-page .aral-retail-packs'],
  [company + '#company', '#view-company.is-active'],
  [company + '#interesting', '#view-interesting.is-active'],
  [catalog + '#/catalog', '#assortment .product-card'],
  [section('drivers'), '#oil-selector-form'],
  [section('partners'), '#part-top'],
  [section('advantages'), '#adv-xmf'],
  [section('contacts') + '#contacts-stores', '#contacts-stores'],
];
const url = path => new URL(path, base);

async function checkLocalLinks(page, checked) {
  const links = await page.locator('a[href]:visible').evaluateAll(
    anchors => anchors.map(anchor => anchor.href),
  );
  for (const link of links) {
    const target = new URL(link);
    if (target.origin !== base.origin) continue;
    assert.ok(target.pathname.startsWith(base.pathname), 'Link escaped the site: ' + target.href);
    target.hash = '';
    if (checked.has(target.href)) continue;
    const response = await page.request.get(target.href);
    assert.ok(response.ok(), 'Missing linked file: ' + target.href);
    checked.add(target.href);
  }
}

async function checkIndexing(browser) {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const sitemap = await context.request.get(url('sitemap.xml').href);
  assert.ok(sitemap.ok());
  const entries = Array.from((await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g), match => new URL(match[1]));
  assert.ok(entries.length >= 30);
  assert.equal(new Set(entries.map(entry => entry.href)).size, entries.length);
  const prefix = entries[0].pathname;
  const titles = new Set();
  const page = await context.newPage();
  for (const entry of entries) {
    assert.ok(entry.pathname.startsWith(prefix), entry.href);
    assert.ok((await page.goto(url(entry.pathname.slice(prefix.length)).href)).ok(), entry.href);
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), entry.href);
    assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /^index,follow/);
    const title = await page.title();
    assert.ok(title && !titles.has(title), title);
    titles.add(title);
    const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    assert.equal(schema.url, entry.href);
    assert.equal(schema.inLanguage, 'ru');
    assert.ok(schema.description);
    assert.equal(await page.locator('h1:visible').count(), 1, entry.href);
  }
  await context.close();
  console.log('Verified ' + entries.length + ' indexable pages without JavaScript');
}

async function checkCookieSettings(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(base.href);
  const panel = page.locator('.aral-cookie-panel');
  const settings = page.locator('.aral-cookie-settings:visible').first();
  const choice = name => panel.getByRole('button', { name });
  const storedList = () => page.evaluate(() => localStorage.getItem('aralProductsV13Compare'));
  await panel.waitFor();
  await choice('Без сохранения').click();
  await panel.waitFor({ state: 'hidden' });
  await page.locator('#featured button[data-compare]').first().click();
  assert.equal(await storedList(), null);
  await page.locator('.aral-header-compare').click();
  await page.locator('.compare-table thead [data-compare-column]').first().waitFor();
  assert.equal(await storedList(), null);
  await settings.click();
  await choice('Разрешить сохранение').click();
  assert.equal(JSON.parse(await storedList()).length, 1);
  await page.reload();
  await panel.waitFor({ state: 'hidden' });
  const cookie = (await context.cookies()).find(item => item.name === 'aral_preferences');
  assert.equal(cookie.value, 'functional');
  assert.equal(cookie.path, base.pathname);
  if (browser.browserType().name() === 'chromium') assert.equal(cookie.sameSite, 'Lax');
  assert.equal(cookie.secure, base.protocol === 'https:');
  await settings.click();
  await choice('Без сохранения').click();
  assert.equal(await storedList(), null);
  await context.close();
  console.log('Verified consent, persistence, and revocation');
}

async function run() {
  const browser = process.env.ARAL_BROWSER === 'webkit'
    ? await webkit.launch()
    : await chromium.launch({ executablePath: process.env.ARAL_CHROMIUM_EXECUTABLE });
  try {
    await checkIndexing(browser);
    await checkCookieSettings(browser);
    const checked = new Set();
    for (const width of [1440, 390]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        reducedMotion: 'reduce',
      });
      await context.addCookies([{name: 'aral_preferences', value: 'functional', url: base.href}]);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => {
        const target = new URL(response.url());
        if (target.origin === base.origin && response.status() >= 400 && !target.pathname.endsWith('/favicon.ico')) {
          errors.push(response.status() + ' ' + target.pathname);
        }
      });
      async function visit(path, ready) {
        const response = await page.goto(url(path).href);
        assert.ok(response === null || response.ok() || response.status() === 304, path);
        await page.locator(ready).first().waitFor();
      }

      for (const [path, ready] of routes) {
        await page.goto('about:blank');
        await visit(path, ready);
        assert.equal(await page.locator('body').getAttribute('data-feedback-preview'), 'r12');
        const header = page.locator('header.aral-header-shell:visible').first();
        assert.equal(await header.locator('a.aral-preview-brand').count(), 1, path);
        assert.equal(await header.locator('.home-menu-toggle,.nav-toggle,.mobile-toggle').count(), 0, path);
        assert.equal(await header.locator('.aral-static-nav').isVisible(), true, path);
        assert.equal(await header.locator('.aral-audience-bar a').count(), 2);
        assert.equal(await header.locator('.aral-header-compare').getAttribute('aria-label'), 'Сравнение товаров: 0', path);
        await header.locator('.aral-header-count').waitFor({state: 'hidden'});
        assert.ok(await page.evaluate(async () => (await document.fonts.load('450 17px Nunito', 'Масло')).length));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), path);
        const skip = page.locator('.aral-skip-link');
        if (!new URL(page.url()).hash && process.env.ARAL_BROWSER !== 'webkit') {
          await page.keyboard.press('Tab');
          assert.ok(await skip.evaluate(link => link === document.activeElement), path);
        }
        await skip.press('Enter');
        assert.ok(await page.evaluate(() => document.activeElement.matches('main')), path);
        await checkLocalLinks(page, checked);
      }

      await visit('', '#home-page');
      await page.waitForURL(base.href);
      const chooseOil = page.locator('.aral-home-actions .aral-primary-action');
      assert.equal(await chooseOil.innerText(), 'Подобрать масло');
      assert.ok((await chooseOil.boundingBox()).y < 900);
      assert.match(await chooseOil.getAttribute('href'), /#oil-selector$/);
      assert.equal(await page.locator('.aral-home-actions').getByText('Найти магазин').count(), 1);
      assert.equal(await page.locator('[data-price-request]').count(), 0);
      assert.equal(await page.locator('.aral-audience-bar [aria-current]').innerText(), 'Частным клиентам');
      const pickerLink = page.locator('.aral-static-nav [data-aral-nav="selector"]');
      assert.ok(await pickerLink.isVisible());
      assert.match(await pickerLink.getAttribute('href'), /#oil-selector$/);
      assert.equal(await page.locator('.aral-static-nav [data-aral-nav="price"]').count(), 0);
      const knowledgeLink = page.locator('.aral-static-nav [data-aral-nav="knowledge"]');
      assert.equal(await knowledgeLink.innerText(), 'База знаний');
      const knowledgeHref = await knowledgeLink.getAttribute('href');
      await knowledgeLink.click();
      const guides = page.locator('.aral-knowledge-guides a');
      assert.equal(await guides.count(), 4);
      const guideUrls = await guides.evaluateAll(links => links.map(link => link.href));
      for (const guideUrl of guideUrls) {
        await page.goto(guideUrl);
        assert.equal(await page.getByRole('link', { name: 'Подобрать масло', exact: true }).count(), 1);
        assert.equal(await page.getByRole('link', { name: 'Получить консультацию', exact: true }).count(), 1);
      }
      await page.getByRole('link', { name: 'Получить консультацию', exact: true }).click();
      await page.waitForURL(/consultation=1#contacts-stores$/);
      const adviser = page.locator('#aral-company-adviser');
      assert.ok(await adviser.isVisible());
      const consultationCity = page.getByLabel('Город для консультации');
      await consultationCity.fill('Москва');
      await page.getByRole('button', { name: 'Найти консультанта' }).click();
      assert.ok(await page.locator('.cc-result').count() > 1);
      assert.match(await page.locator('.cc-result').first().innerText(), /\d:\d|График/);
      assert.equal(await page.locator('#cc-detail').isVisible(), false);
      await consultationCity.fill('  НОГИНСК  ');
      await page.getByRole('button', { name: 'Найти консультанта' }).click();
      assert.equal(await page.locator('.cc-result').count(), 1);
      await page.locator('.cc-result').first().click();
      assert.ok(await page.locator('#cc-detail a[href^="tel:"]').first().isVisible());
      assert.equal(await page.locator('#cc-detail a[href*="wa.me"]').count(), 0);
      await consultationCity.fill('Незнакомый город');
      await page.getByRole('button', { name: 'Найти консультанта' }).click();
      assert.ok(await adviser.isVisible());
      await page.getByLabel('Автомобиль и двигатель').fill('Марка, 2020, двигатель 1.6');
      const adviserDraft = new URL(await adviser.getByRole('link', { name: 'Написать в WhatsApp' }).getAttribute('href'));
      assert.match(adviserDraft.searchParams.get('text'), /двигатель 1\.6/);
      await visit(section('partners'), '#part-top');
      const businessKnowledge = new URL(await knowledgeLink.getAttribute('href'));
      assert.equal(businessKnowledge.searchParams.get('audience'), 'business');
      assert.equal(businessKnowledge.pathname, new URL(knowledgeHref).pathname);
      await visit('', '#home-page');
      const storeAction = page.locator('.aral-home-actions .aral-action-outline');
      assert.equal(await storeAction.evaluate(a => getComputedStyle(a).borderTopColor), 'rgb(10, 50, 102)');
      assert.equal(await chooseOil.evaluate(a => getComputedStyle(a).backgroundColor), 'rgb(10, 50, 102)');
      await chooseOil.click();
      await page.waitForURL(/#oil-selector$/);
      const picker = page.locator('#oil-selector-form');
      await picker.getByRole('button', { name: '5W-30', exact: true }).click();
      assert.equal(await picker.getByLabel('Вязкость SAE').inputValue(), '5W-30');
      const resultList = page.locator('#oil-results-list');
      const status = page.locator('#oil-form-status');
      const findMatches = picker.getByRole('button', { name: 'Показать подходящие масла' });
      await picker.getByLabel('Тип техники').selectOption('PKW');
      await picker.getByLabel('Вязкость SAE').fill('SAE 5W–30');
      await findMatches.click();
      assert.match(await status.innerText(), /хотя бы одно требование/);
      await picker.getByLabel('Категория API').fill('SQ');
      await picker.getByLabel('Сажевый фильтр').selectOption('yes');
      await findMatches.click();
      assert.match(await status.innerText(), /спецификацию OEM или категорию ACEA/);
      await picker.getByLabel('Категория ACEA').fill('ACEA C2');
      await picker.getByLabel('Спецификация производителя (OEM)').fill('MB 229.51');
      await findMatches.click();
      await page.waitForFunction(() => document.getElementById('oil-form-status').textContent.includes('нет масла'));
      assert.equal(await resultList.locator('.oil-match').count(), 0);
      await picker.getByLabel('Категория ACEA').fill('ACEA C3');
      await findMatches.click();
      await resultList.locator('.oil-match').first().waitFor();
      assert.equal(await resultList.locator('.oil-match').count(), 1);
      await resultList.getByRole('link', { name: /^Приобрести/ }).click();
      await page.waitForURL(/#\/product\/ARAL-010\/purchase$/);
      assert.match(await page.locator('#retailPurchase').getAttribute('href'), /product=ARAL-010&sku=.+#contacts-stores$/);
      await visit(section('drivers') + '#oil-selector', '#oil-selector-form');
      await picker.getByLabel('Тип техники').selectOption('PKW');
      await picker.getByLabel('Вязкость SAE').fill('5W-30');
      await picker.getByLabel('Спецификация производителя (OEM)').fill('Ford WSS-M2C913-D');
      await findMatches.click();
      await page.waitForFunction(() => document.getElementById('oil-form-status').textContent.includes('нет масла'));
      await picker.getByLabel('Как сформулировано требование по OEM').selectOption('meets');
      await findMatches.click();
      await resultList.locator('.oil-match').first().waitFor();
      assert.match(await resultList.innerText(), /Заявление о соответствии/);
      assert.match(await resultList.locator('a').getAttribute('href'), /ARAL-004\/purchase$/);
      await picker.getByLabel('Тип техники').selectOption('Truck');
      await picker.getByLabel('Вязкость SAE').fill('10W-40');
      await picker.getByLabel('Спецификация производителя (OEM)').fill('MAN M 3477');
      await findMatches.click();
      await resultList.locator('.oil-match').first().waitFor();
      assert.match(await resultList.locator('a').getAttribute('href'), /ARAL-014\/purchase$/);
      await visit('', '#home-page');
      await page.locator('#featured button[data-compare]').first().click();
      await page.locator('#homeCompareAction').click();
      await page.waitForURL(url(catalog + '#/compare').href);
      assert.equal(await page.locator('.compare-table thead [data-compare-column]:visible').count(), 1);
      await page.locator('#clearCompare').click();
      await visit(section('partners'), '#part-top');
      assert.equal(await page.locator('.aral-audience-bar [aria-current]').innerText(), 'Бизнесу и СТО');
      assert.equal(await page.locator('.aral-static-nav [data-aral-nav="selector"]').count(), 0);
      const truckCatalog = page.locator('.aral-static-nav a[href*="vehicle=Truck"]');
      assert.ok(await truckCatalog.isVisible());
      await truckCatalog.click();
      await page.waitForURL(/audience=business&vehicle=Truck/);
      assert.equal(await page.locator('.aral-audience-bar [aria-current]').innerText(), 'Бизнесу и СТО');
      await visit(section('partners'), '#part-top');
      const quoteForm = page.locator('[data-price-request]');
      await quoteForm.getByLabel('Имя').fill('Иван');
      await quoteForm.getByLabel('Телефон').fill('+7 000 000 00 00');
      await quoteForm.getByLabel('Компания или ИНН').fill('Тестовая компания');
      await quoteForm.getByLabel('Планируемый объём').fill('10 канистр по 20 л');
      await quoteForm.getByRole('button', { name: 'Подготовить запрос прайса' }).click();
      const draftUrl = new URL(await quoteForm.getByRole('link', { name: 'Отправить в WhatsApp' }).getAttribute('href'));
      assert.equal(draftUrl.hostname, 'wa.me');
      assert.match(draftUrl.searchParams.get('text'), /Компания или ИНН: Тестовая компания/);
      await visit(section('contacts') + '#contacts-wholesale', '#aral-order-form');
      const oilInput = page.getByLabel('Масло или артикул');
      await oilInput.fill('13932');
      assert.match(await page.getByLabel('Текст запроса').inputValue(), /Масло или артикул: 13932/);
      await visit('index.html#interesting', '#view-interesting.is-active');
      assert.equal(await page.locator('#view-interesting h1').innerText(), 'База знаний');
      const articleLinks = await page.locator('#view-interesting .story-body h2 a').evaluateAll(links =>
        links.map(link => [link.href, link.textContent.trim()]));
      assert.equal(new Set(articleLinks.map(([href]) => href)).size, 6);
      for (const [href, title] of articleLinks) {
        await page.goto(href);
        assert.equal(await page.locator('.aral-article-page h1').innerText(), title);
        assert.equal(await page.locator('.aral-article-action').count(), 1);
        assert.ok(await page.getByRole('link', { name: 'Все статьи' }).isVisible());
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), href);
      }
      assert.equal(await page.locator('#article-menu [data-aral-nav="selector"]').isVisible(), true);
      await page.goto(url(company + '#статья-1').href);
      await page.waitForURL(articleLinks[0][0]);
      await visit('pages/products-r15.html?audience=business#/product/ARAL-013', '.product-detail');
      await page.waitForURL(url(catalog + '?audience=business#/product/ARAL-013').href);
      await checkLocalLinks(page, checked);
      const variant = page.locator('.variant[data-variant]').nth(1);
      await variant.click();
      assert.match(await variant.getAttribute('class'), /\bactive\b/);
      assert.equal(await variant.innerText(), '20 л');
      const retailUrl = await page.locator('#retailPurchase').getAttribute('href');
      assert.match(retailUrl, /sku=13932#contacts-stores$/);
      await page.locator('#bizPurchase').click();
      await page.waitForURL(/sku=13932#contacts-wholesale$/);
      await page.waitForFunction(() => document.querySelector('#aral-order-form textarea').value.includes('13932'));
      assert.equal(await page.getByLabel('Масло или артикул').isVisible(), false);
      await page.getByLabel('Количество упаковок').fill('4');
      await page.getByLabel('Город поставки').fill('Ногинск');
      const draft = await page.getByLabel('Текст запроса').inputValue();
      assert.match(draft, /Aral MegaTurboral 10W-40 · 20 л · артикул 13932/);
      assert.match(draft, /Количество упаковок: 4/);
      assert.match(draft, /Город поставки: Ногинск/);
      const whatsApp = new URL(await page.locator('#aral-order-whatsapp').getAttribute('href'));
      const phone = await page.locator('#aral-manager-phone').getAttribute('href');
      assert.equal(whatsApp.pathname, '/' + phone.replace(/\D/g, ''));
      assert.equal(whatsApp.searchParams.get('text'), draft);
      await visit('pages/' + retailUrl, '#contacts-stores .cc-search');
      await page.waitForFunction(() => document.querySelector('#contacts-stores [data-order-context]').textContent.includes('13932'));
      const storefront = page.locator('#contacts-stores a[href*="ozon.ru"]');
      assert.equal(await storefront.count(), 1);
      assert.match(await storefront.innerText(), /Ассортимент ARAL на Ozon/);
      assert.equal(await storefront.getAttribute('target'), '_blank');

      await visit(section('contacts') + '?product=ARAL-013&sku=unknown#contacts-wholesale', '#aral-order-form');
      await page.waitForFunction(() => document.querySelector('#contacts-wholesale [data-order-context]').textContent.includes('Не удалось подтвердить'));
      await oilInput.fill('MegaTurboral 10W-40');
      assert.match(await page.getByLabel('Текст запроса').inputValue(), /Масло или артикул: MegaTurboral 10W-40/);

      for (const [id, filename] of [
        ['ARAL-008', 'ARAL-008_2025-06-02_EN.pdf'],
        ['ARAL-013', 'ARAL-013_2025-03-25_DE.pdf'],
        ['ARAL-016', 'ARAL-016_2025-03-31_DE.pdf'],
      ]) {
        await visit(catalog + '#/product/' + id, '.product-detail');
        const pdf = page.locator('.document-view[href$="' + filename + '"]');
        await pdf.waitFor();
        const response = await page.request.get(new URL(await pdf.getAttribute('href'), page.url()).href);
        assert.ok(response.ok(), id);
        assert.equal((await response.body()).subarray(0, 5).toString(), '%PDF-');
      }

      const productPath = catalog + '?photo=normal#/product/ARAL-013';
      await visit(productPath, '#detailStage img');
      const stage = page.locator('#detailStage');
      const photo = await stage.locator('img').evaluate(img => img.src);
      let releasePhoto;
      const waitForRelease = new Promise(resolve => { releasePhoto = resolve; });
      await page.route(photo, async route => {
        await waitForRelease;
        await route.continue();
      }, { times: 1 });
      await page.goto(url(productPath.replace('normal', 'pending')).href, { waitUntil: 'domcontentloaded' });
      await stage.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await stage.locator('.photo-loading').waitFor();
      assert.equal(await stage.locator('.photo-failure').isVisible(), false);
      const dimensions = () => stage.evaluate(el => [el.offsetWidth, el.offsetHeight]);
      const pendingSize = await dimensions();
      releasePhoto();
      await page.locator('#detailStage.photo-loaded').waitFor();
      assert.deepEqual(await dimensions(), pendingSize);
      await page.route(photo, route => route.abort('failed'), { times: 1 });
      await page.goto(url(productPath.replace('normal', 'failed')).href, { waitUntil: 'domcontentloaded' });
      await stage.scrollIntoViewIfNeeded();
      await stage.locator('.photo-failure').waitFor();
      assert.equal(await stage.locator('.photo-loading').isVisible(), false);
      assert.deepEqual(await dimensions(), pendingSize);
      assert.equal(await page.locator('#retailPurchase').isEnabled(), true);
      const documentContact = page.getByRole('link', { name: 'Уточнить доступ у менеджера' });
      await documentContact.click();
      await page.waitForURL(/#aral-manager-phone$/);
      const manager = page.locator('#aral-manager-phone');
      assert.match(await manager.getAttribute('href'), /^tel:\+7\d{10}$/);
      const managerBounds = await manager.boundingBox();
      assert.ok(managerBounds.y >= 82 && managerBounds.y + managerBounds.height <= 900);

      await visit(catalog + '#/catalog', '#assortment .product-card');
      const catalogSearch = page.getByLabel('Поиск масла');
      const searchTop = await catalogSearch.evaluate(input => input.getBoundingClientRect().top);
      assert.ok(searchTop > 0 && searchTop < 500, 'Search must be in the first screen');
      await page.locator('a.catalog-guide').click();
      await page.waitForURL(url(catalog + '#howto').href);
      await page.waitForFunction(() => {
        const guide = document.getElementById('howto').getBoundingClientRect();
        return guide.top >= 82 && guide.top < 180;
      });
      await page.goBack();
      await page.waitForURL(url(catalog + '#/catalog').href);
      await page.waitForFunction(() => scrollY === 0);
      const card = page.locator('#assortment .product-card h3 a').nth(7);
      await card.scrollIntoViewIfNeeded();
      await card.focus();
      const beforeProduct = await page.evaluate(() => scrollY);
      assert.ok(beforeProduct > 400);
      await card.press('Enter');
      await page.locator('.product-detail').waitFor();
      await page.goBack();
      await page.locator('#assortment .product-card').first().waitFor();
      await page.waitForFunction(position => Math.abs(scrollY - position) < 3, beforeProduct);
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      if (width === 390) {
        await page.locator('.mobile-filter-open').click();
        await page.locator('#filtersPanel.drawer-open').waitFor();
        assert.ok(await page.locator('dialog[open] #closeFilters').evaluate(button => {
          const { x, y, width, height } = button.getBoundingClientRect();
          return button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
        }));
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#openFilters').evaluate(button => button === document.activeElement), true);
        await page.locator('.mobile-filter-open').click();
        const sae = page.locator('#saeFilter');
        const viscosity = await sae.locator('option').nth(1).getAttribute('value');
        await sae.selectOption(viscosity);
        await page.locator('#clearFilters').click();
        assert.equal(await sae.inputValue(), '');
        assert.equal(await page.locator('dialog[open]').count(), 1);
        await page.locator('#applyFilters').click();
        await page.locator('#filtersPanel.drawer-open').waitFor({ state: 'detached' });
      }
      await page.locator('.aral-vehicle-chooser [data-vehicle]').first().click();
      await page.locator('.aral-vehicle-chooser [aria-pressed="true"]').click();
      await catalogSearch.fill('SuperTronic');
      await page.waitForFunction(() => {
        const cards = document.querySelectorAll('#assortment .product-card');
        return cards.length > 0 && cards.length < 16;
      });
      await catalogSearch.fill('');
      const ids = ['ARAL-001', 'ARAL-006', 'ARAL-013', 'ARAL-015'];
      const compareOn = id => page.locator('button[data-compare="' + id + '"]');
      await compareOn(ids[0]).click();
      await page.getByRole('link', { name: 'Сравнение товаров: 1' }).waitFor();
      for (const id of ids.slice(1)) await compareOn(id).click();
      await page.getByRole('link', { name: 'Сравнение товаров: 4' }).click();
      await page.waitForURL(url(catalog + '#/compare').href);
      await page.locator('#clearCompare').waitFor();
      const visibleColumns = page.locator('.compare-table thead [data-compare-column]:visible');
      assert.equal(await visibleColumns.count(), width === 390 ? 2 : 4);
      assert.equal(await page.locator('#floatingCompare').isVisible(), false);
      if (width === 390) {
        const differences = page.locator('#compareDifferences');
        const categoryRow = page.locator('.compare-table tbody tr').first();
        await differences.check();
        assert.equal(await categoryRow.isVisible(), false);
        await page.emulateMedia({ media: 'print' });
        assert.equal(await categoryRow.isVisible(), true);
        await page.emulateMedia({ media: 'screen' });
        await differences.uncheck();
        await page.locator('[data-pair-slot="0"]').selectOption(ids[2]);
        await page.locator('[data-pair-slot="1"]').selectOption(ids[3]);
        assert.deepEqual(await visibleColumns.evaluateAll(columns => columns.map(el => el.dataset.compareColumn)), ids.slice(2));
        await page.locator('[data-pair-slot="1"]').selectOption(ids[0]);
        assert.deepEqual(await visibleColumns.evaluateAll(columns => columns.map(el => el.dataset.compareColumn)), [ids[2], ids[0]]);
        await page.setViewportSize({ width: 768, height: 900 });
        await page.locator('[data-pair-slot="0"]').selectOption(ids[0]);
        assert.deepEqual(await visibleColumns.evaluateAll(columns => columns.map(el => el.dataset.compareColumn)), [ids[0], ids[2]]);
        await page.locator('[data-pair-slot="0"]').selectOption(ids[2]);
        await page.setViewportSize({ width, height: 900 });
        assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('aralProductsV13Compare'))), ids);
        assert.ok(await page.locator('.compare-table-wrap').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        await page.emulateMedia({ media: 'print' });
        assert.equal(await visibleColumns.count(), 4);
        await page.emulateMedia({ media: 'screen' });
      }
      await page.locator('#clearCompare').click();
      await page.locator('#undoClearCompare').press('Enter');
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('aralProductsV13Compare'))), ids);
      if (width === 390) {
        assert.deepEqual(await visibleColumns.evaluateAll(columns => columns.map(el => el.dataset.compareColumn)), [ids[2], ids[0]]);
      }

      const secondTab = await context.newPage();
      await secondTab.goto(url(catalog + '#/catalog').href);
      const sharedOil = secondTab.locator('button[data-compare="' + ids[1] + '"]');
      assert.equal(await sharedOil.getAttribute('aria-pressed'), 'true');
      await sharedOil.click();
      await page.getByRole('link', { name: 'Сравнение товаров: 3' }).waitFor();
      assert.equal(await page.locator('.compare-table thead [data-compare-column="' + ids[1] + '"]').count(), 0);
      await sharedOil.click();
      await page.getByRole('link', { name: 'Сравнение товаров: 4' }).waitFor();
      await secondTab.close();

      for (const [path, ready] of [routes[0], routes[2]]) {
        await visit(path, ready);
        const badge = page.getByRole('link', { name: 'Сравнение товаров: 4' }).locator('.aral-header-count');
        assert.equal(await badge.innerText(), '4', path);
      }

      await visit(section('contacts') + '#contacts-stores', '#contacts-stores .cc-tab');
      const region = page.locator('#contacts-stores .cc-tab').nth(1);
      await region.click();
      assert.equal(await region.getAttribute('aria-pressed'), 'true');
      const store = page.locator('.cc-result').nth(1);
      if (width === 390) assert.equal(await page.locator('#cc-detail').isVisible(), false);
      await store.press('Enter');
      assert.equal(await page.locator('.cc-detail a[href^="tel:"]').first().isVisible(), true);
      if (width === 390) {
        assert.equal(await store.getAttribute('aria-expanded'), 'true');
        assert.equal(await store.evaluate(button => button.nextElementSibling.id), 'cc-detail');
        assert.equal(await store.evaluate(button => button === document.activeElement), true);
        await store.press('Enter');
        assert.equal(await page.locator('#cc-detail').isVisible(), false);
      } else {
        assert.equal(await store.getAttribute('aria-pressed'), 'true');
        assert.equal(await page.locator('.cc-main-directory > #cc-detail').count(), 1);
      }
      await page.locator('.cc-search').fill('неттакогомагазина');
      await page.getByRole('button', { name: 'Сбросить поиск' }).click();
      assert.equal(await page.locator('.cc-search').inputValue(), '');
      assert.equal(await page.locator('.cc-result').count(), 35);
      assert.deepEqual(errors, []);
      console.log('R12 release routes and interactions passed at width ' + width);
      await context.close();
    }
    console.log('Verified ' + checked.size + ' local link targets');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
