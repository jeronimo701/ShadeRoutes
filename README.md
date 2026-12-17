![ShadeRoutes](docs/banner.svg)

# ShadeRoutes

[**Скачать последнюю версию**](https://github.com/jeronimo701/ShadeRoutes/releases/latest) · [Все выпуски](https://github.com/jeronimo701/ShadeRoutes/releases)

**Canvas** · [![Добавить в Obtainium](docs/add-to-obtainium.svg)](https://apps.obtainium.imranr.dev/redirect?r=obtainium%3A%2F%2Fapp%2F%257B%2522id%2522%253A%2522app.shaderoutes%2522%252C%2522url%2522%253A%2522https%253A%252F%252Fgithub.com%252Fjeronimo701%252FShadeRoutes%2522%252C%2522author%2522%253A%2522jeronimo701%2522%252C%2522name%2522%253A%2522Canvas%2522%252C%2522additionalSettings%2522%253A%2522%257B%255C%2522fallbackToOlderReleases%255C%2522%253Atrue%252C%255C%2522apkFilterRegEx%255C%2522%253A%255C%2522%255EShadeRoutes-%255B0-9.%255D%252B%255C%255C%255C%255C.apk%2524%255C%2522%257D%2522%257D)

**MapLibre GL** · [![Добавить в Obtainium](docs/add-to-obtainium.svg)](https://apps.obtainium.imranr.dev/redirect?r=obtainium%3A%2F%2Fapp%2F%257B%2522id%2522%253A%2522app.shaderoutes.gl%2522%252C%2522url%2522%253A%2522https%253A%252F%252Fgithub.com%252Fjeronimo701%252FShadeRoutes%2522%252C%2522author%2522%253A%2522jeronimo701%2522%252C%2522name%2522%253A%2522MapLibre%2520GL%2522%252C%2522additionalSettings%2522%253A%2522%257B%255C%2522fallbackToOlderReleases%255C%2522%253Atrue%252C%255C%2522apkFilterRegEx%255C%2522%253A%255C%2522%255EShadeRoutes-.%252A-GL%255C%255C%255C%255C.apk%2524%255C%2522%257D%2522%257D)

Это два разных приложения; выберите установленный вариант. Конфигурации не смешивают Canvas и GL APK.

Для автоматических обновлений установите [Obtainium](https://github.com/ImranR98/Obtainium/releases/latest), затем нажмите кнопку выше и подтвердите добавление приложения.

Карты и маршруты по расчётной тени для Android: офлайн-поиск, сохранённые участки, рельеф, Canvas и MapLibre GL.

## Скачать

| Файл | Назначение |
| --- | --- |
| [Скачать APK](https://github.com/jeronimo701/ShadeRoutes/releases/latest) | Готовый APK |
| [Скачать GL APK](https://github.com/jeronimo701/ShadeRoutes/releases/latest) | MapLibre GL, отдельное приложение |

Нужен **Android 8.0 или новее**. APK устанавливается напрямую на устройство. Для обновления уже установленного приложения нужна совместимая подпись; ключи в исходники не включены. Собственная сборка, подписанная другим ключом, не обновит официальный APK поверх установленной копии.

Обычная версия использует Canvas, GL — MapLibre GL. Пакеты `app.shaderoutes` и `app.shaderoutes.gl` разные: можно установить оба варианта рядом.

## Возможности

- Просмотр сохранённых участков карты, зданий, рельефа и расчётной тени.
- Поиск улиц и мест по данным текущей карты, адресов OSM, координат и поддерживаемых полных ссылок OpenStreetMap, Google Maps и 2GIS.
- Поиск и выбор точек А/Б прямо на карте и на панели Flex; настройки оформления и сохранённых участков.
- Два варианта отображения: обычный Canvas и MapLibre GL.

## Скриншоты

<img src="docs/screen-main.png" width="300" alt="Главный экран"> <img src="docs/screen-gl.png" width="300" alt="Версия MapLibre GL">

Снимки основного интерфейса сделаны в версии 1.0.0 в отдельном эмуляторе Android 15. В 1.0.2 изменено открытие выбора района; общий вид карты сохранён.

## В этой версии

Кнопка «Загрузить» на пустом участке сразу открывает выбор района и ставит рамку на выбранное место. Переходить через «Настройки → Район» больше не нужно. Изменение общее для Canvas и GL; по сообщению автора также проверено во Flex.

## Ограничения

Поиск работает по данным открытой карты. Короткие ссылки с перенаправлением и глобальный онлайн-поиск адресов не поддерживаются. Тень рассчитывается по модели и данным карты; фактическая ситуация может отличаться.

## Сборка из исходников

JDK 17, Python 3, Gradle 8.11.1 и Android SDK 35 / Build Tools 35.0.0. Укажите ANDROID_HOME и запустите `./build-adaptive.ps1 -Unsigned -OnlineDependencies` из PowerShell. Исходники создают неподписанные APK; для установки подпишите своим ключом. Подробности и дополнительные команды — в [README-HANDOFF.md](README-HANDOFF.md).

В релиз приложен оригинальный `*-source.zip`, предоставленный для публикации. Исходники приложения взяты из него; оформление репозитория и результаты проверок добавлены отдельно. Исходный текст описания сохранён в [README-HANDOFF.md](README-HANDOFF.md).

## Проверки

Проверены версии 1.0.2 / versionCode 27, подписи APK, совместимость подписей с 1.0.0, контрольные суммы и наличие нового обработчика в обоих APK. Пройдены 5 сценариев Node.js. Автор сообщил о проверке Canvas, GL и Flex. Результаты: [docs/VALIDATION.json](docs/VALIDATION.json). В рамках этой публикации повторный запуск на физическом телефоне и отдельная проверка Flex не выполнялись.

## Лицензии и материалы

[ASSET-NOTICES.md](ASSET-NOTICES.md), `gl-assets/*-LICENSE.txt` и `assets/fonts/UFL.txt`. Данные OpenStreetMap распространяются по ODbL; атрибуция сохранена в приложении и исходниках. Отдельная лицензия авторского кода в полученном исходном архиве не объявлена; публикация не добавляет новую лицензию к сторонним материалам. Исходные уведомления и лицензионные тексты сохранены.
