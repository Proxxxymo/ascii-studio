# ASCII Studio Engine 6

Папка работает без интернета и без установки.

- `example.html` - 2D-сцена с картой материалов. Откройте двойным щелчком.
- `scene3d.html` - 3D-сцена «Астролябия», прогулка на W A S D.
- `ascii-surface.js` / `.mjs` - фото, видео и кадры любой игры. Описание в `API.md`.
- `ascii-decoders.js` / `decoders.mjs` - распаковщики Draco и KTX2 для сжатых моделей, подключайте при необходимости.
- `ascii-3d.js` / `scene3d.mjs` - 3D-движок: модели, скелеты, свет, тени. Описание в `SCENE3D.md`.
- `*.d.mts` - типы TypeScript.
- `ascii-studio-engine-6.0.0.tgz` - то же npm-пакетом: `npm install ./ascii-studio-engine-6.0.0.tgz`.

Файлы `.js` подключаются обычным `<script>` и работают при открытии с диска. Файлы `.mjs` - через сервер или сборщик.

Лицензия MIT, см. `LICENSE`.
