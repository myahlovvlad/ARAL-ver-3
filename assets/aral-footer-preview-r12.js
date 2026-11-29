(() => {
  const base = new URL(document.currentScript.dataset.siteRoot || './', document.baseURI);
  const root = path => new URL(path, base).href;
  const contacts = 'pages/contacts-employer-feedback-r12-preview.html';
  const brand = 'index-employer-feedback-r12-preview.html';
  const markup = `<div class="af-inner">
    <div class="af-layout">
      <section aria-label="Продукция и документы">
        <a class="af-identity" href="${root('index.html')}" aria-label="ARAL — на главную">
          <img src="${root('assets/aral-logo-header-r9.svg')}" width="52" height="52" alt="ARAL">
        </a>
        <h2 class="af-title">Продукция и документы</h2>
        <div class="af-links">
          <a data-audience-only="retail" href="${root('pages/products-employer-feedback-r12-preview.html?vehicle=PKW#/catalog')}">Легковые масла</a>
          <a data-audience-only="business" href="${root('pages/products-employer-feedback-r12-preview.html?audience=business&vehicle=Truck#/catalog')}">Масла для коммерческого транспорта</a>
          <a data-audience-only="retail" href="${root(contacts + '#contacts-documents')}">Паспорта PDS и SDS</a>
          <a data-audience-only="business" href="${root(contacts + '?audience=business#contacts-documents')}">Паспорта PDS и SDS</a>
        </div>
      </section>
      <nav aria-label="Покупка" data-audience-only="retail">
        <h2 class="af-title">Покупка</h2>
        <div class="af-links">
          <a href="${root(contacts + '#contacts-stores')}">Где купить</a>
          <a href="${root(contacts + '#contacts-service')}">Замена масла</a>
        </div>
      </nav>
      <nav aria-label="Поставки" data-audience-only="business">
        <h2 class="af-title">Поставки</h2>
        <div class="af-links">
          <a href="${root('pages/partners-employer-feedback-r12-preview.html#price-request')}">Запросить прайс</a>
          <a href="${root(contacts + '?audience=business#aral-manager-phone')}">Отдел продаж</a>
        </div>
      </nav>
      <nav aria-label="О бренде">
        <h2 class="af-title">ARAL</h2>
        <div class="af-links">
          <a href="${root(brand + '#company')}">О бренде</a>
          <a href="${root('pages/advantages-employer-feedback-r12-preview.html')}">Преимущества ARAL</a>
          <a data-knowledge-link href="${root(brand + '#interesting')}">База знаний</a>
        </div>
      </nav>
    </div>
  </div>`;

  for (const footer of document.querySelectorAll('footer')) {
    footer.className = 'aral-global-footer';
    footer.setAttribute('aria-label', 'Подвал сайта ARAL');
    footer.innerHTML = markup;
  }
})();
