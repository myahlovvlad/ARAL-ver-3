# ARAL R12

В R12 семь основных HTML-документов и шесть самостоятельных статей. «О бренде» и список «Интересное» обслуживает один HTML с собственными хешами. У каталога отдельный клиентский роутер.

| Раздел | Путь от корня проекта |
| --- | --- |
| Главная | `design/hero/prototypes/hero-4s-k-views/ARAL_home_employer_feedback_r12_preview.html` |
| О бренде | `index-employer-feedback-r12-preview.html#company` |
| Продукция | `pages/products-employer-feedback-r12-preview.html#/catalog` |
| Подбор масла | `index.html#oil-selector` |
| Оптовым клиентам | `pages/partners-employer-feedback-r12-preview.html` |
| Преимущества ARAL | `pages/advantages-employer-feedback-r12-preview.html` |
| Интересное | `index-employer-feedback-r12-preview.html#interesting` |
| Статьи | `articles/*.html` |
| Где купить | `pages/contacts-employer-feedback-r12-preview.html#contacts-stores` |
| Документы | `pages/contacts-employer-feedback-r12-preview.html#contacts-documents` |

```mermaid
flowchart TD
    Home["Главная · HERO"] --> Nav["Основное меню"]
    Home -->|Подобрать масло| Selector["Подбор по требованиям двигателя"]
    Home -->|Найти магазин| Stores
    Nav --> Catalog["Продукция"]
    Nav --> Brand["О бренде"]
    Nav --> Stores["Где купить"]
    Nav --> Partners["Оптовым клиентам"]
    Nav --> Benefits["Преимущества ARAL"]
    Nav --> Selector
    Nav --> Articles["Интересное"]
    Footer["Подвал"] --> Documents["PDS и SDS"]
    Footer --> Articles["Интересное"]
    Selector -->|Приобрести| Product
    Audience["Переключатель аудитории"] --> Home
    Audience --> Partners
    Partners --> Geography["География продаж"]
    Partners --> Contact["Контакты для сотрудничества"]
    Partners --> Wholesale["Подготовить запрос прайса → WhatsApp"]
    Nav --> Documents
    Stores --> Directory["Поиск и фильтры магазинов"]
    Stores --> Ozon["Витрина ARAL на Ozon"]
    Directory --> Location["Контакты выбранного магазина"]
    Catalog --> Filter["Тип транспорта, поиск, фильтры"]
    Filter --> Product["Карточка · #/product/:id"]
    Filter --> Compare["Сравнение · #/compare"]
    Compare -->|Выбрать фасовку| Product
    Articles --> Article["Отдельная страница статьи"]
    Article --> Catalog
    Product --> SKU["Фасовка и артикул"]
    Product --> PDS["Опубликованные PDS/SDS"]
    SKU -->|Опт| Wholesale
    SKU -->|Розница| Stores
```

## Данные

Каталог R12 читает встроенный массив из 17 продуктов и 47 SKU. Интерфейс показывает 16 карточек при сброшенных фильтрах. Охлаждающая жидкость скрывается существующим правилом R12. Отдельный `catalog.json` содержит 17 продуктов и 47 SKU и проверяется скриптом `scripts/validate_catalog.py`. Автоматической синхронизации с HTML нет. Серверная база и API отсутствуют. Сравнение до четырёх продуктов сохраняется в `localStorage`. На узком экране пользователь выбирает два из них, а при печати видит все добавленные позиции. Списки магазинов и география партнёров встроены в соответствующие HTML.

При переходе из карточки на страницу контактов передаются ID товара и SKU. Страница сверяет пару по `catalog.json` и показывает название с фасовкой. Для опта можно дополнить черновик количеством упаковок и городом, скопировать его или открыть в WhatsApp. Переход к рознице открывает поиск магазинов с выбранной фасовкой в заголовке.

## Оформление

`assets/aral-r12-design.css` подключён к основным страницам и статьям R12. Он задаёт общую палитру, гарнитуру и правила оформления поверх компонентных стилей страниц. Локальный файл Nunito и лицензия находятся в `assets/fonts/`. Для каталога размеры строк, фильтры, сравнение и технические обозначения проверяются отдельно от редакционных заголовков. Для справочных блоков используются открытые ряды с разделителями. У интерактивных карточек каталога сохранена граница и обратная связь при наведении и фокусе.

## Локальный запуск

Для работы с исходниками из папки `ARAL-main` запустите `python -m http.server 8000` и откройте путь к главной R12 из таблицы. Для проверки релиза используйте команды сборки из [README](../README.md). В артефакте корневой `index.html` открывает главную R12, а прежние адреса разделов перенаправляются с сохранением хеша.
