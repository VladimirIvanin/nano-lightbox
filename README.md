# Nano Lightbox

Нативные модалки, выезжающее меню и смешанные медиагалереи без runtime-зависимостей. Нужен браузер с `HTMLDialogElement.showModal()`. Проверки запускаются в Chromium, Firefox и WebKit. Safari/iOS 15.5+, Chrome 100+ и Firefox 100+ являются целевым нижним уровнем совместимости, который ещё требует отдельного прогона на старых версиях. Анимация открытия зависит от поддержки `@starting-style`, анимация закрытия использует переходы `display` и `overlay` или запасной переход боковой панели.

Модалки, меню и лента слайдов используют `overscroll-behavior: contain` для ограничения передачи прокрутки за границы контейнера. Внутри слайда применяется только `overscroll-behavior-y: contain`, чтобы горизонтальные жесты доходили до Scroll Snap ленты. Для миниатюр применяется `overscroll-behavior-x: contain`. Значение `contain` сохраняет возможность упругого отскока. Свойство действует на scroll-контейнеры, CSS снаружи стороннего iframe не управляет прокруткой его документа. [Описание на MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overscroll-behavior)

Поддержка `contain` начинается с Chrome 63, Firefox 59 и Safari/iOS 16. На подложке без переполнения сдерживание прокрутки работает в Chromium 144+ и Firefox 150+; на Safari и в старых браузерах фон может прокручиваться. В Safari 15.5 свойство игнорируется. При включённой блокировке ядро скрывает переполнение корневого элемента и восстанавливает позицию после закрытия последнего окна, которому нужна блокировка. На iPhone и iPad оно также блокирует вертикальный свайп по фону, сохраняя прокрутку верхнего диалога и масштабирование двумя пальцами. `body` не фиксируется. [Данные совместимости MDN](https://github.com/mdn/browser-compat-data/blob/main/css/properties/overscroll-behavior.json)

## Запуск примеров

```sh
npm install
npm run build
npm run dev
```

Документация с живыми примерами доступна на `http://127.0.0.1:4173/`. Отдельные примеры — `/examples/modal.html`, `/examples/menu.html` и `/examples/gallery.html`.

## Подключение в HTML

Для подключения обычным скриптом используйте `nano-lightbox.min.js` и единый `nano-lightbox.css` из `browser-build`. Сборка также содержит gzip-копию JS. Файлы входят в npm-пакет, прикрепляются к GitHub Release и после публикации доступны через jsDelivr.

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/nano-lightbox@0.5.3/browser-build/nano-lightbox.css">
<script defer src="https://cdn.jsdelivr.net/npm/nano-lightbox@0.5.3/browser-build/nano-lightbox.min.js"></script>
```

Используйте API `window.NanoLightbox` после загрузки script. При `defer` запускайте initializer в `DOMContentLoaded`; JS и CSS должны иметь одну версию. ESM устанавливается через `npm install nano-lightbox`. [Порядок выпуска версии и однократная настройка npm/GitHub Pages](docs/releasing.md).

Скопируйте каталог `dist` целиком, сохраняя соседство файлов. Модули используют относительные импорты. Сервер должен отдавать JavaScript с соответствующим MIME-типом.

```html
<link rel="stylesheet" href="/nano/core.css">
<script type="module" src="/nano/auto.js"></script>

<button data-nl-open="contact">Обратная связь</button>
<dialog id="contact" data-nl-modal aria-labelledby="contact-title">
  <h2 id="contact-title">Напишите нам</h2>
  <form method="dialog">
    <label>Имя <input name="name" required></label>
    <button value="send">Отправить</button>
  </form>
  <button type="button" data-nl-close>Закрыть</button>
</dialog>
```

`auto.js` устанавливает делегированный обработчик. Добавленные позднее кнопки и ссылки также работают. Для одной формы или меню загружаются только `auto.js`, общий модуль ядра и `core.css`. Галерея импортируется по первому клику. Миниатюры импортируются при первом открытии группы с `data-nl-thumbs`.

`data-nl-modal` включает базовые стили модалки. Автор может использовать собственный CSS без этого атрибута. `closedby` по умолчанию получает значение `any`. Укажите `closerequest`, чтобы сохранить закрытие по Esc и отключить закрытие по фону, или `none`, чтобы закрывать только кнопкой или программно. Задайте доступное имя через `aria-labelledby` или `aria-label`. Начальный фокус включается атрибутом `autofocus` на выбранном элементе. После открытия Tab перемещает фокус внутри диалога.

Модалка открывается по центру. Атрибут `data-nl-mobile-position="top"` размещает её у верхнего отступа на экранах до 720 CSS-пикселей или на устройствах с основным сенсорным вводом. При появлении клавиатуры модалка и боковая панель с базовыми стилями подстраиваются под видимую область, а длинное содержимое прокручивается внутри. Для полей ввода задавайте размер шрифта от 16 CSS-пикселей, чтобы Safari на iPhone не увеличивал страницу при фокусе.

Поддержка `closedby` проверяется отдельно через `'closedBy' in dialog`. При отсутствии свойства ядро обрабатывает нажатия на фон и событие `cancel` самостоятельно. Нажатие и отпускание должны принадлежать одному указателю и происходить на фоне. Перетаскивание из содержимого не закрывает окно. Закрытие по фону посылает отменяемое событие `cancel`, поэтому обработчик сайта может вызвать `preventDefault()`. Значения атрибута регистронезависимы и читаются при каждом действии. Браузерные тесты fallback отключают отражение свойства и скрывают сам атрибут от нативного движка.

Нативное `form method="dialog"` закрывает форму и записывает значение кнопки в `dialog.returnValue`. Для отправки данных на сервер используйте обычную форму со своим обработчиком.

## Меню

```html
<button data-nl-open="navigation" aria-controls="navigation">Меню</button>
<dialog id="navigation" data-nl-drawer="start" aria-label="Навигация">
  <button data-nl-close>Закрыть</button>
  <nav><a href="/catalog">Каталог</a></nav>
</dialog>
```

Положение задаётся через `start` или `end`. Ширина по умолчанию составляет 22rem, максимум 90% окна. Высота использует `100dvh` с запасным `100vh`. В примере `menu.html` показаны закрытие при переходе по якорю и переключение на десктопную навигацию от 900px. Эти правила переходов находятся в коде конкретного сайта.

## Анимация открытия и закрытия

Фон плавно появляется и исчезает. Модалка и галерея по умолчанию слегка поднимаются при открытии и меняют прозрачность. Используйте `data-nl-motion` на модалке, чтобы выбрать движение при открытии. При закрытии движение идёт в обратную сторону.

```html
<dialog data-nl-modal data-nl-motion="slide-up" aria-label="Обратная связь">
  <button data-nl-close>Закрыть</button>
</dialog>
```

- `scale` плавно увеличивает окно до его обычного размера.
- `slide-up` поднимает окно снизу с небольшим увеличением.
- `slide-down` опускает окно сверху с небольшим увеличением.

Меню с `data-nl-drawer` выезжает со стороны `start` или `end` с учётом направления текста. `--nl-duration` задаёт длительность переходов окна и фона, по умолчанию 180 мс. `--nl-backdrop` задаёт фон.

Для собственной анимации задайте CSS на диалоге (у галереи — через её класс). `--nl-enter-from` и `--nl-exit-to` задают начальный и конечный `transform`; `--nl-enter-duration` / `--nl-exit-duration` и `--nl-enter-ease` / `--nl-exit-ease` настраивают время и кривую каждой фазы. Без них остаются прежние пресет, `--nl-duration` и `ease`. Для затемнения отдельно можно задать `--nl-backdrop-enter-ease` и `--nl-backdrop-exit-ease`. Пример:

```css
.my-modal {
  --nl-enter-from: translateY(20%) scale(.9);
  --nl-enter-duration: 300ms;
  --nl-enter-ease: ease-in-out;
  --nl-exit-to: translateY(20%) scale(.9);
  --nl-exit-duration: 300ms;
  --nl-exit-ease: ease-in-out;
  --nl-backdrop-enter-ease: ease-in-out;
  --nl-backdrop-exit-ease: ease-in-out;
}
```

Чтобы модалка гарантированно дождалась выхода окна и подложки на Safari, добавьте `data-nl-animate-close` к `dialog[data-nl-modal]` и закрывайте через `data-nl-close` или библиотечный `close(dialog, value)`. Esc и разрешённый тап по фону также ждут переход. Нативный `dialog.close()` и необработанный `method="dialog"` не ждут этот переход; для формы перехватите `submit` после валидации, вызовите `event.preventDefault()` и передайте `event.submitter?.value` в библиотечный `close`.

Фон и окно появляются плавно в браузерах с поддержкой `@starting-style`. При поддержке `display` и `overlay` окно закрывается нативно с переходом. Без `overlay` боковая панель при закрытии через библиотеку остаётся модальной до конца перехода. Прямой вызов нативного `dialog.close()` и отправка `method="dialog"` в таких браузерах закрывают окно сразу. Настройка `prefers-reduced-motion: reduce` отключает оба перехода.

Для галереи укажите `data-nl-motion` на ссылке или ближайшем предке с этим атрибутом. Параметр `motion` в `openGallery(link, { motion: 'scale' })` и `scope.gallery(container, { motion: 'slide-down' })` имеет приоритет над HTML.

## Мобильная область экрана

В демо используется `viewport-fit=cover`: фон может доходить до краёв области страницы, а кнопки и содержимое учитывают `safe-area-inset-*`. На своём сайте управляйте этим через метатег viewport и отступы обычного контента. Nano Lightbox не меняет метатег страницы. Системную панель браузера рисует Safari; на версиях с багом [WebKit 300965](https://bugs.webkit.org/show_bug.cgi?id=300965) нативный backdrop может обрезаться за пределами области страницы.

## Галерея

Добавьте CSS галереи, затем объедините ссылки непустым именем группы. Имена групп действуют в пределах документа, порядок соответствует DOM. Пустой `data-nl-gallery` открывает отдельный слайд. Переходы на краях останавливаются. Галерея заранее загружает соседние изображения и подключает видеоплееры после остановки на выбранном слайде.

```html
<link rel="stylesheet" href="/nano/gallery.css">
<a href="/images/large-1.jpg" data-nl-gallery="product" data-nl-caption="Вид спереди">
  <img src="/images/thumb-1.jpg" alt="Чёрный рюкзак, вид спереди">
</a>
<a href="/images/large-2.jpg" data-nl-gallery="product">Вид сзади</a>
<a href="/videos/demo.mp4" data-nl-gallery="product">Видео</a>
<a href="https://youtu.be/M7lc1UVf-VE" data-nl-gallery="product">YouTube</a>
```

Изображения могут иметь любой формат, поддерживаемый браузером. MP4 и WebM распознаются по пути URL, включая ссылки с query-параметрами. Для видео без расширения укажите `data-nl-type="video"`. Подпись задаёт `data-nl-caption`, альтернативный текст — `data-nl-alt` или `alt` вложенного изображения. `data-nl-label` на открывающей ссылке задаёт имя диалога. Элементы управления по умолчанию подписаны на английском.

Для миниатюр добавьте `thumbs.css` и оберните ссылки в контейнер с `data-nl-thumbs`. Все ссылки группы рекомендуется помещать в один контейнер. Превью берётся из `data-nl-thumb`, затем из вложенного `<img>`. Иначе кнопка содержит номер. Сторонние запросы за постерами автоматически не выполняются.

```html
<link rel="stylesheet" href="/nano/thumbs.css">
<div data-nl-thumbs>
  <a href="/full.jpg" data-nl-gallery="photos" data-nl-thumb="/small.jpg">Фото</a>
  <a href="/movie.webm" data-nl-gallery="photos">Видео</a>
</div>
```

Кнопки, миниатюры и стрелки клавиатуры плавно прокручивают ленту. При `prefers-reduced-motion: reduce` слайды переключаются сразу. Стрелки клавиатуры работают вне полей ввода и видеоплееров. На мобильных используется обычный горизонтальный свайп Scroll Snap. Увеличение остаётся штатным жестом браузера. JS-зум и циклическое перелистывание в эту версию не входят.

## Видеосервисы

Поддерживаются HTTPS-ссылки следующих видов.

| Сервис | Обычная ссылка | Встроенный плеер |
| --- | --- | --- |
| YouTube | `youtube.com/watch?v=ID`, `youtu.be/ID`, `/shorts/ID`, `/live/ID` | `youtube.com/embed/ID`, `youtube-nocookie.com/embed/ID` |
| VK Видео | `vk.com/videoOWNER_ID`, `vkvideo.ru/videoOWNER_ID` | `/video_ext.php?oid=OWNER&id=ID&hash=KEY` на тех же доменах |
| RUTUBE | `rutube.ru/video/ID`, `/video/private/ID?p=KEY` | `rutube.ru/play/embed/ID?p=KEY` |
| Vimeo | `vimeo.com/ID`, `vimeo.com/ID/HASH` | `player.vimeo.com/video/ID?h=HASH` |
| Kinescope | `kinescope.io/ID` | `kinescope.io/embed/ID` |

Для VK `OWNER_ID` обозначает пару чисел, например `-123_456`. Если ссылка требует ключа, скопируйте **URL из атрибута src** официального iframe в `data-nl-embed`. HTML-код iframe в этот атрибут не передаётся.

```html
<a href="https://vkvideo.ru/video-123_456"
   data-nl-gallery="video"
   data-nl-embed="https://vk.com/video_ext.php?oid=-123&amp;id=456&amp;hash=KEY">Видео</a>
```

URL плеера проверяется по HTTPS, домену и пути. Для YouTube сохраняется время старта `start` или `t`, Vimeo — `h`, RUTUBE — `p` и `t`, VK — `oid`, `id`, `hash`. Внешние SDK не подключаются. При уходе со слайда iframe удаляется, при возврате видео начинается заново. Автозапуск выключен. Рядом остаётся ссылка на оригинал. События ошибок внутри стороннего iframe браузер не раскрывает.

## ESM API

```js
import { open, close } from 'nano-lightbox/core';
import 'nano-lightbox/core.css';

open(document.getElementById('contact'), document.activeElement);
close(document.getElementById('contact'), 'cancel');
```

Импорт `core` не устанавливает глобальных обработчиков. `open(dialog, opener?, options?)` открывает готовый нативный диалог. Повторный вызов для открытого диалога ничего не делает. `close(dialog, value?)` использует нативное закрытие, событие `close` освобождает блокировку. Передайте `{ returnFocus: true }` третьим аргументом, если библиотека должна явно вернуть фокус к `opener`. Вызов `dialog.close()` и нативная форма также обрабатываются.

По умолчанию с `core.css` диалог и подложка сдерживают передачу прокрутки через `overscroll-behavior: contain`. Библиотека не скрывает скроллбар страницы. В Safari и старых браузерах фон может прокручиваться; ползунок страницы может оставаться рабочим и в новых браузерах.

Если нужен строгий лок, задайте `data-nl-scroll-lock="true"` на диалоге (модалке или панели), ссылке галереи или её предке. В JavaScript передайте `{ scrollLock: true }` в `open`, `openGallery`, `scope.modal` или `scope.gallery`; явная опция имеет приоритет над HTML. `false` выключает только строгий лок. Другой открытый диалог всё ещё может удерживать блокировку.

```js
await openGallery(link, { scrollLock: true });
```

Пока есть открытые окна, ядро следит за отсоединением диалогов в основном DOM документа. Удалённый диалог закрывается, а строгая блокировка снимается после закрытия последнего окна, которое её запросило. При переносе диалога или удалении из Shadow DOM сначала вызовите `close(dialog)`. Для удаления виджета с зарегистрированными контроллерами используйте `scope.destroy()`.

```js
import { openGallery } from 'nano-lightbox/gallery';
import { resolveMedia } from 'nano-lightbox/providers';
import 'nano-lightbox/core.css';
import 'nano-lightbox/gallery.css';

const dialog = await openGallery(document.querySelector('a[data-nl-gallery]'));
dialog?.addEventListener('nl:change', event => console.log(event.detail.index));
```

`openGallery(trigger, options?)` возвращает `Promise<HTMLDialogElement | undefined>`. Триггер должен быть ссылкой в документе. Одновременно открывается одна галерея. Повторный вызов во время загрузки или показа возвращает `undefined`. При закрытии освобождаются фокус и прокрутка, воспроизведение останавливается. Элемент галереи удаляется из DOM по завершении или отмене CSS-переходов. Событие `nl:change` содержит индекс с нуля. `resolveMedia(source, {type?, embed?, base?})` возвращает `{type: 'image' | 'video' | 'iframe', src}` и выбрасывает исключение для запрещённых протоколов или неизвестного embed URL.

`nano-lightbox/thumbs` экспортирует `createThumbs(dialog, links, go)`. Эта функция добавляет ленту и возвращает `update(index)` для синхронизации текущей кнопки. Обычно её загружает сама галерея.

## Параметры

| Компонент | HTML | JavaScript |
| --- | --- | --- |
| Модалка | `data-nl-modal`, `data-nl-motion` и `closedby` на `<dialog>`. `data-nl-open="id"` на кнопке открытия и `data-nl-close` внутри окна. | `open(dialog, opener?, options?)` открывает готовое окно. `scope.modal(dialog, { closedby, returnFocus, scrollLock })` настраивает контроллер. |
| Выдвижная панель | `data-nl-drawer="start"` или `"end"` и `closedby` на `<dialog>`. `--nl-drawer-width` задаёт ширину, по умолчанию `22rem`. | Тот же API, что у модалки. |
| Галерея | `data-nl-gallery` и данные слайда на ссылке. `data-nl-theme`, `data-nl-template`, `data-nl-class`, `data-nl-motion`, `data-nl-transition` и `data-nl-loop` на ссылке или предке. `data-nl-thumbs` на предке включает миниатюры в компактном режиме. | `openGallery(link, { theme, template, className, motion, transition, loop, returnFocus, scrollLock })`. `scope.gallery(container, options)` также принимает `closedby`, `returnFocus`, `labels`, `thumbs`, `selector` и `items`. |

`closedby` принимает `any` (по умолчанию, фон и Esc), `closerequest` (Esc) или `none` (кнопка и программное закрытие). Контроллер выставляет свой `closedby` при открытии. `returnFocus` по умолчанию выключен. Для явного возврата фокуса добавьте `data-nl-return-focus` на модалку/панель или на ссылку галереи (либо её предка), или передайте `returnFocus: true` в JS. Явное `false` имеет приоритет; нативный возврат фокуса самим браузером не отключается. Для галереи тема по умолчанию `dark`, альтернатива `light`. `template` принимает селектор или элемент `<template>`. `motion` принимает `scale`, `slide-up` и `slide-down`. Явные JS-настройки оформления галереи имеют приоритет над соответствующими HTML-атрибутами.

```html
<link rel="stylesheet" href="./dist/core.css">
<link rel="stylesheet" href="./dist/gallery.css">
<style>
  #details { --nl-duration: 240ms; --nl-backdrop: rgb(15 23 42 / .5); }
  dialog.nl-gallery.details-gallery { --nl-surface: #172033; }
</style>

<section id="preview-widget">
  <button data-nl-open="details">Открыть подробности</button>
  <dialog id="details" data-nl-modal data-nl-motion="scale" aria-label="Подробности">
    <button data-nl-close>Закрыть окно</button>
    <div id="details-photos" data-nl-theme="light">
      <a href="./examples/assets/lake.jpg" data-nl-gallery="details">Открыть фото</a>
    </div>
  </dialog>
</section>

<script type="module">
  import { createScope } from './dist/instances.js';

  const root = document.querySelector('#preview-widget');
  const scope = createScope(root);
  scope.modal(root.querySelector('#details'), { closedby: 'closerequest' });
  scope.gallery(root.querySelector('#details-photos'), {
    theme: 'dark', className: 'details-gallery', motion: 'slide-up'
  });
</script>
```

Пример HTML работает рядом с каталогами `dist` и `examples`. Контроллер читает настройки при открытии. `setOptions()` применяется при следующем открытии, `refresh()` перечитывает текущие ссылки, `setItems()` сразу заменяет открытый список. `--nl-duration` задаёт время анимации окна и фона (по умолчанию `180ms`), `--nl-backdrop` — цвет фона (`rgb(0 0 0 / .65)`). Сгенерированной галерее задавайте CSS через её класс.

`showModal()` помещает диалог в верхний слой браузера. Последний открытый диалог виден выше предыдущих. Обычный `z-index` страницы не меняет порядок нативных диалогов, а внутри диалога управляет порядком его элементов. Для выпадающих меню и уведомлений задайте сам диалог контейнером или порталом, если компонент поддерживает выбор места рендера. [Параметры и пример с панелью](https://vladimirivanin.github.io/nano-lightbox/#parameters) · [Верхний слой на MDN](https://developer.mozilla.org/en-US/docs/Glossary/Top_layer)

## Инстансы

Для `snippet.js` подключите обычный script после CSS. Он самодостаточен: рядом не нужны JS chunks. Подключение только предоставляет API, затем зарегистрируйте каждый экземпляр виджета.

```html
<link rel="stylesheet" href="/nano/core.css">
<link rel="stylesheet" href="/nano/gallery.css">
<link rel="stylesheet" href="/nano/thumbs.css"><!-- если нужны миниатюры -->
<script src="/nano/nano-lightbox.js"></script>
```

```js
document.querySelectorAll('[data-widget-id]').forEach(root => {
  NanoLightbox.getScope(root)?.destroy(); // перед повторной инициализацией
  const scope = NanoLightbox.createScope(root);
  const gallery = scope.gallery(root.querySelector('.photos'), {
    thumbs: true,
    labels: { close: 'Закрыть', gallery: 'Фотографии товара' }
  });
  gallery.on('change', event => console.log(event.detail.index));
  // Владелец вызывает scope.destroy() ДО удаления/замены DOM.
});
```

ESM предоставляет тот же API через `import { createScope, getScope } from 'nano-lightbox/instances'`. API script и ESM разделяют реестр областей, координацию галерей и блокировку прокрутки. [Пример инстансов](examples/instances.html) показывает две копии одного товара, быстрый просмотр, массив медиа и удаление. [Пример интеграции с виджетами](examples/widgets/snippet.js) показывает работу с шиной событий, фильтрацию по форме и `widgetId`, отписку и работу с клонами Splide. Пример ожидает список `data.images` в формате `{ large_url, small_url? }`.

### Галерея в повторяемом виджете

Для виджетов используйте отдельный `createScope(root)` и регистрируйте текущую ленту через `scope.gallery(photos)`. Одинаковые имена групп в разных контроллерах тогда независимы. У HTML-режима `auto.js` область группы — весь документ: без контроллеров задавайте уникальное имя для **каждого экземпляра виджета**, включая быстрый просмотр. Один ID товара или варианта не различает две его копии на странице.

Клоны слайдера и скрытые исходники нужно исключать из выборки. В примере клоны Splide помечены классом `.splide__slide--clone`, а исходники хранятся в `.js-product-all-images`.

```js
const gallery = scope.gallery(photos, {
  selector: 'a[data-nl-gallery]:not(.splide__slide--clone a):not(.js-product-all-images a)'
});
```

Селектор применяется и при открытии, и при `refresh()`. Скрытие через CSS само по себе не исключает ссылку: скрытые дополнительные фото могут быть частью галереи. Для других слайдеров используйте их маркер клона. Не удаляйте повторы по URL: два авторских слайда с одной картинкой могут иметь разные подписи. В `snippet.js` клик по клону открывает соответствующую исходную ссылку без добавления лишнего слайда.

После смены варианта выберите один способ обновления:

- Если виджет перестроил DOM текущей ленты, вызовите `gallery.refresh()` **после** вставки новых слайдов. При следующем открытии контроллер и так перечитает DOM; `refresh()` нужен для уже открытого окна.
- Если интеграция располагает готовым списком медиа, вызовите `gallery.setItems(items)`. Открытое окно обновится сразу, пустой список закроет его. В режиме массива открывайте галерею индексом; `snippet.js` также сопоставляет клики по фото с новым списком и не открывает устаревшие ссылки.

Перед удалением или заменой DOM вызовите `root.nanoLightboxCleanup()` из примера, затем удалите или замените разметку. После вставки запустите initializer снова. Cleanup закрывает галерею, освобождает прокрутку и отписывает EventBus; повторная инициализация сначала уничтожает прежнюю область. Само удаление узла без cleanup не является поддерживаемым способом уничтожения.

### Области и контроллеры

`createScope(root)` принимает DOM Element; повторный вызов возвращает существующую область. `getScope(root)` возвращает её или `undefined`. `scope.modal(dialog, options?)` регистрирует авторский `<dialog>`, `scope.gallery(container, options?)` — контейнер галерей. Элементы должны находиться в корне области; повторная регистрация элемента возвращает прежний контроллер без изменения настроек. Для изменения настроек используйте `setOptions`.

Каждый контроллер имеет `state` (`closed`, `opening`, `open`, `destroyed`), `dialog`, методы `open`, `close(reason?)`, `setOptions`, `on`, `off`, `destroy`. `open()` возвращает `Promise<boolean>`: `true` при открытии, `false` при отмене, уничтожении, пустом списке или ошибке. Ошибки открытия публикуются через `error`. Повторные вызовы во время открытия возвращают один Promise. `close` возвращает `false`, если закрытие отменено; остальные случаи возвращают `true`.

`modal.open(opener?)` принимает открывающий элемент. `gallery.open(indexOrLink?)` принимает индекс с нуля либо DOM-ссылку. В DOM-режиме имя `data-nl-gallery` объединяет ссылки только внутри контейнера контроллера; пустое имя при клике открывает одну ссылку. Программное `open(0)` без ссылки собирает все подходящие ссылки контейнера. Вложенные зарегистрированные контейнеры и области исключаются из родительской выборки. Локальная делегация поддерживает добавленные после регистрации ссылки, `data-nl-open="dialog-id"` и `data-nl-close`. Идентификаторы в HTML должны оставаться уникальными. `auto.js` пропускает зарегистрированные области.

Настройки: `closedby: 'any' | 'closerequest' | 'none'` (по умолчанию `any`), `returnFocus: boolean` (по умолчанию `false`, управляет только явным возвратом фокуса библиотекой), `scrollLock: boolean` (строгий лок, по умолчанию `false`), `labels`. Для галереи также `thumbs: boolean`, `selector` (по умолчанию `a[data-nl-gallery]`) и `items`, а также `theme`, `className`, `template`, `motion`, `transition` и `loop`. `setOptions` объединяет настройки и подписи; новые настройки применяются при следующем открытии. Кнопка закрытия работает при любом `closedby`.

Ключи `labels`: `close`, `previous`, `next`, `original`, `gallery`, `unavailable`, `slide`. Подписи по умолчанию английские. Контент, настройки и подписки независимы. Открытие следующей галереи закрывает предыдущую; отмена `beforeclose` отменяет переключение. Галерея допускается поверх модалки; закрытие или уничтожение родителя освобождает и её.

### Данные и события

```js
const gallery = scope.gallery(container, {
  items: [{ src: '/large.jpg', thumb: '/small.jpg', alt: 'Вид спереди' }]
});
gallery.on('open', () => console.log('Открыта'));
gallery.on('change', event => console.log(event.detail.item, event.detail.index));
await gallery.open(0);
gallery.setItems([{ src: '/other.jpg', caption: 'Новый вариант' }]);
```

Объекты медиа имеют поля `{ src, type?, embed?, caption?, alt?, thumb? }`. URL и видеосервисы проходят те же проверки, что в компактном API. В DOM-режиме используются `href`, `data-nl-type`, `data-nl-embed`, `data-nl-caption`, `data-nl-alt`, `data-nl-thumb` и вложенный `<img>`.

Методы галереи: `goTo(index)`, `next()`, `prev()`, `refresh()`, `setItems(items)`. На краях переход останавливается; некорректный индекс игнорируется. `refresh` перечитывает DOM, сохраняя выбранную ссылку или выбирая первую оставшуюся. `setItems` переключает контроллер в режим массива, копирует список и выбирает первый элемент. Пустой список принудительно закрывает окно. Для возврата к DOM установите `setOptions({ items: null })` перед следующим открытием. `index` и `items` доступны для чтения; `items` возвращает копии объектов.

`on(name, handler, { once?, signal? })` возвращает функцию отписки, `off(name, handler?)` снимает соответствующие подписки. События: `beforeopen`, `open`, `change`, `beforeclose`, `close`, `destroy`, `error`. Callback получает CustomEvent с `detail: { controller, scope, dialog, index, item, element, reason?, error? }`. `beforeopen` и `beforeclose` отменяются через `event.preventDefault()`. При первом показе идут `open`, затем `change`; подтверждение того же индекса после Scroll Snap не создаёт повторное событие. Подписки сохраняются между открытиями. `reason` у закрытия: `api`, `button`, `cancel`, `native`, `replace`, `parent`, `empty`, `destroy`, `error` либо пользовательская строка.

При нажатии Esc внутри верхнего scoped-диалога библиотека направляет запрос на закрытие в его контроллер. Удержание клавиши не повторяет запрос. Нативный `dialog.close()` и отправка формы `method="dialog"` закрывают окно сразу с причиной `native`. Браузер может отправить неотменяемый `cancel` для системного запроса на закрытие, например жеста «Назад» на мобильном. В таком запросе браузер определяет возможность отмены. [Спецификация CloseWatcher](https://html.spec.whatwg.org/multipage/interaction.html#close-watcher)

### TypeScript

Декларации входят в npm-пакет. Типы контроллеров, настроек и событий доступны из `nano-lightbox/instances`. Для обычного `<script>` добавьте в декларации приложения `import 'nano-lightbox/browser-build/nano-lightbox.min.js'`, чтобы типизировать `window.NanoLightbox`.

### Очистка

`scope.addCleanup(fn)` регистрирует внешнюю очистку и возвращает функцию снятия регистрации. Если шина событий сразу передаёт последнее событие при подписке, подготовьте состояние и зарегистрируйте `() => EventBus.unsubscribe(name, callback)` до вызова `subscribe`. В обработчике проверяйте источник события.

`scope.destroy()` уничтожает все контроллеры, выполняет все внешние cleanup, удаляет область из реестра. Ошибки внешних cleanup собираются в `AggregateError`, который выбрасывается после остальных очисток. Повторный destroy безопасен. `controller.destroy()` уничтожает только этот контроллер. Авторские диалоги остаются в DOM, созданные галереи удаляются; медиа, обработчики, observers, таймеры и блокировки освобождаются. Уничтожение и закрытие из-за пустого списка выполняются независимо от `beforeclose`.

Вызовите cleanup перед удалением или заменой виджета, затем повторно инициализируйте его после вставки. Скрытый виджет сохраняет свою область и подписки.

## Оформление и шаблоны галереи

Базовый вид — полноэкранная графитовая галерея: счётчик сверху, стрелки по краям кадра, подпись и миниатюры снизу. Пустое пространство вокруг медиа закрывает окно при `closedby="any"`; свайп или перетаскивание из изображения не закрывают его. Формы и меню по-прежнему используют вашу разметку `<dialog>` и CSS.

### Тема и CSS

```html
<div data-nl-theme="light" data-nl-class="product-gallery">
  <a href="/photo.jpg" data-nl-gallery="product">Посмотреть фото</a>
</div>
```

`data-nl-theme="dark"` (по умолчанию) или `light`, `data-nl-class` и `data-nl-template` читаются с открывающей ссылки либо ближайшего предка с соответствующим атрибутом. Каждый параметр наследуется независимо. Диалог создаётся в `body`, поэтому стили нужно адресовать его классу, а не вложенности в виджет.

```css
/* Подключите после стилей библиотеки. */
dialog.nl-gallery.product-gallery {
  --nl-surface: #f7f4ee;
  --nl-color: #27231e;
  --nl-muted: #655e55;
  --nl-control: rgb(0 0 0 / .04);
  --nl-control-hover: rgb(0 0 0 / .08);
  --nl-control-radius: 8px;
  --nl-gallery-padding: 24px;
  --nl-media-gutter: 56px;
}
```

`--nl-gallery-padding` задаёт отступ от края экрана (по умолчанию 16px с учётом safe area со всех сторон), `--nl-media-gutter` — горизонтальный отступ медиа (64px, до 600px — 0). Кнопки имеют область нажатия 44 × 44px. `--nl-duration` управляет анимацией окна. Для модалок остаются `--nl-surface`, `--nl-color`, `--nl-radius`, `--nl-padding`, `--nl-backdrop`; для меню также `--nl-drawer-width`.

Те же настройки доступны через оба API:

```js
await openGallery(link, { theme: 'light', className: 'product-gallery' });

const gallery = scope.gallery(container, {
  theme: 'light',
  className: 'product-gallery',
  template: '#product-template',
  thumbs: true
});
gallery.setOptions({ theme: 'dark', template: null }); // со следующего открытия
```

JS-настройки имеют приоритет над HTML-атрибутами. `template: null` возвращает базовую разметку, `className: ''` убирает пользовательские классы при следующем открытии.

### Галерея поверх страницы

Сделайте видимый блок ссылкой на первый кадр. Остальные кадры можно добавить скрытыми ссылками той же группы.

```html
<div data-nl-class="overlay-gallery" data-nl-transition="fade" data-nl-loop>
  <a href="/images/first.jpg" data-nl-gallery="lookbook">Открыть галерею</a>
  <a hidden href="/images/second.jpg" data-nl-gallery="lookbook" data-nl-alt="Второй кадр">Второй кадр</a>
</div>
```

```css
dialog.nl-gallery.overlay-gallery {
  --nl-surface: transparent;
  --nl-backdrop: rgb(18 21 29 / .68);
  --nl-media-width: 35rem;
  --nl-media-height: min(60dvh, 35rem);
  --nl-slide-duration: 300ms;
}
.overlay-gallery .nl-stage {
  width: min(100%, 720px);
  margin-inline-start: max(0px, calc((100% - 720px) / 4));
}
```

`--nl-media-width` и `--nl-media-height` ограничивают размеры изображений и видео внутри кадра. Медиа сохраняет пропорции. Оформление стрелок `.nl-previous`, `.nl-next` и крестика `.nl-dismiss` задаётся CSS. Собственные иконки можно передать в шаблоне. [Живой пример](examples/gallery.html#overlay-example) · [Стили примера](examples/example.css)

`data-nl-transition="fade"` или `transition: 'fade'` включает смену кадров через прозрачность. По умолчанию используется `slide` со Scroll Snap. В режиме `fade` работают стрелки, клавиатура, миниатюры и горизонтальный свайп. `--nl-slide-duration` задаёт длительность смены кадров, `--nl-duration` управляет открытием и закрытием окна. При включённом в системе уменьшении движения кадры меняются сразу.

`data-nl-loop` или `loop: true` включает переход с последнего кадра на первый и обратно для стрелок и клавиатуры, а в режиме `fade` также для свайпа. Значения `data-nl-loop="false"` и `loop: false` отключают циклическую навигацию.

### Собственная разметка

Передайте селектор `<template>` или сам `HTMLTemplateElement`. Для HTML-подключения достаточно `data-nl-template="#product-template"`. Шаблон клонируется при каждом открытии и перестроении галереи; исходный шаблон не изменяется.

```html
<template id="product-template">
  <div class="nl-toolbar">
    <span class="nl-count"></span>
    <button class="nl-dismiss"></button>
  </div>
  <div class="nl-stage">
    <div class="nl-track"></div>
    <button class="nl-previous"></button>
    <button class="nl-next"></button>
  </div>
  <div class="nl-footer"><span class="nl-caption"></span></div>
  <div class="nl-thumbs-slot"></div>
</template>
```

Обязательны ровно по одному `.nl-track`, `.nl-caption`, `.nl-count`, `.nl-dismiss`, `.nl-previous`, `.nl-next`. Последние три должны быть `<button>`; пустые кнопки получают стандартные SVG, собственные иконки или текст сохраняются. Библиотека задаёт доступные подписи кнопок, начальный фокус, счётчик и состояния disabled/hidden. `.nl-track` должен быть пустым: медиа создаёт и очищает библиотека. Подпись выводится как текст.

`.nl-thumbs-slot` — необязательное место для миниатюр, без него лента добавляется в конец диалога. `.nl-toolbar`, `.nl-stage` и `.nl-footer` — классы стандартной компоновки; для другой структуры задайте свой CSS через `className`. Авторские кнопки и ссылки можно добавлять рядом с обязательными частями. Избегайте фиксированных `id` внутри клонируемой разметки. Шаблон — доверенная разметка разработчика, а не строка с пользовательским HTML.

Неправильный шаблон отклоняется: `openGallery` возвращает rejected Promise (HTML-инициализация переходит по исходной ссылке), контроллер сообщает `error` и возвращает `false`, освобождая окно. Примеры светлой темы и боковой подписи находятся в [examples/gallery.html](examples/gallery.html).

## Размер и проверки

`npm run build` минифицирует ESM через esbuild, создаёт общие части и `dist/sizes.json`. Размеры суммируются по графу импортов, каждая загружаемая часть учитывается один раз. Для сценария модалки исключаются динамические импорты. Gzip с уровнем 9 рассчитывается отдельно для каждого HTTP-ресурса. Бюджет ядра включает общий модуль и точку входа `core.js`. Бюджет полной JS-поставки включает HTML-инициализацию, провайдеры и миниатюры, CSS учитывается отдельно.

```sh
npm test
npx playwright install chromium firefox webkit
npm run check
```

Сборка завершается ошибкой при превышении 2688 байт для ядра, 8512 байт для компактной полной JS-поставки или 2528 байт для суммы CSS-файлов ESM-поставки. Расширенный ESM-граф `instances` и самостоятельный script имеют отдельные лимиты по 10240 байт gzip. Размеры отражаются в `dist/sizes.json`. CI устанавливает три браузера и выполняет те же проверки.

Автотесты покрывают преобразование URL всех пяти сервисов и сохранение ключей, жизненный цикл медиа, фокус, прокрутку, закрытие диалога разными способами, переключение меню на desktop, синхронизацию слайдов и миниатюр. Сторонние плееры в браузерных тестах подменяются ответами, чтобы проверки не зависели от сети. Воспроизведение реальных роликов всех сервисов и прогоны на физических iPhone/Android остаются обязательной ручной проверкой перед выпуском.
