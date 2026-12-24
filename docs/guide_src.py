# Генератор /guide.html (Інструкція). Запуск: python3 docs/guide_src.py
# Кожен розділ: (anchor, EN title, UK title, EN html, UK html). Підрозділи — <h3 id="...">.
S = []
def sec(a, te, tu, he, hu): S.append((a, te, tu, he, hu))

sec('start', 'Getting started', 'Початок роботи', '''
<p>TCKR is a free multi-exchange crypto charting terminal. Prices come straight from exchanges (Binance, Bybit, OKX and more) and DEX pools; nothing to install, it works in any browser and as an app.</p>
<h3 id="start-screen">Screen layout</h3>
<ul>
<li><b>Top bar</b> — symbol, Spot/Futures, data source, timeframes, lower panel (RSI, MACD…), Panel, language, theme and account.</li>
<li><b>Left toolbar</b> — drawing tools, magnet, lock/hide drawings, undo/redo, alerts, eraser.</li>
<li><b>Chart</b> — candles with indicators; info bar on top shows the price on each exchange.</li>
<li><b>Right panel</b> — tabs Indicators, Coins, Liquidations, OB (order book). Hide or show it with <b>Panel</b>.</li>
</ul>
<h3 id="start-save">Saving your work</h3>
<p>Layout, charts, drawings, alerts, favorites, theme and language are saved in your browser automatically. Sign in with Google to sync them across devices.</p>
''', '''
<p>TCKR — безкоштовний мультибіржовий криптотермінал. Ціни йдуть напряму з бірж (Binance, Bybit, OKX та інших) і DEX-пулів; нічого не треба встановлювати, працює в будь-якому браузері і як застосунок.</p>
<h3 id="start-screen">Будова екрана</h3>
<ul>
<li><b>Верхня панель</b> — монета, Spot/Futures, джерело даних, таймфрейми, нижня панель (RSI, MACD…), Panel, мова, тема й акаунт.</li>
<li><b>Ліва панель</b> — інструменти малювання, магніт, блокування/приховування малюнків, скасування/повтор, алерти, гумка.</li>
<li><b>Графік</b> — свічки з індикаторами; рядок зверху показує ціну на кожній біржі.</li>
<li><b>Права панель</b> — вкладки Indicators, Coins, Liquidations, OB (стакан). Ховається й показується кнопкою <b>Panel</b>.</li>
</ul>
<h3 id="start-save">Збереження</h3>
<p>Розкладка, графіки, малюнки, алерти, обране, тема й мова зберігаються в браузері автоматично. Увійди через Google, щоб синхронізувати їх між пристроями.</p>
''')

sec('symbols', 'Symbols and markets', 'Монети й ринки', '''
<h3 id="sym-search">Choosing a coin</h3>
<p>Click the symbol button (e.g. <b>BTCUSDT</b>) and type a ticker — BTC, SOL, PEPE. The search covers USDT and other quote pairs, indices and DEX tokens (by ticker or contract address).</p>
<h3 id="sym-market">Spot, Futures, Indices, DEX</h3>
<ul>
<li><b>Spot</b> — spot market.</li>
<li><b>Futures</b> — perpetual USDT futures. Needed for funding rate and liquidations.</li>
<li><b>Indices</b> — market-wide indicators (see <a href="#indices">Indices</a>).</li>
<li><b>DEX</b> — on-chain pools on Solana, Ethereum, Base, Arbitrum and BSC.</li>
</ul>
''', '''
<h3 id="sym-search">Вибір монети</h3>
<p>Натисни кнопку монети (наприклад <b>BTCUSDT</b>) і введи тікер — BTC, SOL, PEPE. Пошук охоплює пари до USDT та інших валют, індекси й DEX-токени (за тікером або адресою контракту).</p>
<h3 id="sym-market">Spot, Futures, індекси, DEX</h3>
<ul>
<li><b>Spot</b> — спотовий ринок.</li>
<li><b>Futures</b> — безстрокові USDT-ф'ючерси. Потрібні для фандингу й ліквідацій.</li>
<li><b>Indices</b> — індекси всього ринку (див. <a href="#indices">Індекси</a>).</li>
<li><b>DEX</b> — ончейн-пули в Solana, Ethereum, Base, Arbitrum і BSC.</li>
</ul>
''')

sec('sources', 'Data sources and exchanges', 'Джерела даних і біржі', '''
<p>The source buttons next to the market switch choose where candles and volume come from.</p>
<ul>
<li><b>All</b> — Binance candles, volume summed across Binance, Bybit and OKX.</li>
<li><b>Binance / Bybit / OKX</b> — candles and volume of one exchange only.</li>
<li><b>More</b> — Bitget, MEXC, BingX, WhiteBIT, WEEX, Upbit, Kraken, Coinbase. Upbit, Kraken and Coinbase are spot only.</li>
<li><b>DEX</b> — the most liquid on-chain pool for the coin. The <b>DEX</b> checkbox adds the DEX price line, spread and DEX volume to a CEX chart.</li>
</ul>
<h3 id="src-info">Info bar</h3>
<p>The line above the chart shows the current price on each exchange and the total 24h CEX volume, so you can spot price gaps between exchanges. On narrow screens it scrolls sideways.</p>
<h3 id="src-backup">Backup sources</h3>
<p>If Binance is overloaded or unavailable, the terminal switches to Bybit, then OKX automatically; if live streams drop, it falls back to polling. Indices fall back to CoinPaprika. A short notice appears when a backup is in use.</p>
''', '''
<p>Кнопки джерела поруч із перемикачем ринку визначають, звідки беруться свічки й об'єм.</p>
<ul>
<li><b>All</b> — свічки Binance, об'єм сумарно з Binance, Bybit і OKX.</li>
<li><b>Binance / Bybit / OKX</b> — свічки й об'єм лише однієї біржі.</li>
<li><b>More</b> — Bitget, MEXC, BingX, WhiteBIT, WEEX, Upbit, Kraken, Coinbase. Upbit, Kraken і Coinbase — лише спот.</li>
<li><b>DEX</b> — найліквідніший ончейн-пул монети. Чекбокс <b>DEX</b> додає на CEX-графік лінію ціни DEX, спред і об'єм DEX.</li>
</ul>
<h3 id="src-info">Інфорядок</h3>
<p>Рядок над графіком показує поточну ціну на кожній біржі й загальний 24-годинний об'єм CEX — видно розбіжності цін між біржами. На вузьких екранах він гортається вбік.</p>
<h3 id="src-backup">Резервні джерела</h3>
<p>Якщо Binance перевантажений чи недоступний, термінал сам перемикається на Bybit, потім OKX; якщо падають живі потоки — переходить на періодичне опитування. Індекси мають резерв CoinPaprika. Коли працює резерв, з'являється коротке повідомлення.</p>
''')

sec('timeframes', 'Timeframes', 'Таймфрейми', '''
<p>Quick buttons (5m, 15m, 1h, 4h, 1D, 1Y…) switch the timeframe; the arrow opens the full list: minutes, hours, and days, weeks, months, years.</p>
<ul>
<li><b>Custom timeframes</b> — add any interval from 1 to 999 minutes, hours or days (up to 30 days), e.g. 45m or 2D. Non-standard intervals are built from smaller exchange candles.</li>
<li><b>Quick bar</b> — star a timeframe to pin it to the top bar.</li>
<li><b>1Y</b> — calendar-year candles built from 12 monthly candles.</li>
<li><b>Candle countdown</b> — the price label on the right shows the last price and the time until the current candle closes.</li>
</ul>
<p>Daily and longer candles open at 00:00 UTC, like on exchanges and TradingView. The clock in the bottom right lets you pick the time zone for intraday labels.</p>
''', '''
<p>Швидкі кнопки (5m, 15m, 1h, 4h, 1D, 1Y…) перемикають таймфрейм; стрілка відкриває повний список: хвилини, години та дні, тижні, місяці, роки.</p>
<ul>
<li><b>Власні таймфрейми</b> — додай будь-який інтервал від 1 до 999 хвилин, годин чи днів (до 30 днів), наприклад 45m або 2D. Нестандартні інтервали збираються з менших свічок біржі.</li>
<li><b>Швидка панель</b> — зірочка закріплює таймфрейм у верхній панелі.</li>
<li><b>1Y</b> — свічки за календарний рік, зібрані з 12 місячних.</li>
<li><b>Відлік до закриття свічки</b> — мітка ціни праворуч показує останню ціну й час до закриття поточної свічки.</li>
</ul>
<p>Денні й довші свічки відкриваються о 00:00 UTC, як на біржах і в TradingView. Годинник унизу праворуч дозволяє вибрати часовий пояс для внутрішньоденних міток.</p>
''')

sec('chart', 'Working with the chart', 'Робота з графіком', '''
<ul>
<li><b>Scroll and zoom</b> — drag to move, mouse wheel or pinch to zoom, drag the price scale to stretch vertically.</li>
<li><b>A / L</b> — buttons under the price scale: auto scale and logarithmic scale.</li>
<li><b>Crosshair</b> — one vertical line runs through the chart and all lower panels; the horizontal line and price label appear only in the panel under the cursor.</li>
<li><b>Quick “+”</b> — a “+” follows the cursor at the right edge of the chart; click it to place a horizontal level at that price.</li>
<li><b>Legend</b> — open, high, low, close and change of the candle under the cursor; volume source.</li>
</ul>
<h3 id="chart-layout">Layouts: several charts</h3>
<p>Indicators → <b>Layout / Grid</b>: 1, 2, 4 (2×2), 8 (4×2) or 16 (4×4) charts. Click a chart to make it active; the symbol, timeframe and indicators apply to the active chart. Crosshair and dates are synced across charts.</p>
''', '''
<ul>
<li><b>Прокрутка й масштаб</b> — тягни мишкою, коліщатко або щипок пальцями — масштаб, тягни шкалу ціни — розтягування по вертикалі.</li>
<li><b>A / L</b> — кнопки під шкалою ціни: автомасштаб і логарифмічна шкала.</li>
<li><b>Перехрестя</b> — одна вертикальна лінія проходить через графік і всі нижні панелі; горизонтальна лінія й мітка ціни — лише в панелі під курсором.</li>
<li><b>Швидкий «+»</b> — «+» рухається за курсором біля правого краю графіка; клік ставить горизонтальний рівень на цій ціні.</li>
<li><b>Легенда</b> — відкриття, максимум, мінімум, закриття й зміна свічки під курсором; джерело об'єму.</li>
</ul>
<h3 id="chart-layout">Розкладки: кілька графіків</h3>
<p>Indicators → <b>Layout / Grid</b>: 1, 2, 4 (2×2), 8 (4×2) або 16 (4×4) графіків. Клік робить графік активним; монета, таймфрейм та індикатори застосовуються до активного графіка. Перехрестя й дати синхронізовані між графіками.</p>
''')

sec('drawing', 'Drawing tools', 'Інструменти малювання', '''
<p>The left toolbar holds the tools; groups with a small corner arrow open more options.</p>
<ul>
<li><b>Lines</b> — trend line, ray, info line, horizontal level, horizontal ray, vertical line, cross line, parallel channel, regression channel, disjoint channel.</li>
<li><b>Shapes</b> — brush, highlighter, arrows (marker, line, up, down), rectangle, rotated rectangle, path, circle, ellipse, polygon, triangle, arc, curves.</li>
<li><b>Fibonacci</b> — retracement levels.</li>
<li><b>Range profile</b> — volume profile for a selected time range.</li>
<li><b>Ruler</b> — measures price change, % and bars between two points (or hold Shift).</li>
<li><b>Magnet</b> — snaps points to the nearest candle high or low.</li>
<li><b>Lock / hide</b> — lock drawings against accidental moves or hide them all.</li>
<li><b>Eraser</b> — removes drawings; a selected drawing can also be cloned or deleted from its toolbar.</li>
</ul>
''', '''
<p>Інструменти — на лівій панелі; групи з маленькою стрілкою в куті відкривають більше варіантів.</p>
<ul>
<li><b>Лінії</b> — трендова лінія, промінь, інфолінія, горизонтальний рівень, горизонтальний промінь, вертикальна лінія, перехрестя, паралельний канал, канал регресії, розірваний канал.</li>
<li><b>Фігури</b> — пензель, маркер-виділювач, стрілки (позначка, лінія, вгору, вниз), прямокутник, повернутий прямокутник, шлях, коло, еліпс, багатокутник, трикутник, дуга, криві.</li>
<li><b>Фібоначчі</b> — рівні корекції.</li>
<li><b>Профіль діапазону</b> — профіль об'єму за вибраний проміжок часу.</li>
<li><b>Лінійка</b> — вимірює зміну ціни, % і кількість свічок між двома точками (або затисни Shift).</li>
<li><b>Магніт</b> — прив'язує точки до найближчого максимуму чи мінімуму свічки.</li>
<li><b>Замок / приховати</b> — блокує малюнки від випадкового зсуву або ховає всі.</li>
<li><b>Гумка</b> — видаляє малюнки; вибраний малюнок можна також клонувати чи видалити з його панельки.</li>
</ul>
''')

sec('indicators', 'Indicators', 'Індикатори', '''
<p>Indicators tab on the right. Groups fold and unfold with a click on their title; numbers next to an indicator are its settings.</p>
<h3 id="ind-trend">Trend</h3>
<ul>
<li><b>EMA</b> — exponential moving averages, several periods separated by commas (default 21, 50).</li>
<li><b>MA</b> — simple moving average (default 200).</li>
<li><b>Supertrend</b> — ATR-based trend line; settings: period and multiplier.</li>
<li><b>Ichimoku</b> — Ichimoku cloud.</li>
</ul>
<h3 id="ind-volat">Volatility</h3>
<ul>
<li><b>Bollinger</b> — bands at N standard deviations around a moving average.</li>
<li><b>Keltner</b> — channel at N ATR around an EMA.</li>
</ul>
<h3 id="ind-volume">Volume</h3>
<ul>
<li><b>Volume</b> — volume bars at the bottom of the chart.</li>
<li><b>VWAP (daily)</b> — volume-weighted average price, reset every day.</li>
<li><b>Visible range volume profile</b> — volume by price for what is on screen; the number is the row count.</li>
</ul>
<h3 id="ind-liq">Liquidity</h3>
<ul>
<li><b>Spot vs futures (order book) on chart</b> — top bid/ask levels of spot and futures books drawn on the chart, with basis and totals.</li>
<li><b>DEX order book on chart</b> — order books of Hyperliquid and dYdX (violet).</li>
<li><b>Imbalances (FVG)</b> — fair value gaps.</li>
<li><b>Liquidations (estimate)</b> — heatmap of estimated liquidation levels for the leverages listed (default 10, 25, 50, 100).</li>
<li><b>Real liquidations (live)</b> — actual liquidations from Binance, Bybit and OKX drawn as bubbles while the page is open.</li>
<li><b>Order walls</b> — large book orders drawn as levels; the select sets the price step.</li>
</ul>
<h3 id="ind-deriv">Derivatives</h3>
<ul>
<li><b>Funding rate</b> — panel between the chart and the lower panel. Funding of Binance, Bybit and OKX weighted by open interest and normalised to 8h; green — longs pay shorts, red — shorts pay longs.</li>
</ul>
<h3 id="ind-chain">On-chain</h3>
<ul>
<li><b>Hash Ribbons (BTC)</b> — panel with 30- and 60-day hashrate averages. Shows miner capitulation, recovery and buy signals.</li>
</ul>
<h3 id="ind-lower">Lower panel</h3>
<p>The selector in the top bar (“No panel”) adds RSI, MACD, Stoch RSI, ATR or OBV under the chart. RSI has a moving average and a gradient fill beyond 70/30. The panel height is resizable.</p>
''', '''
<p>Вкладка Indicators праворуч. Групи згортаються й розгортаються кліком по назві; числа поруч з індикатором — його налаштування.</p>
<h3 id="ind-trend">Тренд</h3>
<ul>
<li><b>EMA</b> — експоненційні ковзні середні, кілька періодів через кому (стандартно 21, 50).</li>
<li><b>MA</b> — проста ковзна середня (стандартно 200).</li>
<li><b>Supertrend</b> — трендова лінія на основі ATR; налаштування: період і множник.</li>
<li><b>Ichimoku</b> — хмара Ішимоку.</li>
</ul>
<h3 id="ind-volat">Волатильність</h3>
<ul>
<li><b>Bollinger</b> — смуги на N стандартних відхилень навколо ковзної середньої.</li>
<li><b>Keltner</b> — канал на N ATR навколо EMA.</li>
</ul>
<h3 id="ind-volume">Об'єм</h3>
<ul>
<li><b>Volume</b> — стовпчики об'єму внизу графіка.</li>
<li><b>VWAP (daily)</b> — середньозважена за об'ємом ціна, скидається щодня.</li>
<li><b>Visible range volume profile</b> — об'єм за цінами для видимої частини графіка; число — кількість рядків.</li>
</ul>
<h3 id="ind-liq">Ліквідність</h3>
<ul>
<li><b>Spot vs futures (order book) on chart</b> — найбільші рівні купівлі/продажу спотового й ф'ючерсного стаканів на графіку, з базисом і сумами.</li>
<li><b>DEX order book on chart</b> — стакани Hyperliquid і dYdX (фіолетовим).</li>
<li><b>Imbalances (FVG)</b> — імбаланси, «дірки справедливої вартості».</li>
<li><b>Liquidations (estimate)</b> — теплова карта розрахункових рівнів ліквідацій для вказаних плечей (стандартно 10, 25, 50, 100).</li>
<li><b>Real liquidations (live)</b> — справжні ліквідації з Binance, Bybit і OKX бульбашками, поки сторінка відкрита.</li>
<li><b>Order walls</b> — великі заявки стакана рівнями на графіку; список задає крок ціни.</li>
</ul>
<h3 id="ind-deriv">Деривативи</h3>
<ul>
<li><b>Funding rate</b> — панель між графіком і нижньою панеллю. Фандинг Binance, Bybit і OKX, зважений за відкритим інтересом і приведений до 8 годин; зелений — лонги платять шортам, червоний — шорти лонгам.</li>
</ul>
<h3 id="ind-chain">Ончейн</h3>
<ul>
<li><b>Hash Ribbons (BTC)</b> — панель із 30- і 60-денними середніми хешрейту. Показує капітуляцію майнерів, відновлення й сигнали на купівлю.</li>
</ul>
<h3 id="ind-lower">Нижня панель</h3>
<p>Список у верхній панелі («No panel») додає під графік RSI, MACD, Stoch RSI, ATR або OBV. RSI має ковзну середню й градієнт за межами 70/30. Висоту панелі можна змінювати.</p>
''')

sec('indices', 'Market indices', 'Індекси ринку', '''
<p>Switch the market to <b>Indices</b> to chart:</p>
<ul>
<li><b>TOTAL</b>, <b>TOTAL2</b>, <b>TOTAL3</b> — total crypto market cap; without BTC; without BTC and ETH.</li>
<li><b>OTHERS</b> — market cap outside the top 10.</li>
<li><b>BTC.D</b>, <b>ETH.D</b>, <b>USDT.D</b>, <b>OTHERS.D</b> — dominance in %.</li>
<li><b>DXY</b> — US dollar index.</li>
</ul>
<p>Indices are built from the top-100 coins (supply × prices); the latest value matches CoinGecko.</p>
''', '''
<p>Перемкни ринок на <b>Indices</b>, щоб побачити:</p>
<ul>
<li><b>TOTAL</b>, <b>TOTAL2</b>, <b>TOTAL3</b> — капіталізація всього крипторинку; без BTC; без BTC і ETH.</li>
<li><b>OTHERS</b> — капіталізація поза топ-10.</li>
<li><b>BTC.D</b>, <b>ETH.D</b>, <b>USDT.D</b>, <b>OTHERS.D</b> — домінація у %.</li>
<li><b>DXY</b> — індекс долара США.</li>
</ul>
<p>Індекси будуються з топ-100 монет (пропозиція × ціни); останнє значення збігається з CoinGecko.</p>
''')

sec('coins', 'Coins tab: watchlist', 'Вкладка Coins: список монет', '''
<ul>
<li><b>Watchlist</b> — your own list of coins; add with “+”. In the symbol search, <b>All</b> and <b>Favorites</b> show all pairs or starred ones.</li>
<li>Columns: symbol, last price, change and change % (daily change counted from 00:00 UTC). Click a column to sort.</li>
<li><b>Groups</b> — create, rename, collapse and delete groups; drag ⋮⋮ to reorder coins.</li>
<li>One click or tap opens the coin on the active chart.</li>
</ul>
<h3 id="coins-fng">Fear &amp; Greed Index</h3>
<p>At the bottom of the panel: today’s crypto Fear &amp; Greed value, yesterday, week and month ago, and the last 30 days.</p>
''', '''
<ul>
<li><b>Watchlist</b> — власний список монет; додавай кнопкою «+». У пошуку монети <b>All</b> і <b>Favorites</b> показують усі пари чи пари із зірочкою.</li>
<li>Колонки: монета, остання ціна, зміна й зміна у % (денна зміна від 00:00 UTC). Клік по колонці — сортування.</li>
<li><b>Групи</b> — створюй, перейменовуй, згортай і видаляй групи; тягни ⋮⋮, щоб змінити порядок.</li>
<li>Один клік чи тап відкриває монету на активному графіку.</li>
</ul>
<h3 id="coins-fng">Індекс страху й жадібності</h3>
<p>Унизу панелі: сьогоднішнє значення крипто-індексу Fear &amp; Greed, учора, тиждень і місяць тому, і останні 30 днів.</p>
''')

sec('liquidations', 'Liquidations tab', 'Вкладка Liquidations', '''
<ul>
<li><b>Total liquidations</b> — longs and shorts liquidated over rolling windows (1h, 4h, 12h, 24h) for top coins on major CEX and Hyperliquid. Coverage is partial, so totals are lower than aggregators that see every exchange.</li>
<li><b>Live feed</b> — each liquidation from Binance Futures, Bybit and OKX as it happens: time, exchange, coin, side, size and price. Filter by minimum size and by all coins or the active chart’s coin. Totals cover the time the tab has been open.</li>
</ul>
''', '''
<ul>
<li><b>Total liquidations</b> — ліквідовані лонги й шорти за ковзні періоди (1h, 4h, 12h, 24h) по топ-монетах на великих CEX і Hyperliquid. Покриття часткове, тож суми нижчі, ніж в агрегаторів, що бачать усі біржі.</li>
<li><b>Жива стрічка</b> — кожна ліквідація з Binance Futures, Bybit і OKX у момент події: час, біржа, монета, бік, розмір і ціна. Фільтр за мінімальним розміром і за всіма монетами чи монетою активного графіка. Суми рахуються з моменту відкриття вкладки.</li>
</ul>
''')

sec('orderbook', 'OB tab: order book', 'Вкладка OB: стакан', '''
<ul>
<li>Aggregated order book of Binance, Bybit and OKX, refreshed every 2 seconds. Switch between Spot and Futures books.</li>
<li><b>Step</b> — groups price levels (×1 … ×100).</li>
<li><b>Bid/Ask ratio</b> — buy vs sell pressure within ±2% of the mid price.</li>
<li><b>Walls</b> — orders 4× above the median, from $100K, within ±5%; drawn on the active chart.</li>
<li><b>Largest orders</b> — top 5 above and below the price within ±20% of the deep book; the strip can be collapsed.</li>
<li><b>Live / pause</b> — freeze the book to study it.</li>
</ul>
''', '''
<ul>
<li>Зведений стакан Binance, Bybit і OKX, оновлюється кожні 2 секунди. Перемикач між спотовим і ф'ючерсним стаканом.</li>
<li><b>Step</b> — групує рівні ціни (×1 … ×100).</li>
<li><b>Bid/Ask ratio</b> — співвідношення купівлі й продажу в межах ±2% від середньої ціни.</li>
<li><b>Walls</b> — заявки в 4 рази більші за медіану, від $100K, в межах ±5%; малюються на активному графіку.</li>
<li><b>Largest orders</b> — топ-5 вище й нижче ціни в межах ±20% глибокого стакана; смугу можна згорнути.</li>
<li><b>Live / пауза</b> — заморозити стакан, щоб його роздивитися.</li>
</ul>
''')

sec('alerts', 'Alerts', 'Алерти', '''
<ul>
<li><b>Price crosses</b>, <b>RSI above</b>, <b>RSI below</b> — set from the Alerts popover on the left toolbar.</li>
<li><b>Line alert</b> — the Alert tool places an alert line on the chart; drag it to change the price.</li>
<li>Alerts are checked while the page is open and the coin is on one of the charts with the same market. RSI alerts use that chart’s timeframe.</li>
</ul>
''', '''
<ul>
<li><b>Price crosses</b>, <b>RSI above</b>, <b>RSI below</b> — задаються у вікні Alerts на лівій панелі.</li>
<li><b>Алерт-лінія</b> — інструмент Alert ставить лінію алерту на графік; тягни її, щоб змінити ціну.</li>
<li>Алерти перевіряються, поки сторінка відкрита й монета є на одному з графіків із тим самим ринком. RSI-алерти беруть таймфрейм цього графіка.</li>
</ul>
''')

sec('keys', 'Keyboard shortcuts', 'Гарячі клавіші', '''
<table>
<tr><td><kbd>H</kbd></td><td>Horizontal level at the cursor</td></tr>
<tr><td><kbd>J</kbd></td><td>Horizontal ray</td></tr>
<tr><td><kbd>V</kbd></td><td>Vertical line</td></tr>
<tr><td><kbd>C</kbd></td><td>Cross line</td></tr>
<tr><td><kbd>T</kbd></td><td>Trend line</td></tr>
<tr><td><kbd>F</kbd></td><td>Fibonacci</td></tr>
<tr><td><kbd>Shift</kbd>+<kbd>R</kbd></td><td>Rectangle</td></tr>
<tr><td><kbd>A</kbd></td><td>Quick alert for the chart’s coin</td></tr>
<tr><td><kbd>Shift</kbd> (hold)</td><td>Quick ruler</td></tr>
<tr><td><kbd>Ctrl/Cmd</kbd>+<kbd>Z</kbd> / <kbd>Ctrl/Cmd</kbd>+<kbd>Y</kbd></td><td>Undo / redo</td></tr>
<tr><td><kbd>Enter</kbd> / <kbd>Esc</kbd></td><td>Finish a multi-point drawing / cancel, close menus</td></tr>
</table>
<p class="note">Shortcuts work when the cursor is over a chart and no text field is focused.</p>
''', '''
<table>
<tr><td><kbd>H</kbd></td><td>Горизонтальний рівень під курсором</td></tr>
<tr><td><kbd>J</kbd></td><td>Горизонтальний промінь</td></tr>
<tr><td><kbd>V</kbd></td><td>Вертикальна лінія</td></tr>
<tr><td><kbd>C</kbd></td><td>Перехрестя</td></tr>
<tr><td><kbd>T</kbd></td><td>Трендова лінія</td></tr>
<tr><td><kbd>F</kbd></td><td>Фібоначчі</td></tr>
<tr><td><kbd>Shift</kbd>+<kbd>R</kbd></td><td>Прямокутник</td></tr>
<tr><td><kbd>A</kbd></td><td>Швидкий алерт для монети графіка</td></tr>
<tr><td><kbd>Shift</kbd> (затиснути)</td><td>Швидка лінійка</td></tr>
<tr><td><kbd>Ctrl/Cmd</kbd>+<kbd>Z</kbd> / <kbd>Ctrl/Cmd</kbd>+<kbd>Y</kbd></td><td>Скасувати / повторити</td></tr>
<tr><td><kbd>Enter</kbd> / <kbd>Esc</kbd></td><td>Завершити багатоточковий малюнок / скасувати, закрити меню</td></tr>
</table>
<p class="note">Клавіші працюють, коли курсор над графіком і не активне текстове поле.</p>
''')

sec('account', 'Account, app and settings', 'Акаунт, застосунок і налаштування', '''
<ul>
<li><b>Sign in with Google</b> — syncs layout, drawings, alerts and lists between devices.</li>
<li><b>Account settings</b> — name, avatar and account management.</li>
<li><b>Install app</b> — installs TCKR as an app on desktop or phone (PWA), opens without the browser bar.</li>
<li><b>EN / UA</b> — interface language. <b>Moon / sun</b> — dark or light theme.</li>
<li><b>Mobile</b> — the same terminal on phones: timeframe menu, panel as a sheet, one tap to open a coin.</li>
</ul>
''', '''
<ul>
<li><b>Вхід через Google</b> — синхронізує розкладку, малюнки, алерти й списки між пристроями.</li>
<li><b>Account settings</b> — ім'я, аватар і керування акаунтом.</li>
<li><b>Install app</b> — встановлює TCKR як застосунок на комп'ютер чи телефон (PWA), відкривається без рядка браузера.</li>
<li><b>EN / UA</b> — мова інтерфейсу. <b>Місяць / сонце</b> — темна чи світла тема.</li>
<li><b>Мобільна версія</b> — той самий термінал на телефоні: меню таймфреймів, панель знизу, монета відкривається одним тапом.</li>
</ul>
''')

CSS = '''
:root{--bg:#fff;--ink:#111;--mute:#71717A;--line:#E4E4E7;--soft:#F4F4F5}
:root[data-theme=dark]{--bg:#111;--ink:#F4F4F5;--mute:#A1A1AA;--line:#27272A;--soft:#18181B}
*{box-sizing:border-box;border-radius:0}html{scroll-behavior:smooth;scroll-padding-top:72px}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.65 Inter,system-ui,sans-serif}
header{position:sticky;top:0;z-index:7;background:var(--bg);display:flex;align-items:center;gap:10px;padding:12px 24px;border-bottom:1px solid var(--line)}
header>a{color:inherit;text-decoration:none;font-weight:700;letter-spacing:.04em;display:flex;gap:8px;align-items:center}
header .t{color:var(--mute);font-weight:500}
.hn{margin-left:auto;display:flex;gap:4px}.hn a,.hn button{font:500 14px Inter,system-ui,sans-serif;color:inherit;background:none;padding:4px 8px;border:1px solid var(--line);text-decoration:none;cursor:pointer}.hn a.on{background:var(--ink);color:var(--bg)}
#mnav{display:none}
.wrap{display:grid;grid-template-columns:260px minmax(0,1fr);max-width:1180px;margin:0 auto}
aside{position:sticky;top:57px;align-self:start;height:calc(100vh - 57px);overflow:auto;border-right:1px solid var(--line);padding:20px 12px 40px 24px;font-size:14px}
aside ol{list-style:none;margin:0;padding:0}aside li a{display:block;padding:5px 10px;color:var(--mute);text-decoration:none;border-left:2px solid transparent}
aside li a:hover{color:var(--ink)}aside li a.on{color:var(--ink);border-left-color:var(--ink);font-weight:600}
aside ol ol a{padding-left:22px;font-size:13px}
main{padding:32px 40px 80px;max-width:820px}
h1{font-size:32px;line-height:1.2;margin:0 0 6px}h2{font-size:24px;margin:44px 0 10px;padding-top:4px;border-top:1px solid var(--line);padding-top:28px}h3{font-size:17px;margin:24px 0 6px}
h2:first-of-type{border-top:0;padding-top:0}
a{color:inherit}ul{padding-left:20px}li{margin:4px 0}.note{color:var(--mute);font-size:14px}
table{border-collapse:collapse;width:100%;font-size:15px}td{border-bottom:1px solid var(--line);padding:7px 10px 7px 0;vertical-align:top}td:first-child{white-space:nowrap;width:210px;padding-right:20px}
kbd{font:600 12px Inter,system-ui,sans-serif;border:1px solid var(--line);background:var(--soft);padding:1px 6px}
@media(max-width:860px){.wrap{display:block}aside{position:fixed;top:57px;left:0;bottom:0;width:280px;height:auto;background:var(--bg);z-index:6;transform:translateX(-100%);transition:transform .2s}aside.open{transform:none;box-shadow:0 0 0 100vmax rgba(0,0,0,.35)}
#mnav{display:inline-block}main{padding:24px 18px 64px}h1{font-size:26px}}
'''

def nav(lang):
    out = ['<ol>']
    import re
    for a, te, tu, he, hu in S:
        h = he if lang == 'en' else hu
        out.append(f'<li><a href="#{a}">{te if lang=="en" else tu}</a>')
        subs = re.findall(r'<h3 id="([^"]+)">(.*?)</h3>', h)
        if subs:
            out.append('<ol>' + ''.join(f'<li><a href="#{i}">{t}</a></li>' for i, t in subs) + '</ol>')
        out.append('</li>')
    out.append('</ol>')
    return ''.join(out)

def body(lang):
    o = []
    for a, te, tu, he, hu in S:
        o.append(f'<h2 id="{a}">{te if lang=="en" else tu}</h2>' + (he if lang == 'en' else hu))
    return ''.join(o)

html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Guide — TCKR</title>
<meta name="description" content="How to use tckr.trade: charts, data sources, timeframes, drawing tools, indicators, indices, liquidations, order book, alerts and shortcuts.">
<link rel="canonical" href="https://tckr.trade/guide">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/fonts/inter.css">
<script>(function(){{var th;try{{th=(JSON.parse(localStorage.getItem('myterm1')||'{{}}')||{{}}).theme}}catch(e){{}}if(!th)th=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=th}})();</script>
<style>{CSS}</style>
</head>
<body>
<header><button id="mnav" class="hn" type="button" aria-label="Menu" style="margin:0;border:1px solid var(--line);background:none;color:inherit;font-size:18px;padding:2px 10px;cursor:pointer">☰</button><a href="/"><img src="/logo.svg" width="24" height="24" alt="">TCKR</a><span class="t" data-en="Guide" data-uk="Інструкція">Guide</span><nav class="hn"><a href="#" data-l="en">EN</a><a href="#" data-l="uk">UA</a></nav></header>
<div class="wrap">
<aside id="side"><div lang="en" class="L">{nav('en')}</div><div lang="uk" class="L">{nav('uk')}</div></aside>
<main>
<article lang="en" class="L"><h1>TCKR guide</h1><p class="note">Main features, indicators and tools of tckr.trade.</p>{body('en')}</article>
<article lang="uk" class="L"><h1>Інструкція TCKR</h1><p class="note">Основні функції, індикатори й інструменти tckr.trade.</p>{body('uk')}</article>
</main>
</div>
<script>
(function(){{
var st={{}};try{{st=JSON.parse(localStorage.getItem('myterm1')||'{{}}')||{{}}}}catch(e){{}}
var q=new URLSearchParams(location.search).get('lang');
var l=q||(function(){{try{{return localStorage.getItem('tckr_lang')}}catch(e){{return null}}}})()||((navigator.language||'').slice(0,2)==='uk'?'uk':'en');
if(l==='ua')l='uk';if(l!=='uk')l='en';
var side=document.getElementById('side');
function set(x){{l=x;document.documentElement.lang=x;document.querySelectorAll('.L').forEach(function(e){{e.hidden=e.lang!==x}});
 document.querySelectorAll('.hn a[data-l]').forEach(function(a){{a.classList.toggle('on',a.dataset.l===x)}});
 var t=document.querySelector('header .t');t.textContent=t.dataset[x];document.title=(x==='uk'?'Інструкція':'Guide')+' — TCKR';spy()}}
document.querySelectorAll('.hn a[data-l]').forEach(function(a){{a.onclick=function(e){{e.preventDefault();set(a.dataset.l)}}}});
document.getElementById('mnav').onclick=function(e){{e.stopPropagation();side.classList.toggle('open')}};
document.addEventListener('click',function(e){{if(side.classList.contains('open')&&!side.contains(e.target))side.classList.remove('open')}});
side.addEventListener('click',function(e){{var a=e.target.closest('a');if(!a)return;e.preventDefault();var id=a.getAttribute('href').slice(1);var el=document.querySelector('article:not([hidden]) [id="'+id+'"]');if(el){{el.scrollIntoView();history.replaceState(null,'','#'+id)}}side.classList.remove('open')}});
function spy(){{var hs=[].slice.call(document.querySelectorAll('article:not([hidden]) h2,article:not([hidden]) h3')),cur=null;
 for(var i=0;i<hs.length;i++){{if(hs[i].getBoundingClientRect().top<120)cur=hs[i].id;else break}}
 if(!cur&&hs[0])cur=hs[0].id;
 document.querySelectorAll('aside .L:not([hidden]) a').forEach(function(a){{a.classList.toggle('on',a.getAttribute('href')==='#'+cur)}});
 var on=document.querySelector('aside .L:not([hidden]) a.on');if(on){{var r=on.getBoundingClientRect(),sr=side.getBoundingClientRect();if(r.top<sr.top+20||r.bottom>sr.bottom-20)side.scrollTop+=r.top-sr.top-sr.height/3}}}}
addEventListener('scroll',spy,{{passive:true}});
set(l);
if(location.hash.length>1){{var el=document.querySelector('article:not([hidden]) [id="'+decodeURIComponent(location.hash.slice(1))+'"]');el&&setTimeout(function(){{el.scrollIntoView({{behavior:'instant'}})}},50)}}
}})();
</script>
</body>
</html>
'''
open(__file__.rsplit('/docs/', 1)[0] + '/guide.html', 'w').write(html)
print('ok', len(html))
