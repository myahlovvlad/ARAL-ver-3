(() => {
  const form = document.getElementById('aral-order-form');
  if (!form) return;

  const params = new URLSearchParams(location.search);
  const productId = params.get('product');
  const sku = params.get('sku');
  const quantity = form.elements.namedItem('quantity');
  const city = form.elements.namedItem('city');
  const requestedOil = form.elements.namedItem('oil');
  const requestedOilLabel = requestedOil.closest('label');
  const message = form.elements.namedItem('message');
  const whatsApp = document.getElementById('aral-order-whatsapp');
  const managerPhone = document.getElementById('aral-manager-phone');
  const whatsAppUrl = new URL('https://wa.me/' + managerPhone.getAttribute('href').replace(/\D/g, ''));
  const copyButton = document.getElementById('aral-copy-order');
  const status = document.getElementById('aral-order-status');
  let selection = '';
  let loading = false;

  function updateDraft() {
    message.value = [
      'Здравствуйте! Хотел бы уточнить условия поставки моторного масла ARAL.',
      selection || (requestedOil.value.trim() ? 'Масло или артикул: ' + requestedOil.value.trim() : ''),
      quantity.value && quantity.validity.valid ? 'Количество упаковок: ' + quantity.value : '',
      city.value.trim() ? 'Город поставки: ' + city.value.trim() : '',
    ].filter(Boolean).join('\n');
    const link = new URL(whatsAppUrl);
    link.searchParams.set('text', message.value);
    whatsApp.href = link.href;
  }

  async function copyDraft() {
    if (loading || !form.reportValidity()) return;
    try {
      await navigator.clipboard.writeText(message.value);
      status.textContent = 'Запрос скопирован. Вставьте его в сообщение менеджеру.';
    } catch {
      message.focus();
      message.select();
      status.textContent = 'Текст выделен. Скопируйте его из поля запроса.';
    }
  }

  form.addEventListener('input', updateDraft);
  form.addEventListener('submit', event => {
    event.preventDefault();
    copyDraft();
  });
  copyButton.addEventListener('click', copyDraft);
  whatsApp.addEventListener('click', event => {
    if (loading || !form.reportValidity()) event.preventDefault();
  });
  updateDraft();

  if (!productId && !sku) return;
  const contexts = document.querySelectorAll('[data-order-context]');
  function showContext(text, retailText = text) {
    for (const element of contexts) {
      element.textContent = element.closest('#contacts-stores') ? retailText : text;
      element.hidden = false;
    }
  }

  if (!/^ARAL-\d{3}$/.test(productId || '') || !/^[\w-]{1,30}$/.test(sku || '')) {
    showContext('Данные фасовки неполные. Укажите масло или артикул в запросе.',
      'Данные фасовки неполные. Проверьте артикул в каталоге.');
    return;
  }

  loading = true;
  requestedOilLabel.hidden = true;
  copyButton.disabled = true;
  whatsApp.setAttribute('aria-disabled', 'true');
  showContext('Проверяем выбранную фасовку…');
  fetch('../catalog.json')
    .then(response => {
      if (!response.ok) throw new Error('Catalog unavailable');
      return response.json();
    })
    .then(catalog => {
      const product = catalog.products.find(item => item.internal_id === productId && item.category !== 'Coolant');
      const variant = product?.variants.find(item => item.sku === sku);
      if (!variant) throw new Error('Unknown SKU');
      const volume = variant.volume.replace(/\s*L$/i, ' л');
      selection = [product.commercial_name, volume, 'артикул ' + variant.sku].join(' · ');
      showContext(selection);
      updateDraft();
    })
    .catch(() => {
      requestedOilLabel.hidden = false;
      showContext('Не удалось подтвердить фасовку. Укажите масло или артикул в запросе.',
        'Не удалось подтвердить фасовку. Проверьте артикул в каталоге.');
    })
    .finally(() => {
      loading = false;
      copyButton.disabled = false;
      whatsApp.removeAttribute('aria-disabled');
    });
})();
