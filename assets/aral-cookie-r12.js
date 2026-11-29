(() => {
  const name = 'aral_preferences';
  const scope = new URL('../', document.currentScript.src).pathname;
  const key = 'aralProductsV13Compare';
  const preference = () => document.cookie.split(';').map(item => item.trim())
    .find(item => item.startsWith(name + '='))?.slice(name.length + 1);

  const canSave = () => preference() === 'functional';
  window.aralStorage = {
    getItem: item => canSave() ? localStorage.getItem(item) : sessionStorage.getItem(item),
    setItem: (item, value) => {
      if (canSave()) {
        localStorage.setItem(item, value);
        sessionStorage.removeItem(item);
      } else {
        sessionStorage.setItem(item, value);
      }
    },
  };

  document.addEventListener('DOMContentLoaded', () => {
    const panel = document.createElement('section');
    panel.className = 'aral-cookie-panel';
    panel.setAttribute('aria-labelledby', 'aral-cookie-heading');
    panel.innerHTML = `<div><h2 id="aral-cookie-heading" tabindex="-1">Настройки cookie</h2>
      <p>Cookie запоминает ваш выбор. Сравнение работает в открытой вкладке. Если разрешить сохранение, список масел будет доступен и при следующем посещении.</p>
      <a href="${scope}cookies.html">Как хранятся настройки</a></div>
      <div class="aral-cookie-actions"><button type="button" data-choice="necessary">Без сохранения</button>
      <button type="button" data-choice="functional">Разрешить сохранение</button></div>`;
    panel.hidden = ['necessary', 'functional'].includes(preference());
    document.body.append(panel);

    let opener;
    document.querySelectorAll('footer').forEach(footer => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'aral-cookie-settings';
      button.textContent = 'Настройки cookie';
      footer.append(button);
      button.addEventListener('click', () => {
        opener = button;
        panel.hidden = false;
        panel.querySelector('h2').focus();
      });
    });

    panel.addEventListener('click', event => {
      const choice = event.target.closest('[data-choice]')?.dataset.choice;
      if (!choice) return;
      document.cookie = name + '=' + choice + '; Max-Age=15552000; Path=' + scope +
        '; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
      if (!canSave()) {
        try { localStorage.removeItem(key); } catch {}
      }
      panel.hidden = true;
      opener?.focus();
      window.dispatchEvent(new Event('aral:storage-preference'));
    });
  });
})();
