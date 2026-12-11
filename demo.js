const scenes = [
  {
    duration: 5800,
    caption: '输入 d，查看实际的书签搜索结果。',
  },
  {
    duration: 6800,
    caption: '输入 kaifa，按 ↓ 选择「开发工具清单」，再按 Enter 打开。',
    query: 'kaifa',
    results: [['文', '开发文档'], ['工', '开发工具清单'], ['记', '开发笔记']],
    address: 'example.com/tools',
  },
  {
    duration: 6900,
    caption: '开启网址搜索后，输入 zhihu 即可找到相关书签。',
    query: 'zhihu',
    results: [['知', '知乎'], ['知', '知乎专栏'], ['知', '专栏文章']],
    address: 'zhuanlan.zhihu.com',
  },
];

const showcase = document.querySelector('.showcase');
const panel = document.querySelector('#preview-panel');
const tabs = [...document.querySelectorAll('.demo-tabs button')];
const controls = document.querySelector('#demo-controls');
const playbackButton = document.querySelector('#demo-playback');
const screenshot = document.querySelector('#real-screenshot');
const browser = document.querySelector('#demo-browser');
const caption = document.querySelector('#preview-caption');
const mode = document.querySelector('#preview-mode');
const query = document.querySelector('#demo-query');
const results = document.querySelector('#demo-results');
const key = document.querySelector('#demo-key');
const keySymbol = document.querySelector('#demo-key-symbol');
const keyAction = document.querySelector('#demo-key-action');
const address = document.querySelector('#demo-address');
const destinationName = document.querySelector('#destination-name');
const destinationAddress = document.querySelector('#destination-address');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const typingStart = 380;
const letterDuration = 145;
const resultInterval = 135;
let activeIndex = 0;
let elapsed = 0;
let previousFrame;
let frameId;
let playing = !reducedMotion.matches;
let showingPoster = false;
let rows = [];
let resultsStart;
let selectionTime;
let enterTime;
let openTime;

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function renderFrame() {
  const scene = scenes[activeIndex];
  showcase.style.setProperty('--progress', showingPoster ? 0 : elapsed / scene.duration);
  if (!scene.query) return;

  const typedLetters = Math.max(0, Math.floor((elapsed - typingStart) / letterDuration));
  setText(query, scene.query.slice(0, typedLetters));

  const selectedIndex = elapsed >= selectionTime ? 1 : 0;
  rows.forEach((row, index) => {
    const visible = elapsed >= resultsStart + index * resultInterval;
    row.toggleAttribute('data-visible', visible);
    row.toggleAttribute('data-selected', visible && index === selectedIndex);
  });

  const opened = elapsed >= openTime;
  const browserState = String(opened);
  if (browser.dataset.opened !== browserState) browser.dataset.opened = browserState;
  setText(address, opened ? scene.address : '新标签页');

  const showKey = !showingPoster && elapsed >= selectionTime && !opened;
  if (key.hidden === showKey) key.hidden = !showKey;
  if (showKey) {
    const pressingEnter = elapsed >= enterTime;
    setText(keySymbol, pressingEnter ? 'Enter' : '↓');
    setText(keyAction, pressingEnter ? '打开书签' : '选择下一项');
  }
}

function showScene(index) {
  activeIndex = index;
  elapsed = 0;
  showingPoster = !playing;
  const scene = scenes[index];
  const animated = Boolean(scene.query);

  tabs.forEach((tab, tabIndex) => {
    const active = tabIndex === index;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  });
  panel.setAttribute('aria-labelledby', tabs[index].id);
  screenshot.hidden = animated;
  browser.hidden = !animated;
  mode.textContent = animated ? '操作演示' : '实际截图';
  caption.textContent = scene.caption;

  if (animated) {
    rows = scene.results.map(([icon, title]) => {
      const row = document.createElement('li');
      const badge = document.createElement('span');
      badge.className = 'result-icon';
      badge.textContent = icon;
      row.append(badge, title);
      return row;
    });
    results.replaceChildren(...rows);
    destinationName.textContent = scene.results[1][1];
    destinationAddress.textContent = scene.address;
    resultsStart = typingStart + scene.query.length * letterDuration + 260;
    selectionTime = resultsStart + rows.length * resultInterval + 620;
    enterTime = selectionTime + 730;
    openTime = enterTime + 510;
    if (showingPoster) elapsed = selectionTime - 1;
  }
  renderFrame();
}

function tick(now) {
  if (previousFrame !== undefined) elapsed += now - previousFrame;
  previousFrame = now;
  if (elapsed >= scenes[activeIndex].duration) {
    showScene((activeIndex + 1) % scenes.length);
  } else {
    renderFrame();
  }
  frameId = requestAnimationFrame(tick);
}

function setPlaying(value) {
  playing = value;
  showcase.dataset.paused = String(!playing);
  playbackButton.textContent = playing ? '暂停' : '播放';
  playbackButton.setAttribute('aria-label', playing ? '暂停演示' : '播放演示');
  cancelAnimationFrame(frameId);
  previousFrame = undefined;
  if (playing && showingPoster) showScene(activeIndex);
  if (playing) frameId = requestAnimationFrame(tick);
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => showScene(index));
  tab.addEventListener('keydown', (event) => {
    let nextIndex;
    switch (event.key) {
      case 'ArrowLeft': nextIndex = (index + tabs.length - 1) % tabs.length; break;
      case 'ArrowRight': nextIndex = (index + 1) % tabs.length; break;
      case 'Home': nextIndex = 0; break;
      case 'End': nextIndex = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    showScene(nextIndex);
    tabs[nextIndex].focus();
  });
});

playbackButton.addEventListener('click', () => setPlaying(!playing));
reducedMotion.addEventListener('change', (event) => {
  if (event.matches) setPlaying(false);
});
document.addEventListener('visibilitychange', () => {
  previousFrame = undefined;
});

showScene(0);
controls.hidden = false;
setPlaying(playing);
