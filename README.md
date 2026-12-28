# ASCII Studio

**[Русский](#русский) · [English](#english) · [Скачать / Download](https://github.com/Proxxxymo/ascii-studio/releases/latest)**

![«Ночной маяк» / Night Lighthouse](docs/lighthouse.webp)

## Русский

ASCII Studio превращает фото, видео и 3D-модели в картинку из знаков. Все работает на вашем компьютере: файлы никуда не отправляются, интернет не нужен.

### Скачать

1. Откройте [последнюю версию](https://github.com/Proxxxymo/ascii-studio/releases/latest) и скачайте `ASCII-Studio-6.zip`.
2. Распакуйте архив целиком.
3. На Windows откройте `ASCII Studio.exe`, на Mac, Linux и телефоне - `ASCII Studio.html`.

Нужен Chrome или Edge с WebGL 2. У программы нет цифровой подписи, поэтому Windows может показать предупреждение при первом запуске. В архиве лежит и `ASCII Studio.html`, она работает без exe.

### Что умеет

- **Фото и видео.** Перетащите файл в окно: яркость и контраст подберутся сами, стиль выбирается по миниатюрам.
- **3D-модели.** GLB, glTF, OBJ, STL и PLY встают в ночную сцену с водой, фонарями и погодой. Знаками рисуется весь кадр.
- **Готовые сцены.** «Ночной маяк», «Космос» и «Астролябия» со свободной камерой.
- **Свои слова.** Картинка складывается из имени или фразы, кириллица подходит.
- **Живое фото.** Снимок превращается в ролик на 5-10 секунд.
- **Веб-камера и звонки.** Эффект можно записать или показать в Zoom, Telegram и Discord. Для звонков нужны Windows и бесплатная OBS Studio.
- **Сохранение.** PNG, SVG, TXT, MP4 и WebM со звуком.

![Окно программы](docs/ui.webp)

| Стиль «Легенда», 3D-модель | «Космос» |
| --- | --- |
| ![Стиль «Легенда»](docs/legend.webp) | ![«Космос»](docs/cosmos.webp) |

<details><summary>Видео в стиле «Легенда»</summary>

![Рыцарь под звездным небом](docs/knight.webp)

</details>

Полная инструкция: [docs/MANUAL.ru.md](docs/MANUAL.ru.md).

### Движок для своих проектов

`ASCII-Studio-Engine-6.zip` на странице версии содержит движок отдельно: рисование знаками для фото, видео и кадров игры, 3D-сцены и чтение моделей. Описание: [CINEMATIC.md](engine-src/CINEMATIC.md) и [SCENE3D.md](engine-src/SCENE3D.md).

### Сборка

Нужны Node.js 22 или новее и Chrome. Для `ASCII Studio.exe` нужна Windows, для архивов - Python.

```
cd engine-src
npm ci --ignore-scripts
cd ../src
npm ci --ignore-scripts
node build.cjs
```

`node test-all.cjs` запускает проверки, `node release.cjs` собирает архивы.

### Ограничения

- Скорость проверена на RTX 5070 Ti Laptop и на программной видеокарте. На слабых компьютерах и телефонах программа не проверялась.
- В видео с движущейся камерой крупные знаки могут мелькать.
- Интерфейс только на русском.

### Лицензия

[MIT](LICENSE). Встроенные компоненты распространяются по своим лицензиям: Mediabunny (MPL-2.0), ONNX Runtime Web (MIT), U²-NetP (Apache-2.0), YuNet (MIT), Draco и Basis Universal (Apache-2.0). Тексты лежат в файлах `LICENSE-*.txt`.

---

## English

ASCII Studio turns photos, videos and 3D models into pictures made of characters. Everything runs on your computer: files are never uploaded and no internet connection is needed.

### Download

1. Open the [latest release](https://github.com/Proxxxymo/ascii-studio/releases/latest) and download `ASCII-Studio-6.zip`.
2. Unpack the whole archive.
3. On Windows open `ASCII Studio.exe`. On Mac, Linux or a phone open `ASCII Studio.html`.

You need Chrome or Edge with WebGL 2. The program is not digitally signed, so Windows may show a warning on first launch. The archive also has `ASCII Studio.html`, which works without the exe.

### Features

- **Photos and videos.** Drop a file into the window: brightness and contrast are set for you, and you pick a style from thumbnails.
- **3D models.** GLB, glTF, OBJ, STL and PLY models are placed in a night scene with water, lanterns and weather. The whole frame is drawn with characters.
- **Built-in scenes.** Night Lighthouse, Cosmos, and Astrolabe with a free camera.
- **Your own words.** Build a picture out of a name or a phrase.
- **Living photo.** Turn a still into a 5-10 second clip.
- **Webcam and calls.** Record the effect or show it in Zoom, Telegram and Discord. Calls need Windows and the free OBS Studio.
- **Export.** PNG, SVG, TXT, and MP4 or WebM with sound.

The interface is in Russian. The main buttons are «Открыть» (Open), «Стиль» (Style), «Камера» (Camera) and «Сохранить» (Save). The [full manual](docs/MANUAL.ru.md) is also in Russian.

### Engine for your own projects

`ASCII-Studio-Engine-6.zip` on the release page is the engine on its own: character rendering for photos, video and game frames, 3D scenes and model loading. The docs are in Russian: [CINEMATIC.md](engine-src/CINEMATIC.md) and [SCENE3D.md](engine-src/SCENE3D.md).

### Build from source

You need Node.js 22 or newer and Chrome. `ASCII Studio.exe` needs Windows, the release archives need Python.

```
cd engine-src
npm ci --ignore-scripts
cd ../src
npm ci --ignore-scripts
node build.cjs
```

`node test-all.cjs` runs the checks, `node release.cjs` builds the archives.

### Limitations

- Speed was checked on an RTX 5070 Ti Laptop and on a software renderer. Low-end computers and phones have not been tested.
- Large characters may flicker in videos where the camera moves.
- The interface is in Russian only.

### License

[MIT](LICENSE). Bundled components keep their own licenses: Mediabunny (MPL-2.0), ONNX Runtime Web (MIT), U²-NetP (Apache-2.0), YuNet (MIT), Draco and Basis Universal (Apache-2.0). See the `LICENSE-*.txt` files.
