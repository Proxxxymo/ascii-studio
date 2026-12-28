# ASCII Studio Engine 6: 3D-сцены на WebGL2

Откройте scene3d.html из комплекта, рядом должны лежать ascii-3d.js, traveler.js и observatory.js. Перетаскивание вращает камеру, колесо меняет расстояние. Кнопка «Прогулка» включает управление WASD или стрелками.

Для обработки готового изображения вашего движка используйте [CINEMATIC.md](CINEMATIC.md).

## Подключение

Установите локальный пакет командой `npm install ./ascii-studio-engine-6.0.1.tgz`. Для браузера без сборщика доступны scene3d.mjs через HTTP или обычный script с ascii-3d.js и глобальным объектом Ascii3D.

```js
import { Scene3D, shapeModel, heightField } from 'ascii-studio-engine/scene3d';

const canvas = document.querySelector('canvas');
canvas.width = 1280;
canvas.height = 720;
const engine = new Scene3D(canvas, {shadowSize: 2048, pointShadowSize: 512});
const floor = {id: 'ground', model: heightField(60,60,20,20)};
const actor = {id: 'actor', model: shapeModel('knot'), position: [0,2,0],
  style: {color: [.9,.38,.06], cells: [12,8], charset: '.-:+xXMW#@'}};
function draw(time) {
  actor.rotation = [0,time,0];
  return engine.render({
    time, nodes: [floor,actor], camera: {eye:[4,4,7], target:[0,1.3,0]},
    sun: {direction:[-.6,1,.5], span:20, shadow:true},
    points: [{position:[3*Math.sin(time),3,2], range:9, color:[6,2,.4], shadow:true}],
    bloom:.9, fog:.02
  });
}
draw(0);
```

- Для снимка вызовите canvas.toBlob сразу после draw. Фото можно использовать как текстуру или обработать в модуле ascii-studio-engine/scene.
- Для видео передавайте в draw время в секундах по формуле номер кадра / fps. Сохраняйте каждый кадр до следующего вызова. Кодирование выполняет внешняя программа.
- Для игры вызывайте draw из requestAnimationFrame, обновляя физику своим шагом. Используйте отдельный canvas для WebGL2. При потере контекста пропускайте кадры, пока engine.gl.isContextLost(). При завершении вызовите engine.destroy().
- Поддерживаются HTMLCanvasElement и OffscreenCanvas. Меняйте width и height самого холста. В Node можно подготавливать меши и матрицы, для рендера нужен WebGL2.

## Сцена и ресурсы

Загрузите модель через `await prepareModel(await loadModel(url))`. Доступны GLB, glTF, OBJ, STL и PLY с треугольниками. Если модель ссылается на файлы, которых нет, их имена лежат в `missing`. Сжатие meshopt (EXT и KHR) распаковывается само. Для Draco и текстур KTX2 передайте распаковщики, они лежат отдельно и весят около мегабайта:

```js
import { decoders } from 'ascii-studio-engine/decoders'; // без npm: './decoders.mjs' или window.AsciiDecoders
const model = await prepareModel(await loadModel(url, { decoders }), decoders);
```

Они запускаются, только когда нужны файлу, и не обращаются к сети. Текстуры должны быть доступны браузеру. Для процедурной модели используйте mesh3D с positions, indices, необязательными normals, colors и uvs. Ось Y направлена вверх. Камера принимает fov в радианах или orthoHeight в мировых единицах. Для каждой группы материалов движок выполняет отдельный вызов.

Узлы имеют уникальный id, parent ссылается на id. Можно группировать узлы без model. Локальные position, rotation XYZ в радианах и scale наследуются. Поле matrix заменяет эти три параметра, порядок хранения по столбцам. Для одинаковых объектов задайте массив instances с локальными преобразованиями. При staticInstances обновляйте массив заменой ссылки. Изменения родителя учитываются автоматически. При редактировании геометрии, текстур или весов вызовите engine.invalidate(model). При выгрузке уровня освободите кеш через engine.invalidate().

Для движения задайте wind с amount, speed, frequency, rootY или skin с joints (Uint16Array), weights (Float32Array) и palette (массив матриц Float32Array 4×4). На вершину приходятся четыре индекса и четыре веса с суммой 1. До 256 матриц на меш. Матрица сустава умножается на обратную матрицу привязки в локальной системе меша. Обновляйте palette перед каждым кадром. Для деформируемого скелета отсечение по исходным границам отключено.

## Анимация из glTF и GLB

Скелеты и клипы читаются вместе с моделью. Один `createRig` нужен на каждого персонажа, сама модель общая.

```js
import { Scene3D, createRig, loadModel, prepareModel } from 'ascii-studio-engine/scene3d';
const model = await prepareModel(await loadModel('hero.glb'));
const rig = createRig(model);           // ошибка, если в файле нет скелета и анимации
const hero = { id: 'hero', model, skin: rig.skin };
console.log(rig.clips);                 // [{ name, duration }]
rig.pose({ clip: 'walk', time });       // перед каждым render
rig.pose({ clip: 'walk', time }, { clip: 'run', time, weight: 0.3 }); // плавный переход
```

Поза зависит только от времени, поэтому перемотка и экспорт совпадают с просмотром. `loop: false` удерживает последний кадр. Поддерживаются линейная, ступенчатая и кубическая интерполяция, скелет и движение обычных узлов. Формы (morph targets) играют в тех же клипах: `rig.pose` складывает их в `rig.skin.shape`, а `render` передает на видеокарту. Проверяйте `model.rig`, прежде чем вызывать `createRig`.

## Стиль отдельных материалов

`materials` переопределяет `style` для частей одной модели, по имени материала или его номеру:

```js
{ id: 'hero', model, style: { cells: [14, 9] }, materials: { Cloak: { charset: '/|\\%#' }, 2: { metal: 1 } } }
```

## Свет и символы

sun.direction направлен к солнцу. Область тени задают sun.target и sun.span. При движении камеры обновляйте target по нужному участку уровня. Для солнца используется фильтр PCF 3×3. До восьми точечных источников. Только points[0] с shadow=true строит шесть карт глубины. При проблемах на тонких поверхностях настройте bias, near и range. У узлов отдельно задаются castShadow и receiveShadow. Цвет света линейный, значения выше 1 допустимы. background задает и цвет тумана. bloom включает экранное свечение после тональной коррекции. Для слабых устройств отключите bloom и точечные тени, уменьшите shadowSize и разрешение холста.

style.charset принимает от 1 до 32 печатных ASCII-знаков по возрастанию плотности. Буквы выбираются по цвету, освещению и стабильному шуму ячейки. variation меняет разброс. cells задает частоту по двум осям в локальных координатах, при mapping='uv' по всей UV-развертке. Для гладких объектов предпочтительны UV. underpaint=1 скрывает знаки, 0 оставляет только штрихи. strictGlyphs=true убирает заливку и туман между штрихами даже вдали. glyphLock от 0 до 1 удерживает знак на поверхности при движении света, inkGain меняет яркость штрихов. inkCutoff вырезает промежутки между знаками, это удобно для травы и частиц. instanceVariation задаёт устойчивые различия экземпляров. metal и roughness регулируют блик. Для вырезов используется cutoff по альфа-каналу. Полупрозрачное смешивание материалов не поддерживается.

Чтобы рисовать знаками весь кадр, а не поверхность, создайте сцену с `surfaces: true` и задайте `underpaint: 1` и номер материала `style.surface` от 1 до 13. Альфа-канал холста хранит его как 1 - surface / 255, фон остается 0. Номера совпадают с наборами знаков в src/cinematic/field.js: 1 камень, 2 листва, 3 вода, 4 огонь, 5 ткань, 6 небо, 7 металл, 8 искры. Так устроена ночная сцена Studio: src/stage.js и src/stage.frag.

## Карты, погода и открытый обзор

prepareModel распаковывает карты материала: `relief` (нормали), `gloss` (шероховатость в зеленом, металл в синем) и `glow` (свечение). Для glTF они читаются из файла. Карта с другим набором UV, чем у цвета, пропускается.

`frame.weather = { snow, wet }` от 0 до 1 кладет снег на поверхности, обращенные вверх, и делает их мокрыми. `style.exposed` ослабляет это для узла. `frame.clearing = { eye, target, radius, floor }` растворяет все, что стоит между глазом и целью выше `floor`, цель остается видна при любом повороте.

render возвращает visible, drawCalls, triangles, shadowCalls, shadowTriangles. В drawCalls входит и проход свечения. Для проверки исходников выполните npm ci, npm run build, npm run test:scene3d и npm test. Для браузерного теста нужен Chrome. Для запуска examples/scene3d.html из исходников создайте соседний скрипт командой `npx esbuild dist/scene3d.js --bundle --format=iife --global-name=Ascii3D --outfile=examples/ascii-3d.js`.

Скорость проверена только на RTX 5070 Ti Laptop: сцена «Астролябия» 1920 × 1200 занимает около 5,5 мс. Автоматических уровней детализации (LOD) нет.
