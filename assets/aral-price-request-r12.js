for (const form of document.querySelectorAll('[data-price-request]')) {
  const next = form.querySelector('.aral-price-send');
  const send = next.querySelector('a');
  const phone = form.elements.namedItem('phone');
  const sales = form.querySelector('a[href^="tel:"]');
  form.querySelector('button[type="submit"]').disabled = false;

  form.addEventListener('input', () => {
    phone.setCustomValidity('');
    next.hidden = true;
    send.removeAttribute('href');
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    const contact = data.get('phone').trim();
    const digits = contact.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) {
      phone.setCustomValidity('Введите номер телефона с кодом города или страны.');
      phone.reportValidity();
      return;
    }
    const volume = data.get('volume').trim();
    const message = [
      'Здравствуйте! Хочу получить оптовый прайс и условия поставки масел ARAL.',
      'Имя: ' + data.get('name').trim(),
      'Телефон: ' + contact,
      'Компания или ИНН: ' + data.get('company').trim(),
      volume && 'Планируемый объём: ' + volume,
    ].filter(Boolean).join('\n');
    const link = new URL('https://wa.me/' + sales.getAttribute('href').replace(/\D/g, ''));
    link.searchParams.set('text', message);
    send.href = link.href;
    next.hidden = false;
    send.focus();
  });
}
