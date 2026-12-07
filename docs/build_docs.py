# -*- coding: utf-8 -*-
"""Збирає docs/TCKR-documentation.pdf.
Оновлення: правимо текст нижче (CHANGELOG — додаємо рядок зверху), потім
    dot -Tpng -Gdpi=200 docs/architecture.dot -o docs/architecture.png
    python3 docs/build_docs.py
Секрети (ключі, паролі) сюди НЕ пишемо — лише назви змінних і де вони зберігаються."""
import os, datetime
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, Table, TableStyle,
                                Image, PageBreak, KeepTogether, NextPageTemplate)
from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'TCKR-documentation.pdf')
VERSION = '1.0'
UPDATED = '07.12.2026'

FD = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('Sans', FD + 'DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('Sans-B', FD + 'DejaVuSans-Bold.ttf'))
pdfmetrics.registerFont(TTFont('Mono', FD + 'DejaVuSansMono.ttf'))
from reportlab.pdfbase.pdfmetrics import registerFontFamily
registerFontFamily('Sans', normal='Sans', bold='Sans-B', italic='Sans', boldItalic='Sans-B')

INK, MUTE, LINE, ACC = colors.HexColor('#1f2933'), colors.HexColor('#616e7c'), colors.HexColor('#d9dee5'), colors.HexColor('#2962ff')
ss = {
    'h1': ParagraphStyle('h1', fontName='Sans-B', fontSize=16, leading=20, textColor=INK, spaceBefore=4, spaceAfter=8),
    'h2': ParagraphStyle('h2', fontName='Sans-B', fontSize=12.5, leading=16, textColor=INK, spaceBefore=10, spaceAfter=5),
    'p': ParagraphStyle('p', fontName='Sans', fontSize=10.5, leading=14.5, textColor=INK, spaceAfter=5),
    'li': ParagraphStyle('li', fontName='Sans', fontSize=10.5, leading=14.5, textColor=INK, leftIndent=12, bulletIndent=2, spaceAfter=2),
    'small': ParagraphStyle('small', fontName='Sans', fontSize=9, leading=12, textColor=MUTE),
    'cell': ParagraphStyle('cell', fontName='Sans', fontSize=9, leading=11.5, textColor=INK),
    'cellh': ParagraphStyle('cellh', fontName='Sans-B', fontSize=9, leading=11.5, textColor=colors.white),
    'title': ParagraphStyle('title', fontName='Sans-B', fontSize=30, leading=36, textColor=INK),
    'sub': ParagraphStyle('sub', fontName='Sans', fontSize=13, leading=18, textColor=MUTE),
    'toc1': ParagraphStyle('toc1', fontName='Sans', fontSize=11, leading=17, leftIndent=0),
}

def code(t): return f'<font name="Mono" size="9">{t}</font>'
def P(t, s='p'): return Paragraph(t, ss[s])
def UL(items): return [Paragraph(i, ss['li'], bulletText='•') for i in items]
def T(rows, widths):
    data = [[Paragraph(c, ss['cellh']) for c in rows[0]]] + [[Paragraph(c, ss['cell']) for c in r] for r in rows[1:]]
    t = Table(data, colWidths=[w * mm for w in widths], repeatRows=1)
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#323f4b')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f5f7fa')]),
        ('GRID', (0, 0), (-1, -1), 0.4, LINE), ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 5), ('RIGHTPADDING', (0, 0), (-1, -1), 5),
        ('TOPPADDING', (0, 0), (-1, -1), 3.5), ('BOTTOMPADDING', (0, 0), (-1, -1), 3.5)]))
    return t

class Doc(BaseDocTemplate):
    def afterFlowable(self, f):
        if isinstance(f, Paragraph) and f.style.name == 'h1':
            self.notify('TOCEntry', (0, f.getPlainText(), self.page))

def page_deco(c, d):
    c.saveState(); c.setFont('Sans', 8); c.setFillColor(MUTE)
    c.drawString(18 * mm, 10 * mm, f'TCKR — технічна документація · v{VERSION} · {UPDATED}')
    c.drawRightString(A4[0] - 18 * mm, 10 * mm, str(d.page))
    c.setStrokeColor(LINE); c.line(18 * mm, 14 * mm, A4[0] - 18 * mm, 14 * mm); c.restoreState()

def cover_deco(c, d):
    c.saveState(); c.setFillColor(ACC); c.rect(0, A4[1] - 12 * mm, A4[0], 12 * mm, fill=1, stroke=0); c.restoreState()

doc = Doc(OUT, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=18 * mm, bottomMargin=20 * mm,
          title='TCKR — технічна документація', author='TCKR', subject='Архітектура, технології, доступи')
fr = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id='f')
LS = landscape(A4)
frl = Frame(14 * mm, 18 * mm, LS[0] - 28 * mm, LS[1] - 30 * mm, id='fl')
def page_deco_l(c, d):
    c.saveState(); c.setFont('Sans', 8); c.setFillColor(MUTE)
    c.drawString(14 * mm, 9 * mm, f'TCKR — технічна документація · v{VERSION} · {UPDATED}'); c.drawRightString(LS[0] - 14 * mm, 9 * mm, str(d.page)); c.restoreState()
doc.addPageTemplates([PageTemplate('cover', [fr], onPage=cover_deco), PageTemplate('main', [fr], onPage=page_deco),
                      PageTemplate('land', [frl], onPage=page_deco_l, pagesize=LS)])

S = []
# ---------- обкладинка ----------
S += [Spacer(1, 50 * mm), P('TCKR', 'title'), Spacer(1, 4), P('Технічна документація проєкту tckr.trade', 'sub'), Spacer(1, 10),
      P(f'Версія {VERSION} · оновлено {UPDATED}', 'small'), Spacer(1, 30),
      P('Що всередині: огляд продукту, технології, архітектурна діаграма, структура репозиторію, '
        'API та зовнішні сервіси, база даних, середовища й деплой, доступи (де що лежить), безпека, журнал змін.', 'p'),
      Spacer(1, 8),
      P('Документ не містить паролів і ключів: для кожного секрету вказано лише, як він називається і де зберігається.', 'small'),
      NextPageTemplate('main'), PageBreak()]
toc = TableOfContents(); toc.levelStyles = [ss['toc1']]
S += [P('Зміст', 'h2'), toc, PageBreak()]

# ---------- 1. Огляд ----------
S += [P('1. Огляд', 'h1'),
      P('<b>TCKR</b> (tckr.trade) — безкоштовний веб-термінал для криптотрейдингу в стилі TradingView: '
        'мультиграфіки (до 16 на екрані), індикатори, малювання, алерти, стакан, ліквідації, список монет і '
        'ринкові індекси. Працює в браузері, як PWA на телефоні та має віджет для iPhone.'),
      P('Ключові можливості', 'h2')]
S += UL([
    'Графіки спот і ф\'ючерсів: All (Binance + Bybit + OKX), окремо кожна біржа, DEX (DexScreener/GeckoTerminal), пари до будь-якої котирувальної валюти.',
    'Таймфрейми від 1м до 1М, власні таймфрейми (ресемплінг), часові пояси, годинник.',
    'Індикатори: EMA, MA, Supertrend, Ichimoku, Bollinger, Keltner, обсяг, VWAP, профіль обсягу, FVG, оцінка ліквідацій, живі ліквідації, стіни ордерів, Hash Ribbons; нижня панель RSI (з MA і градієнтом) / MACD / Stoch RSI / ATR / OBV.',
    'Малювання (лінії, тренди, Фібоначчі, профіль діапазону, лінійка, пензель), швидка горизонтальна лінія «+», undo/redo.',
    'Бокова панель: Індикатори · Монети (watchlist з групами) · Ліквідації (+ сумарні з Coinalyze) · Стакан (найбільші ордера, спот vs ф\'ючерси).',
    'Ринкові індекси: TOTAL, TOTAL2, TOTAL3, OTHERS, BTC.D, ETH.D, USDT.D, OTHERS.D.',
    'Акаунт: вхід через e-mail (magic link) або Google, синхронізація налаштувань і малюнків між пристроями, експорт/видалення даних (GDPR).',
    'Мобільна версія з нижньою панеллю, PWA, Fear &amp; Greed, адмінка, «пасхалка» Бульбашки (лише для адміна).'])

# ---------- 2. Технології ----------
S += [P('2. Технології', 'h1'),
      T([['Шар', 'Що використовуємо', 'Примітки'],
         ['Фронтенд', 'Чистий JavaScript (без фреймворків і збірки), HTML, CSS', 'Файли віддаються як є; кеш скидається параметром ?v=YYYYMMDDx'],
         ['Графіки', 'TradingView lightweight-charts 4.1.3 (vendor/)', 'Малюнки й оверлеї — власний canvas через series primitive'],
         ['Хостинг', 'Cloudflare Pages', 'Автодеплой з GitHub: гілка dev → dev.tckr.trade, main → tckr.trade'],
         ['Бекенд', 'Cloudflare Pages Functions (Workers runtime)', 'functions/api/[[path]].js → server/api.js'],
         ['База даних', 'Cloudflare D1 (SQLite)', 'tckr-prod (EU) і tckr-dev'],
         ['Кеш', 'Cloudflare edge cache (caches.default)', 'Для проксі зовнішніх API'],
         ['Пошта', 'Brevo (transactional API)', 'Листи для входу з login@tckr.trade'],
         ['Авторизація', 'Magic link + Google OAuth 2.0 (PKCE)', 'Сесії в D1, cookie httpOnly'],
         ['Аналітика', 'Власна (D1, таблиці visits/events) + Google Tag Manager', 'GTM лише на проді і лише після згоди на cookies'],
         ['PWA', 'site.webmanifest, sw.js (service worker)', 'Встановлення на iOS/Android/десктоп'],
         ['Віджет iPhone', 'Scriptable (JavaScript)', 'Окремий файл «TCKR Widget.js», ціни з Binance'],
         ['Шрифти', 'Inter (самохостинг, fonts/)', 'Кирилиця + латиниця']],
        [28, 70, 76])]

# ---------- 3. Архітектура ----------
img = Image(os.path.join(HERE, 'architecture.png'))
ratio = img.imageHeight / img.imageWidth; w = LS[0] - 28 * mm; h = w * ratio
if h > LS[1] - 44 * mm: h = LS[1] - 44 * mm; w = h / ratio
img.drawWidth, img.drawHeight = w, h
S += [P('3. Архітектура', 'h1'),
      P('Ринкові дані браузер бере <b>напряму з бірж</b> (без нашого сервера) — це швидко й не навантажує бекенд. '
        'Наш сервер (Cloudflare Functions) відповідає за акаунти, синхронізацію, адмінку, аналітику та за '
        '<b>проксі з кешем</b> до сервісів, які не дозволяють запити з браузера або потребують ключа. '
        'Діаграма — на наступній сторінці.'),
      P('Потоки даних', 'h2')]
S += UL([
    '<b>Свічки й ціни:</b> Binance REST (історія) + WebSocket (реальний час). Для режиму All додається обсяг Bybit і OKX.',
    '<b>Резерв:</b> якщо всі адреси Binance не відповідають (429/418/5xx/мережа) — ті самі запити автоматично йдуть у Bybit, потім OKX. Якщо WebSocket мовчить — графік і список монет переходять на опитування REST (3 с / 5 с). Користувач бачить повідомлення «Binance не відповідає…».',
    '<b>Індекси:</b> склад ринку з CoinGecko (резерв — CoinPaprika, далі — кеш у браузері), свічки монет з Binance (з тим самим резервом).',
    '<b>Стан користувача:</b> браузер ↔ /api/state (D1). Конфлікти між пристроями зливаються (код 409 + merge).',
    '<b>Проксі /api:</b> Fear &amp; Greed (CMC), хешрейт (mempool.space → blockchain.info), сумарні ліквідації (Coinalyze), глибокий стакан (Coinbase), логотипи монет (CoinCap/jsDelivr).'])

# ---------- 4. Репозиторій ----------
S += [NextPageTemplate('land'), PageBreak(), P('Архітектурна діаграма', 'h2'), img, NextPageTemplate('main'), PageBreak(),
      P('4. Структура репозиторію', 'h1'),
      P(f'GitHub: {code("mike-raccoon/tckr")}. Корінь репозиторію = корінь сайту (без збірки). '
        f'Папки {code("server/")}, {code("migrations/")}, {code("functions/")}, {code("docs/")} сайт не віддає (захист у _middleware.js).'),
      T([['Файл / папка', 'Призначення'],
         [code('index.html'), 'Розмітка, увесь CSS, мета-теги/SEO, підключення скриптів, GTM'],
         [code('app.js'), 'Ядро: комірки-графіки, індикатори, малювання, watchlist, пошук, мобільна версія, налаштування, F&amp;G, ліквідації'],
         [code('sources.js'), 'Джерела даних: Binance (+ резерв Bybit/OKX), Bybit, OKX, стакани, DEX'],
         [code('indices.js'), 'Ринкові індекси (CoinGecko/CoinPaprika + свічки Binance)'],
         [code('book.js'), 'Стакан, найбільші ордера, спот vs ф\'ючерси, живі ліквідації (WS Binance/Bybit/OKX)'],
         [code('draw.js'), 'Інструменти малювання'],
         [code('tf.js'), 'Таймфрейми й ресемплінг'],
         [code('account.js'), 'Вхід, акаунт, синхронізація стану, меню'],
         [code('bubbles.js'), 'Бульбашки (адмінська пасхалка)'],
         [code('translations.js'), 'Тексти EN/UA'],
         [code('analytics.js'), 'Події для GTM (dataLayer)'],
         [code('pwa.js, sw.js, site.webmanifest'), 'PWA і service worker'],
         [code('auth.html, privacy.html, terms.html, offline.html'), 'Сторінки входу, політик, офлайн'],
         [code('admin/'), 'Адмінка (admin.tckr.trade)'],
         [code('functions/_middleware.js'), 'Маршрутизація хостів, заголовки безпеки, noindex для dev'],
         [code('functions/api/[[path]].js'), 'Точка входу API → server/'],
         [code('server/api.js'), 'Усі маршрути /api, проксі'],
         [code('server/admin.js'), 'API адмінки (користувачі, статистика, аудит)'],
         [code('server/lib.js, server/mail.js'), 'Утиліти, сесії, відправка пошти'],
         [code('migrations/0001_init.sql'), 'Схема D1'],
         [code('_headers'), 'Кеш-заголовки Cloudflare Pages'],
         [code('vendor/, fonts/'), 'lightweight-charts, шрифти Inter'],
         [code('docs/'), 'Ця документація (джерело + PDF)']],
        [62, 112])]

# ---------- 5. API ----------
S += [PageBreak(), P('5. API (/api/*)', 'h1'),
      T([['Метод і шлях', 'Що робить', 'Кеш / доступ'],
         ['GET /api/me', 'Поточний користувач, середовище', '—'],
         ['POST /api/auth/email', 'Надіслати magic link (Brevo)', 'Ліміти за e-mail та IP'],
         ['POST /api/auth/verify', 'Підтвердити код/посилання, створити сесію', '—'],
         ['GET /api/auth/google, …/callback', 'Вхід через Google (OAuth + PKCE)', '—'],
         ['POST /api/auth/logout', 'Вихід', 'сесія'],
         ['GET / PUT /api/state', 'Налаштування, малюнки, алерти, watchlist', 'сесія; PUT з base → 409 при конфлікті'],
         ['PATCH / DELETE /api/account', 'Зміна / видалення акаунта', 'сесія'],
         ['GET /api/account/export', 'Експорт даних (GDPR)', 'сесія'],
         ['GET/DELETE /api/account/sessions', 'Перелік / завершення сесій', 'сесія'],
         ['POST /api/t', 'Власна аналітика (відвідування, події)', '—'],
         ['GET /api/fng', 'Fear &amp; Greed (CoinMarketCap)', 'edge 15 хв'],
         ['GET /api/hashrate', 'Хешрейт BTC по днях (EH/s)', 'edge 6 год'],
         ['GET /api/liqstats', 'Сумарні ліквідації (Coinalyze, топ-20)', 'edge 5 хв'],
         ['GET /api/deepbook/:BASE', 'Глибокий стакан Coinbase ±20%', 'edge 30 с'],
         ['GET /api/logo/:SYM', 'Логотип монети', 'edge 30 дн (404 — 1 дн)'],
         ['/api/admin/*', 'Користувачі, статистика, аудит', 'лише адміни (ADMIN_EMAILS)']],
        [52, 72, 50])]

# ---------- 6. Зовнішні джерела ----------
S += [PageBreak(), P('6. Зовнішні сервіси й джерела даних', 'h1'),
      T([['Сервіс', 'Для чого', 'Як підключено', 'Ключ / акаунт'],
         ['Binance', 'Свічки, ціни, стакан, ліквідації', 'Браузер напряму (REST + WS)', 'Не потрібен'],
         ['Bybit', 'Обсяг, ціни, стакан, резерв №1', 'Браузер напряму', 'Не потрібен'],
         ['OKX', 'Обсяг, ціни, стакан, резерв №2', 'Браузер напряму', 'Не потрібен'],
         ['DexScreener, GeckoTerminal', 'DEX-пари та свічки', 'Браузер напряму', 'Не потрібен'],
         ['CoinGecko / CoinPaprika', 'Капіталізація для індексів', 'Браузер напряму', 'Не потрібен'],
         ['CoinMarketCap', 'Fear &amp; Greed', '/api/fng', 'Публічний endpoint; опційно CMC_API_KEY'],
         ['Coinalyze', 'Сумарні ліквідації', '/api/liqstats', 'COINALYZE_API_KEY (секрет)'],
         ['Coinbase Exchange', 'Глибокий стакан', '/api/deepbook', 'Не потрібен'],
         ['mempool.space, blockchain.info', 'Хешрейт для Hash Ribbons', '/api/hashrate', 'Не потрібен'],
         ['CoinCap, jsDelivr', 'Логотипи монет', '/api/logo', 'Не потрібен'],
         ['Brevo', 'Листи для входу', 'server/mail.js', 'BREVO_API_KEY (секрет)'],
         ['Google Cloud (OAuth)', 'Вхід через Google', 'server/api.js', 'GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET'],
         ['Google Tag Manager', 'Маркетингова аналітика', 'index.html (GTM-PNNKZ2H4)', 'Лише прод, після згоди'],
         ['ipapi.co', 'Країна для мови за замовчуванням', 'Браузер', 'Не потрібен']],
        [36, 44, 42, 52])]

# ---------- 7. База даних ----------
S += [P('7. База даних (Cloudflare D1)', 'h1'),
      T([['Таблиця', 'Що зберігає'],
         ['users', 'Користувачі: e-mail, ім\'я, роль, згоди, дати'],
         ['sessions', 'Активні сесії (хеш токена, пристрій, строк дії)'],
         ['login_tokens', 'Одноразові коди/посилання для входу, ліміти'],
         ['user_state', 'Налаштування, малюнки, алерти, watchlist (JSON) + updated_at для злиття'],
         ['visits, events', 'Власна аналітика (анонімний id або користувач)'],
         ['audit', 'Журнал дій адмінів і важливих подій'],
         ['daily', 'Агрегати по днях для адмінки'],
         ['config', 'Службові налаштування']],
        [40, 134]),
      Spacer(1, 6),
      T([['База', 'ID', 'Середовище'],
         ['tckr-prod', 'f5cfd3bd-3f22-4a22-ad75-a7b5b30d8b63', 'Production (tckr.trade), регіон EU'],
         ['tckr-dev', 'abf09391-f13f-45c1-a8af-09b89984124b', 'Preview (dev.tckr.trade)']],
        [30, 80, 64]),
      P('Схема — migrations/0001_init.sql; застосовується в консолі D1 окремо для кожної бази.', 'small')]

# ---------- 8. Середовища й деплой ----------
S += [PageBreak(), P('8. Середовища й деплой', 'h1'),
      T([['Гілка', 'Адреса', 'База', 'Призначення'],
         ['dev', 'dev.tckr.trade (адмінка: dev.tckr.trade/admin/)', 'tckr-dev', 'Усі нові зміни, перевірка'],
         ['main', 'tckr.trade, admin.tckr.trade', 'tckr-prod', 'Продакшн']],
        [18, 70, 26, 60]),
      P('Процес', 'h2')]
S += UL([
    'Кожна зміна спершу пушиться в <b>dev</b> → Cloudflare Pages сам збирає dev.tckr.trade (~1–1,5 хв).',
    'Після перевірки власником — «деплой на прод»: fast-forward dev → main (git push origin dev:main). Прод оновлюється автоматично.',
    'У кожному релізі змінюється версія кешу ?v=YYYYMMDDx в index.html, sw.js, admin/index.html — щоб браузери й PWA підтягнули нові файли.',
    'Dev-хости віддають noindex і robots «Disallow», GTM на dev не вантажиться.',
    'Відкат: повернути main на попередній коміт (git revert або push попереднього SHA), Pages перезбере сайт.'])

# ---------- 9. Доступи ----------
S += [PageBreak(), P('9. Доступи: де що лежить', 'h1'),
      T([['Що', 'Де', 'Хто має доступ / примітка'],
         ['Код', 'GitHub: mike-raccoon/tckr', 'Власник репозиторію'],
         ['Хостинг, домени, DNS, D1', 'Cloudflare (акаунт 78ae8af87e1dd9a1c6973df993342809), проєкт Pages «tckr»', 'Власник акаунта Cloudflare'],
         ['Змінні й секрети', 'Cloudflare → Pages → tckr → Settings → Variables and secrets (окремо Production і Preview)', 'Значення бачить лише Cloudflare; в репозиторії їх немає'],
         ['Google OAuth', 'Google Cloud Console → APIs &amp; Services → Credentials', 'Client ID в змінних; secret — секрет у Cloudflare'],
         ['Пошта', 'Brevo (відправник login@tckr.trade, домен підтверджено)', 'API-ключ — секрет у Cloudflare'],
         ['Ліквідації', 'Coinalyze (безкоштовний ключ)', 'COINALYZE_API_KEY — секрет у Cloudflare'],
         ['Аналітика', 'Google Tag Manager GTM-PNNKZ2H4; власна — адмінка', 'Адмінка: admin.tckr.trade (вхід адмінів за ADMIN_EMAILS)'],
         ['Віджет iPhone', 'Файл «TCKR Widget.js» для застосунку Scriptable', 'Ставиться вручну на телефон']],
        [34, 76, 64]),
      P('Змінні середовища', 'h2'),
      T([['Назва', 'Тип', 'Значення / де взяти'],
         ['DB', 'D1 binding', 'tckr-prod (Production) / tckr-dev (Preview)'],
         ['ADMIN_EMAILS', 'текст', 'E-mail адмінів через кому (зараз mml9787@gmail.com)'],
         ['MAIL_FROM', 'текст', 'login@tckr.trade'],
         ['MAIL_FROM_NAME, MAIL_PROVIDER', 'текст', 'Опційно (за замовчуванням TCKR / brevo)'],
         ['GOOGLE_CLIENT_ID', 'текст', '202840285430-htaq0qj6kt5hf1oou2l366i8fohkkvv5.apps.googleusercontent.com'],
         ['GOOGLE_CLIENT_SECRET', 'секрет', 'Google Cloud Console → Credentials'],
         ['BREVO_API_KEY', 'секрет', 'Brevo → SMTP &amp; API → API keys'],
         ['COINALYZE_API_KEY', 'секрет', 'coinalyze.net → API'],
         ['CMC_API_KEY', 'секрет, опційно', 'Не задано (використовується публічний endpoint)'],
         ['DEV_ECHO_LINK', 'текст, лише локально', 'Показувати посилання входу без відправки листа']],
        [48, 30, 96])]

# ---------- 10. Безпека ----------
S += [P('10. Безпека й приватність', 'h1')]
S += UL([
    'Секрети лише в Cloudflare (тип «Secret»), ніколи в коді чи документах.',
    'Сесії: випадковий токен у cookie httpOnly + Secure, в базі — лише хеш; є перегляд і завершення сесій.',
    'Вхід через Google — OAuth з PKCE; magic link одноразовий, з обмеженням частоти за e-mail та IP.',
    'Заголовки: nosniff, Referrer-Policy, X-Frame-Options для адмінки, no-store для адмінки й auth.',
    'Вихідні тексти з бірж/DEX екрануються перед виводом (захист від XSS через назви токенів).',
    'Згода на cookies: GTM вантажиться лише після згоди; власна аналітика — без персональних даних для анонімів.',
    'GDPR: експорт і видалення акаунта з інтерфейсу.',
    'Відкрите питання: у Terms/Privacy бракує юридичної назви компанії та контакту — додати перед масштабуванням.'])

# ---------- 11. Як оновлювати ----------
S += [P('11. Як оновлювати цей документ', 'h1')]
S += UL([
    f'Джерело: {code("docs/build_docs.py")} (текст) і {code("docs/architecture.dot")} (діаграма) у репозиторії.',
    f'Після змін: {code("dot -Tpng -Gdpi=200 docs/architecture.dot -o docs/architecture.png")} і {code("python3 docs/build_docs.py")}.',
    'Підняти VERSION і UPDATED на початку скрипта, додати рядок у журнал змін.',
    'Або просто попросити Claude: «онови документацію» — він внесе зміни, перезбере PDF і надішле його.'])

S += [P('12. Журнал змін', 'h1'),
      T([['Версія', 'Дата', 'Що змінилось'],
         ['1.0', '07.12.2026', 'Перша версія: огляд, технології, архітектура, API, сервіси, D1, деплой, доступи, безпека. '
          'Стан на релізі 20261208c (RSI з MA і градієнтом, Hash Ribbons, резервні джерела Bybit/OKX/CoinPaprika).']],
        [18, 24, 132])]

doc.multiBuild(S)
print('OK', OUT)
