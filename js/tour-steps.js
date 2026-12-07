// Tour scripts for the Reader and Editor modes. Titles and texts are Russian source strings, translated on render.
// A step with `route` returning null is skipped (for example, when the user has no texts yet).
import { getTexts } from './store.js';
import { mountLevelsDemo, mountTapDemo, mountAutoDemo } from './tour-demos.js';

const READER_ROUTE = '#/reader';
const EDITOR_ROUTE = '#/editor';

const firstTextId = () => getTexts()[0]?.id ?? null;
const onReader = () => READER_ROUTE;
const onEditor = () => EDITOR_ROUTE;
const onLesson = () => (firstTextId() ? `#/reader/${firstTextId()}` : null);
const onMarkup = () => (firstTextId() ? `#/editor/${firstTextId()}` : null);

/**
 * @typedef {Object} TourStep
 * @property {string} title
 * @property {string} text
 * @property {() => string|null} [route] hash the step lives on
 * @property {string} [target] CSS selector to highlight; without it the card is centered
 * @property {'bottom'|'top'|'right'|'left'} [side] preferred popover side
 * @property {number} [pad] spotlight padding around the target, px
 * @property {(el: HTMLElement) => (() => void)|void} [demo] mounts a looping animation, may return a cleanup
 * @property {{ main: string, orbit: string[] }} [hero] animated emoji illustration
 * @property {boolean} [celebrate] confetti when the step opens
 */

/** @type {TourStep[]} */
const READER_STEPS = [
  {
    route: onReader,
    hero: { main: '📖', orbit: ['🌳', '🐈', '⛓️'] },
    title: 'Добро пожаловать в «Читатель»',
    text: 'Здесь тексты учат наизусть: от полного текста до пересказа по памяти. Покажем всё за минуту.',
  },
  {
    route: onReader,
    target: '.tabbar',
    title: 'Вкладки режимов',
    text: '«Читатель» — учить, «Редактор» — готовить тексты, «Статистика» — следить за прогрессом.',
  },
  {
    route: onReader,
    target: '[data-tour="sections"]',
    title: 'Казахская литература',
    text: 'Готовые стихотворения классиков по разделам. Выберите автора и начните учить.',
  },
  {
    route: onReader,
    target: '#header-search',
    pad: 4,
    title: 'Быстрый поиск',
    text: 'Введите имя автора или строчку — найдём текст в каталоге и среди ваших.',
  },
  {
    route: onReader,
    target: '[data-tour="my-text"]',
    title: 'Ваши тексты',
    text: 'Кольцо показывает, сколько уже выучено, а метка — какой уровень следующий.',
  },
  {
    route: onLesson,
    target: '[data-tour="levels"]',
    demo: mountLevelsDemo,
    title: '4 уровня запоминания',
    text: 'Сначала читаете целиком, потом слова превращаются в подсказки и постепенно исчезают. Забыли слово — нажмите на подсказку.',
  },
  {
    route: onLesson,
    target: '[data-tour="continue"]',
    title: 'Продолжить с нужного места',
    text: 'Кнопка сама откроет уровень, на котором вы остановились. Кольцо рядом — общий прогресс.',
  },
  {
    route: onLesson,
    target: '[data-tour="games"]',
    title: 'Бонус-игры',
    text: '«Выбери слово», «Напиши слово» и «Собери фразу» закрепляют текст в игровой форме.',
  },
  {
    hero: { main: '🎉', orbit: ['⭐', '🏆', '✨'] },
    celebrate: true,
    title: 'Готово!',
    text: 'Начните с первого уровня. Повторить подсказки можно кнопкой «Как это работает».',
  },
];

/** @type {TourStep[]} */
const EDITOR_STEPS = [
  {
    route: onEditor,
    hero: { main: '✍️', orbit: ['😀', '🖼️', '🫥'] },
    title: 'Добро пожаловать в «Редактор»',
    text: 'Здесь любой текст превращается в набор подсказок: эмодзи, картинки и пропуски. Так его легче запомнить.',
  },
  {
    route: onEditor,
    target: '[data-tour="editor-new"]',
    title: 'Новый текст',
    text: 'Вставьте стихотворение, речь или определение — или наберите вручную.',
  },
  {
    route: onEditor,
    target: '[data-tour="editor-photo"]',
    title: 'Текст с фото',
    text: 'Сфотографируйте страницу книги: текст распознается сам — на русском, казахском или английском.',
  },
  {
    route: onEditor,
    target: '[data-tour="editor-card"]',
    title: 'Карточка текста',
    text: '«Разметить» — добавить подсказки, «Текст» — исправить, «Учить» — перейти к уровням.',
  },
  {
    route: onEditor,
    target: '[data-tour="backup"]',
    title: 'Резервная копия',
    text: 'Тексты хранятся только в этом браузере. Сохраните их в файл, чтобы не потерять или перенести на другое устройство.',
  },
  {
    route: onMarkup,
    target: '[data-tour="mark-text"]',
    demo: mountTapDemo,
    title: 'Нажмите на любое слово',
    text: 'Замените его эмодзи, картинкой из интернета или скройте — в «Читателе» оно станет подсказкой.',
  },
  {
    route: onMarkup,
    target: '[data-tour="auto"]',
    demo: mountAutoDemo,
    title: 'Авто-замена',
    text: 'Подберём ключевые слова и заменим их сами. Не понравилось — одно нажатие «Отменить».',
  },
  {
    route: onMarkup,
    target: '[data-tour="learn"]',
    title: 'Переходите к заучиванию',
    text: 'Когда подсказки готовы, нажмите «Учить» — откроются уровни в «Читателе».',
  },
  {
    hero: { main: '🚀', orbit: ['😀', '🖼️', '✨'] },
    celebrate: true,
    title: 'Всё готово!',
    text: 'Добавьте свой текст и разметьте его. Повторить подсказки можно кнопкой «Как это работает».',
  },
];

export const TOURS = Object.freeze({
  reader: { id: 'reader', steps: READER_STEPS, finishLabel: 'Начать учить' },
  editor: { id: 'editor', steps: EDITOR_STEPS, finishLabel: 'Понятно' },
});
