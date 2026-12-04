# ShadeRoutes 0.6.1 · Маршруты по тени

Распакуй ZIP и установи APK поверх 0.6.0. Подпись прежняя. Старые участки остаются на телефоне.

## 0.6.1: отклик GL и освещение домов

- Исправление по тесту Honor: отдаление в 0.6 GL заставляло заново проецировать много теней. В GL 0.6.1 геометрия теней считается при смене времени, а не при каждом движении камеры. На дальнем масштабе слой скрывается; при приближении появляется плавно.
- На GL тени зданий и деревьев лежат под непрозрачными контурами и объёмами. В Canvas освещённость фасадов меняется по направлению солнца, а не по углу камеры. Смещение наземной тени проверяется отдельно от освещения фасада; полноценное взаимное затенение стен и тени склонов остаются отдельной задачей.
- В обоих APK иконка J701 с мини-Евой и точная анимация одобренного портрета в подсказках и «О приложении». Портрет останавливается, когда его не видно.
- Приёмка на Honor: один и тот же квартал в 2D/3D утром и вечером, проверить движение тени, целые крыши и дальний зум; не считать тест Chromium замером телефона.

## A/B: Canvas и MapLibre GL

Обе сборки 0.6 имеют одинаковые управление временем, офлайн-демо, маршруты, GPS и подсказки. Обычная 0.6 обновляет существующую 0.5. «Маршруты по тени GL» имеют другой пакет и ключ и ставятся рядом. Карты, настройки и сохранённые маршруты у двух Android-приложений раздельные: для сравнения используй одинаковые встроенные демо или импортируй одну и ту же карту в обе сборки.

Вариант GL использует локально упакованный MapLibre GL JS 5.24.1. У него WebGL рисует карту, дороги, объёмные здания и рельеф демо; поверх применяется общий слой вычисленных теней, маршрута, подписей и маркеров. Внешние карты не подгружаются. Если WebGL не заработал, приложение переключается на Canvas и прямо помечает это на карте. При A/B проверь, что видно «MapLibre GL», а не сообщение о резервном режиме.

На Honor сравнить одну сцену в Некрасовке и Рицу, одинаковые масштаб, режим и время: приблизить, повернуть, наклонить, затем прокрутить время. Повторить на обоих экранах, посмотреть на задержку жестов и тепловую нагрузку. Только после измерений выбирать основной рендер; визуально красивые тени и точность расчёта здесь разные задачи.

## Новое в 0.5

- Потяни ручку посередине панели вверх или вниз. В компактном режиме карта занимает почти весь экран; настройки и время остаются в раскрываемой панели. Нажатие «Район» открывает нужные настройки.
- Переключись в 2D и приблизь Некрасовку. У зданий более контрастные заливки и контуры, чтобы отличить их от теней; на самом дальнем масштабе оставлена только заливка.
- Нажми «Моё местоположение», чтобы включить GPS и следование. Сдвинь карту рукой: камера перестанет следовать, значок продолжит обновляться. Кнопка возвращает к себе. В «Камера и координаты» выбирается стрелка, человек, машина, велосипед, моноколесо, ракета или Ева. Для настоящего офлайн GPS при запросе нужно разрешить точное местоположение. Когда приложение свёрнуто, оно не продолжает следить.
- Ева появляется под рукой при первом запуске, ночью по выбранному времени или после расчёта маршрута. Подсказки не показываются поверх активного следования, их можно закрыть или отключить в «О приложении». Там же живёт чиби-пасхалка.

## Что попробовать

1. На встроенной карте выбери «А → Б», отметь старт и финиш. Кнопкой «+ точка» добавь две остановки. Старт — ромб, финиш — квадрат, остановки — круглые номера; синяя точка с кругом точности — GPS. Стрелка вверх в списке меняет порядок остановок.
2. В авиарежиме сравни доступные маршруты: «Быстрее», «Тенистее», «Компромисс». Варианты, почти не отличающиеся друг от друга, не дублируются. Солнце считается по ожидаемому времени прибытия к отрезку, показывается максимальное время подряд на солнце.
3. Скачай или импортируй соседний участок. Пока данные скачиваются и готовятся, можно пользоваться текущей картой. Дождись готовности, затем открой сохранённый район без сети и попробуй маршрут через границу. Несколько ближайших соприкасающихся участков подхватываются вместе; разрыв не подменяется доступной дорогой. Если Android выгрузил приложение посреди скачивания, используй «Район → Продолжить»: незакончанный сетевой запрос может начаться заново.
4. В 3D сравни частные дома и многоэтажки, рядом с Пехоркой проверь воду и тропы. Подробность меняется по масштабу; точная форма крыши строится только при достаточных данных. Выключение крон сохраняет доступ к паркам и лесам как к типам местности.

Горные демо Рицы и Машука показывают рельеф, но пока не оценивают тени гор. Подгрузка рельефа на произвольных участках, оценка фасадов и ведение по маршруту остаются в дорожной карте. На неизвестных участках тень не угадывается.

Данные карты: © OpenStreetMap contributors, ODbL, https://www.openstreetmap.org/copyright
Рельеф: Mapzen Terrain Tiles, USGS и другие источники, https://registry.opendata.aws/terrain-tiles/

## Сборка и проверки

JDK 17+, Android SDK platform 35 и build-tools 35.0.0. Укажи ANDROID_HOME и запусти build.ps1. Локальные тесты: tests.js, test-demo.cjs, test-trees.cjs, test-terrain.cjs, test-render.cjs, test-style04.cjs, test-routes04.cjs, test-worker04.cjs.


### 0.6.2

- Один полупрозрачный регулятор времени над картой при любом положении панели. Восход и закат видны на нём, повторная шкала удалена.
- В подсказках и «О приложении» загружается оригинальная анимация Евы из чата; при уменьшенном движении показывается кадр той же анимации.


### 0.7.0

- Чиби Ева показывает одно выражение по ситуации: спокойная улыбка в «О приложении», подмигивание при знакомстве, сонное лицо ночью, огорчение на солнечном маршруте и радость на тенистом. При отключённых анимациях используется кадр того же выражения.

- В карточке маршрута видны время пути, солнце, тень, неизвестные участки и самый длинный солнечный отрезок.
- «Сравнить время» пересчитывает выбранный путь для текущего старта и сдвигов на 30/60 минут. Можно применить вариант одним нажатием. Сравнение не выдаёт рекомендацию при недостаточном покрытии и не учитывает затенение горами.


### 0.7.1

- При запуске подставляется дата, время и пояс телефона. Быстрая дуга дополнена точными кнопками −5/+5 минут.
- В «Время и отклик» настраивается прозрачность фона шкалы (по умолчанию 80%). Там же можно отключить системный тактильный отклик или включить тихий системный щелчок.

### 0.7.2

- Ubuntu от Google Fonts встроен в обе сборки: интерфейс, подписи улиц и объектов, отметки и масштаб карты. Работает без интернета; лицензия Ubuntu Font Licence включена в APK (assets/fonts/UFL.txt).

### 0.7.3
- GL объединяет пересечения теней в фоне, чтобы одна длинная тень не распадалась на тёмные полоски.
- Canvas не рисует невидимые стены и здания за экраном; после панорамирования возвращает полную чёткость.
- GPS-значки с объёмным оформлением и чиби-портретом Евы.
- Для объединения контуров используется polygon-clipping 0.15.7 (MIT), лицензия в GL-сборке.

### Offline terrain examples
The map's mountain button opens Люберцы, Рица and Железноводск. The latter starts close to the Cascade Staircase in the resort park. Its OSM crop comes from the OSM map API (bbox 43.018,44.127,43.056,44.148, W/S/E/N); terrain uses the local USGS SRTM tile N44E043 at 100 m grid spacing, not a survey of individual steps. Rebuild using `python export-terrain-demo.py zheleznovodsk` with `out/terrain-zheleznovodsk.osm` and `out/N44E043.hgt.gz` in place. OSM data © OpenStreetMap contributors, ODbL.

### Adaptive Android package

Use `build-adaptive.ps1` for the full Canvas and GL release, including the AndroidX fold-posture bridge. It writes signed packages under `out/adaptive-release` and uses the original per-variant signing keys. For adaptive-layout changes, verify normal phone, unfolded/book, tablet and tabletop; manual Flex is available in “Режим экрана”. The old direct javac scripts remain rollback/smoke paths and do not include the AndroidX bridge.


## 0.8.2: Dark theme

The dedicated dark map style also darkens the controls, captions and route panels in both renderers. Automatic sunrise/sunset and the drawing of physical shadows are separate. In the dark theme, the night color grade is gentler to keep roads visible; when the artistic lighting is off, the dark style stays constant with time.
The Demo places button next to About inside the controls opens six bundled offline areas on phones, unfolded screens, tablets and Flex. Alternative styles use contrasting footprint and roof inks; GL draws roof seams at their real extrusion height so overlapping buildings clip naturally. The default map keeps its original treatment.

## 0.8.3: Separate interface appearance

Choose Interface > Interface theme (Light, Dark, or System). This affects panels, controls and the solar dial only; the independent Dark map palette is still under Map style and light. Existing map palette and sunlight selections are preserved. The user interface defaults to Light.

## Stable 1.0.2

Open the lower control sheet, then tap Search or A to B. On tablets/unfolded devices use the docked controls; on a half-fold use the lower Flex deck. Settings opens from the same controls, and the map header has no action buttons. Search is fully offline: named streets and places, OSM addresses where available in the current map, bundled demo names, coordinates and supported full OpenStreetMap, Google Maps and 2GIS links. Short redirect links and global online address search are not supported. Search and A/B are also available on the lower Flex deck. Display, saved areas, and demo locations are in Settings; Demo places stays above About. On an empty part of the map, the Download shortcut opens the area editor directly.

Fresh source build on Windows: install JDK 17, Python 3, Gradle 8.11.1 on PATH (or set SHADE_GRADLE_WRAPPER), Android SDK platform 35 and Android build-tools 35.0.0. Set ANDROID_HOME if the SDK is not in the default AndroidSdk directory. Run:

    .\build-adaptive.ps1 -Unsigned -OnlineDependencies

The two unsigned APKs are under out/adaptive-release; remove -OnlineDependencies for subsequent cached builds. For installation, sign with your own key. A self-built APK cannot update an official APK without the original signing identity. Original signing keys are not included. Review ASSET-NOTICES.md before public redistribution.
