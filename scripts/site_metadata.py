"""Build indexable pages and metadata from the released content and catalogue."""

from html import escape, unescape
from pathlib import Path
from urllib.parse import urljoin
import json
import re
import xml.etree.ElementTree as ET


SITE = "https://myahlovvlad.github.io/ARAL-ver-3/"
BRAND_IMAGE = "assets/aral-logo-header-r9.svg"
DESCRIPTION = re.compile(r'<meta\b(?=[^>]*\bname=["\']description["\'])[^>]*>', re.I)
CONTENT = re.compile(r'\bcontent=["\']([^"\']*)["\']', re.I)
TITLE = re.compile(r"<title>(.*?)</title>", re.I | re.S)
SECTION_TEXT = {
    "products": ("Каталог моторных масел ARAL", "Масла ARAL для легковых и грузовых автомобилей. Сравните вязкость SAE, категории API и ACEA, одобрения и фасовки."),
    "partners": ("Оптовые поставки моторных масел ARAL", "Поставки масел ARAL для магазинов, СТО и автопарков. Запросите оптовый прайс и уточните условия и объём поставки."),
    "contacts": ("Где купить моторное масло ARAL", "Найдите магазин масел ARAL по городу и адресу. Посмотрите график, телефон, карту, документы на масла и ссылку на ассортимент на Ozon."),
    "advantages": ("Технология XMF и масла ARAL Turboral", "Как ARAL описывает технологию XMF в маслах Turboral. Сведения о контроле отложений, защите от износа и загущении масла."),
}


def metadata(source, path, cookie_path, title=None, description=None, kind="WebPage",
             fields=None, *, index=True, image=BRAND_IMAGE):
    if title is None:
        title = unescape(TITLE.search(source)[1]).removesuffix(" — ARAL")
    if description is None:
        description = unescape(CONTENT.search(DESCRIPTION.search(source)[0])[1])
    page_url = urljoin(SITE, path)
    title_tag = escape(title + " — ARAL", quote=True)
    desc_tag = escape(description, quote=True)
    schema = {
        "@context": "https://schema.org", "@type": kind, "name": title, "url": page_url,
        "description": description, "inLanguage": "ru",
        **(fields or {}),
    }
    structured = json.dumps(schema, ensure_ascii=False).replace("<", "\\u003c")
    head = (
        f'<meta name="description" content="{desc_tag}">\n'
        f'<link rel="canonical" href="{page_url}">\n'
        f'<meta name="robots" content="{"index,follow,max-image-preview:large" if index else "noindex,follow"}">\n'
        f'<meta property="og:title" content="{title_tag}">\n'
        f'<meta property="og:description" content="{desc_tag}">\n'
        f'<meta property="og:type" content="{"article" if kind == "Article" else "website"}">\n'
        f'<meta property="og:url" content="{page_url}">\n'
        f'<meta property="og:image" content="{urljoin(SITE, image)}">\n'
        '<meta property="og:locale" content="ru_RU">\n'
        f'<script type="application/ld+json">{structured}</script>\n'
        f'<script src="{cookie_path}"></script>\n'
    )
    source = DESCRIPTION.sub("", source, count=1)
    source = TITLE.sub(lambda _: f"<title>{title_tag}</title>", source, count=1)
    return source.replace("</head>", head + "</head>", 1)


def page(title, body, prefix=""):
    return f'''<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)}</title>
<link rel="icon" href="{prefix}assets/favicon.svg">
<link rel="stylesheet" href="{prefix}assets/aral-footer-preview.css">
<link rel="stylesheet" href="{prefix}assets/aral-r12-design.css">
</head><body>
<header class="nav"><div class="nav-wrap"><a class="brand" href="{prefix}index.html">ARAL</a>
<nav class="menu" aria-label="Разделы"><a href="{prefix}index.html">Главная</a></nav></div></header>
<main class="aral-article-page">
<h1>{escape(title)}</h1>
{body}
</main><footer></footer>
<script src="{prefix}assets/aral-footer-preview-r12.js" data-site-root="{prefix or './'}" defer></script>
<script src="{prefix}assets/aral-employer-feedback-r12.js" data-feedback-root="{prefix or './'}" defer></script>
</body></html>'''


def evergreen(source, route):
    blocks = list(re.finditer(r'<div aria-label="Страница [^"]+" class="aral-page[^"]*" data-route="(company|interesting)"', source))
    if len(blocks) != 2:
        raise ValueError("Expected two public editorial sections")
    end = source.index("<script>", blocks[1].end())
    sections = {blocks[0][1]: source[blocks[0].start():blocks[1].start()],
                blocks[1][1]: source[blocks[1].start():end]}
    fragment = sections[route]
    fragment = re.sub(r'(data-route="[^"]+") hidden=""', r"\1", fragment, count=1)
    return (source[:blocks[0].start()] + fragment + source[end:]).replace(
        "const routes = ['company','interesting'];", f"const routes = ['{route}'];"
    ).replace("? requested : 'company'", f"? requested : '{route}'").replace(
        "  const titles = ['О бренде','База знаний'];", ""
    ).replace(
        "    document.title = titles[routes.indexOf(route)]+' — ARAL';", ""
    ).replace(
        '      location.replace(links[Number(oldArticle[1]) - 1].href);\n      return;',
        '      const link = links[Number(oldArticle[1]) - 1];\n      if (link) { location.replace(link.href); return; }',
    ).replace("setYear('1898');", "if (detail) setYear('1898');")


def products(output, catalogue, catalog_path, add):
    entries = []
    for item in catalogue:
        if item["category"] not in {"PKW", "Truck"}:
            continue
        name = item["commercial_name"]
        identifier = item["internal_id"]
        dest = f"oils/{identifier.lower()}.html"
        performance = item["technical"].get("performance", {})
        labels = {"api": "API", "acea": "ACEA", "official_approvals": "Одобрения",
                  "meets": "Соответствие (Meets)", "recommended_for": "Рекомендации",
                  "performance_levels": "Уровни эксплуатационных свойств"}
        facts = [("Вязкость SAE", item["sae"]),
                 ("Применение", "Легковые автомобили" if item["category"] == "PKW" else "Грузовой транспорт")]
        for key, label in labels.items():
            values = [value if isinstance(value, str) else value["text"] for value in performance.get(key, [])]
            if values:
                facts.append((label, ", ".join(values)))
        variants = sorted(item["variants"], key=lambda variant: float(variant["volume"].split()[0]))
        volumes = ", ".join(f'{variant["volume"].replace(" L", " л")} · артикул {variant["sku"]}' for variant in variants)
        facts.append(("Фасовки", volumes))
        rows = "".join(f"<dt>{escape(label)}</dt><dd>{escape(value)}</dd>" for label, value in facts)
        desc = f"{name}. Вязкость SAE {item['sae']}, фасовки и артикулы. Выберите упаковку и найдите продавца."
        buy = f"../{catalog_path}#/product/{identifier}/purchase"
        guide = f"../{catalog_path}#/product/{identifier}/documents"
        body = f'''<p>{escape(desc)}</p><dl class="aral-index-facts">{rows}</dl>
<div class="aral-knowledge-actions"><a class="aral-article-action" href="{buy}">Выбрать фасовку</a>
<a class="aral-action-outline" href="{guide}">Документы на масло</a></div>
<p><a href="../index.html#oil-selector">Проверить требования двигателя</a> · <a href="../{catalog_path}">Каталог масел</a></p>'''
        data = {
            "brand": {"@type": "Brand", "name": "ARAL"},
            "additionalProperty": [{"@type": "PropertyValue", "name": label, "value": value} for label, value in facts],
        }
        photo = variants[0]["image"].lstrip("/")
        if (output / photo).is_file():
            data["image"] = urljoin(SITE, photo)
        add(dest, page(name, body, "../"), name, desc, "Product", data, image=data.get("image", BRAND_IMAGE))
        entries.append(f'<li><a href="{dest}">{escape(name)}</a></li>')

    path = output / catalog_path
    source = path.read_text(encoding="utf-8")
    body = ('<h1>Каталог моторных масел ARAL</h1><p>Вязкость, допуски и артикулы фасовок.</p>'
            '<ul>' + "".join(link.replace('href="oils/', 'href="../oils/') for link in entries) + "</ul>")
    path.write_text(source.replace('<main id="main"></main>', '<main id="main">' + body + '</main>'), encoding="utf-8")


def publish_metadata(output, home, editorial, section_page, articles):
    sitemap = []

    def add(path, source, title=None, desc=None, kind="WebPage", fields=None, image=BRAND_IMAGE):
        path_on_disk = output / path
        path_on_disk.parent.mkdir(parents=True, exist_ok=True)
        prefix = "../" * (len(Path(path).parts) - 1)
        canonical = "" if path == "index.html" else path
        path_on_disk.write_text(metadata(source, canonical, prefix + "assets/aral-cookie-r12.js", title, desc, kind, fields, image=image), encoding="utf-8")
        sitemap.append(urljoin(SITE, canonical))

    home_title = "Моторные масла ARAL для легковых и грузовых автомобилей"
    home_desc = "Подберите моторное масло ARAL для легкового или грузового автомобиля по вязкости и допускам. Сравните масла, выберите фасовку и найдите магазин."
    long_home = (output / home).read_text(encoding="utf-8")
    root_home = long_home.replace("../../../../", "").replace('href="review.css"', f'href="{Path(home).parent.as_posix()}/review.css"').replace('href="ARAL_home_markup_preview.html"', 'href="index.html"')
    root_home = root_home.replace("</head>", """<script>
if (location.hash === '#company' || location.hash === '#interesting') {
  location.replace((location.hash === '#company' ? 'brand.html' : 'knowledge.html') + location.search);
}
</script></head>""", 1)
    add("index.html", root_home, home_title, home_desc, "WebSite", {
        "publisher": {"@type": "Organization", "name": "ARAL", "logo": urljoin(SITE, BRAND_IMAGE)},
    })
    (output / home).write_text(metadata(long_home, "", "../../../../assets/aral-cookie-r12.js", home_title, home_desc, index=False), encoding="utf-8")
    source = (output / editorial).read_text(encoding="utf-8")
    add("brand.html", evergreen(source, "company"), "О бренде ARAL", "История ARAL, развитие моторных масел и ключевые даты бренда.", "AboutPage")
    add("knowledge.html", evergreen(source, "interesting"), "База знаний по моторным маслам", "Как выбрать масло по требованиям двигателя, читать вязкость и допуски, сравнить масла и проверить документы продавца.", "CollectionPage")
    (output / editorial).write_text(metadata(source, "brand.html", "assets/aral-cookie-r12.js", "О бренде и база знаний ARAL", "История бренда и материалы по выбору моторного масла.", index=False), encoding="utf-8")
    for section, (title, desc) in SECTION_TEXT.items():
        dest = section_page(section)
        add(dest, (output / dest).read_text(encoding="utf-8"), title, desc, "ContactPage" if section == "contacts" else "WebPage")
    for slug in articles:
        dest = f"articles/{slug}.html"
        source = (output / dest).read_text(encoding="utf-8").replace(
            'href="../index-employer-feedback-r12-preview.html#interesting"', 'href="../knowledge.html"'
        )
        headline = unescape(TITLE.search(source)[1]).removesuffix(" — ARAL")
        article_image = re.search(r'<img src="\.\./(media/[^"]+)"', source)
        image = article_image[1] if article_image else BRAND_IMAGE
        add(dest, source, headline, kind="Article", fields={
            "headline": headline,
            "mainEntityOfPage": urljoin(SITE, dest),
            "publisher": {"@type": "Organization", "name": "ARAL"},
            **({"image": urljoin(SITE, image)} if article_image else {}),
        }, image=image)
    alias = output / section_page("drivers")
    alias.write_text(alias.read_text(encoding="utf-8").replace(
        "<title>", f'<meta name="robots" content="noindex,follow"><link rel="canonical" href="{SITE}"><title>', 1
    ), encoding="utf-8")
    catalogue = json.loads((output / "catalog.json").read_text(encoding="utf-8"))["products"]
    products(output, catalogue, section_page("products"), add)

    directory = section_page("contacts")
    source = (output / directory).read_text(encoding="utf-8")
    raw = re.search(r'<script type="application/json" id="cc-point-data">(.*?)</script>', source, re.S)
    groups = {}
    for point in json.loads(raw[1]):
        groups.setdefault(point["city"], []).append(point)
    sections = []
    places = []
    for city, points in sorted(groups.items()):
        rows = []
        for point in points:
            phone = escape(", ".join(point["phone"]))
            rows.append(f'<li><strong>{escape(point["name"])}</strong><br>{escape(point["address"])}<br>{escape(point["hours"])}<br>{phone}</li>')
            places.append({"@type": "ListItem", "position": len(places) + 1, "item": {
                "@type": "Place", "name": point["name"], "address": point["address"],
                **({"telephone": point["phone"][0]} if point["phone"] else {}),
            }})
        sections.append(f'<section><h2>{escape(city)}</h2><ul>{"".join(rows)}</ul></section>')
    stores_title = "Магазины моторных масел ARAL по городам"
    stores_desc = "Список магазинов масел ARAL по городам с адресами, телефонами и графиком работы."
    store_body = (f'<p>{stores_desc} Наличие конкретной фасовки уточняйте в магазине.</p>'
                  f'<p><a href="{directory}#contacts-stores">Поиск магазина с картой</a></p>' + "".join(sections))
    add("stores.html", page(stores_title, store_body), stores_title, stores_desc, "CollectionPage", {
        "mainEntity": {"@type": "ItemList", "itemListElement": places},
    })
    source = source.replace('<div class="cc-retail-channels">', '<div class="cc-retail-channels"><a class="aral-action-outline" href="../stores.html">Все магазины по городам</a>', 1)
    (output / directory).write_text(source, encoding="utf-8")

    cookie_title = "Cookie и локальное хранение"
    cookie_desc = "Как сайт ARAL запоминает настройки cookie и список масел для сравнения."
    cookie_body = '''<p>Cookie <code>aral_preferences</code> на 180 дней запоминает выбор для этого сайта.</p>
<p>По умолчанию список масел для сравнения хранится до закрытия вкладки. Если выбрано «Разрешить сохранение», список хранится в локальном хранилище браузера и доступен при следующем посещении. Кнопка «Без сохранения» удаляет этот список из локального хранилища и возвращает режим хранения до закрытия вкладки.</p>
<p>Изменить выбор можно кнопкой «Настройки cookie» в подвале. На сайте не подключены счётчики аналитики и рекламные пиксели. При переходе на Ozon, карты или WhatsApp применяются настройки этих сервисов.</p>'''
    add("cookies.html", page(cookie_title, cookie_body), cookie_title, cookie_desc)
    tree = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for link in sitemap:
        ET.SubElement(ET.SubElement(tree, "url"), "loc").text = link
    ET.indent(tree)
    ET.ElementTree(tree).write(output / "sitemap.xml", encoding="utf-8", xml_declaration=True)
    (output / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {SITE}sitemap.xml\n", encoding="utf-8")
