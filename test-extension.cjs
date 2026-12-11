const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert');
const { mkdirSync, mkdtempSync } = require('node:fs');

async function measurePopup(page, query, expectedCount) {
  await page.evaluate(value => {
    const popup = chrome.extension.getViews({ type: 'popup' })[0];
    const input = popup.document.querySelector('#pattern');
    input.value = value;
    input.dispatchEvent(new popup.Event('input', { bubbles: true }));
  }, query);
  await page.waitForFunction(count => {
    const popup = chrome.extension.getViews({ type: 'popup' })[0];
    return popup.document.querySelectorAll('#results a').length === count &&
      Math.abs(popup.innerHeight - popup.document.body.offsetHeight) <= 1 &&
      Math.abs(popup.innerWidth - popup.document.body.offsetWidth) <= 1;
  }, expectedCount);
  return page.evaluate(() => {
    const popup = chrome.extension.getViews({ type: 'popup' })[0];
    const results = popup.document.querySelector('#results');
    return {
      width: popup.innerWidth,
      height: popup.innerHeight,
      rowHeight: results.querySelector('a')?.getBoundingClientRect().height,
      resultsHeight: results.offsetHeight,
      scrollHeight: results.scrollHeight,
      scrollbar: popup.getComputedStyle(results).scrollbarWidth,
      theme: popup.getComputedStyle(popup.document.documentElement).colorScheme,
      fontSize: popup.getComputedStyle(popup.document.querySelector('#pattern')).fontSize
    };
  });
}

let context;
(async () => {
  const extensionPath = __dirname;
  const profileRoot = path.join(extensionPath, '.test-profile');
  mkdirSync(profileRoot, { recursive: true });
  const profile = mkdtempSync(path.join(profileRoot, 'run-'));
  context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    executablePath: process.env.TAB_SEARCH_CHROMIUM,
    headless: true,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`]
  });
  let worker = context.serviceWorkers()[0];
  if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 10000 });
  const extensionId = new URL(worker.url()).host;
  const parentTitle = await worker.evaluate(async () => {
    const folder = await chrome.bookmarks.create({ title: '测试文件夹' });
    const child = await chrome.bookmarks.create({ parentId: folder.id, title: '子文件夹' });
    await chrome.bookmarks.create({ parentId: child.id, title: '北京大学', url: 'https://example.com/beijing' });
    await chrome.bookmarks.create({ title: '上海交通大学', url: 'https://example.com/shanghai' });
    await chrome.bookmarks.create({ title: 'Apollo', url: 'https://example.com/apollo' });
    await chrome.bookmarks.create({ title: 'Langchain + rag 全流程', url: 'https://example.com/sd-features' });
    await chrome.bookmarks.create({ title: 'Hello World', url: 'https://example.com/welcome' });
    await chrome.bookmarks.create({ title: '服务指南', url: 'https://example.com/help/hello-world' });
    await chrome.bookmarks.create({
      title: '项目文档',
      url: 'https://docs.example.net/unique-route?mode=preview#setup'
    });
    await chrome.bookmarks.create({ title: '', url: 'https://empty.example.net/hidden-bookmark' });
    for (const [title, url] of [
      ['网上共青团·智慧团建', 'https://zhtj.youth.cn/zhtj/'],
      ['知乎精选', 'https://news.example.net/selected'],
      ['镜像站资料', 'https://myzhihu.com/guide'],
      ['开发札记', 'https://www.zhihu.com/question/1'],
      ['专栏文章', 'https://zhuanlan.zhihu.com/p/2'],
      ['zhihu', 'https://title.example.net/']
    ]) {
      await chrome.bookmarks.create({ title, url });
    }
    for (const [index, title] of [
      'opc-dashboard-test',
      'opc-dashboard-dev',
      'opc-dashboard-testing',
      'test-dashboard-opc',
      'opcx-dashboard-test',
      'OPC-TEST',
      'opc-test 发布记录',
      '开发环境 opc-test'
    ].entries()) {
      await chrome.bookmarks.create({ title, url: `https://example.com/bookmark/${index}` });
    }
    await chrome.bookmarks.create({ title: '运维入口', url: 'https://example.com/opc-test' });
    for (let index = 1; index <= 12; index++) {
      await chrome.bookmarks.create({ title: `GitLab 项目 ${index}`, url: `https://example.com/gitlab/projects/${index}` });
    }
    await chrome.bookmarks.create({ title: 'GitLab', url: 'https://example.com/dev' });
    const [parent] = await chrome.bookmarks.get(folder.parentId);
    return parent.title;
  });
  const page = await context.newPage();
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto(`chrome-extension://${extensionId}/popup.html`);
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'dark');
  const search = page.locator('#pattern');
  assert.equal(await search.getAttribute('placeholder'), '随处可达');
  assert.equal(await page.getByRole('button', { name: '设置' }).count(), 0);
  assert.equal(await search.evaluate(element => element === document.activeElement), true);
  await page.locator('#pattern').fill('beijingdaxue');
  await page.getByText('北京大学').waitFor();
  const icon = page.locator('#results a').first().locator('img');
  await page.waitForFunction(() => document.querySelector('#results img')?.naturalWidth > 0);
  assert.equal(await icon.evaluate(image => new URL(image.src).searchParams.get('pageUrl')), 'https://example.com/beijing');
  await page.locator('#pattern').fill('shjtdx');
  await page.getByText('上海交通大学').waitFor();
  await search.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement.querySelector('.result-title')?.textContent), '上海交通大学');
  await page.keyboard.press('ArrowUp');
  assert.equal(await search.evaluate(element => element === document.activeElement), true);
  await search.fill('大学');
  await page.getByRole('link', { name: '北京大学' }).waitFor();
  await page.getByRole('link', { name: '上海交通大学' }).waitFor();
  const selection = page.locator('#results a[aria-current="true"]');
  const selectionStyle = () => selection.evaluate(link => {
    const { backgroundColor, outlineStyle } = getComputedStyle(link);
    return { backgroundColor, outlineStyle };
  });
  assert.equal(await selection.textContent(), '北京大学');
  const defaultStyle = await selectionStyle();
  assert.notEqual(defaultStyle.backgroundColor, 'rgba(0, 0, 0, 0)');
  assert.equal(defaultStyle.outlineStyle, 'none');
  await search.press('ArrowDown');
  assert.equal(await selection.textContent(), '上海交通大学');
  assert.deepEqual(await selectionStyle(), defaultStyle);
  await page.keyboard.press('ArrowUp');
  assert.equal(await selection.textContent(), '北京大学');
  assert.deepEqual(await selectionStyle(), defaultStyle);
  await search.fill('hello');
  const resultLinks = page.locator('#results a');
  const resultTitles = resultLinks.locator('.result-title');
  await resultLinks.getByText('Hello World', { exact: true }).waitFor();
  assert.deepEqual(await resultTitles.allTextContents(), ['Hello World']);
  await search.fill('sdf');
  await page.getByText('没有找到书签。').waitFor();
  assert.equal(await resultLinks.count(), 0);
  await search.fill('opc-test');
  await page.getByRole('link', { name: 'OPC-TEST', exact: true }).waitFor();
  assert.deepEqual(await resultTitles.allTextContents(), [
    'OPC-TEST', 'opc-test 发布记录', '开发环境 opc-test', 'opc-dashboard-test'
  ]);
  await search.fill('opc test');
  await page.getByRole('link', { name: 'opc-dashboard-test', exact: true }).waitFor();
  await search.fill('gitlab');
  await page.getByRole('link', { name: 'GitLab', exact: true }).waitFor();
  assert.equal(await resultLinks.first().textContent(), 'GitLab');
  assert.equal(await resultLinks.count(), 13);
  const resultRegion = page.getByRole('region', { name: '搜索结果' });
  await resultRegion.hover();
  await page.mouse.wheel(0, 500);
  await page.waitForFunction(() => {
    const results = document.querySelector('#results');
    return results.scrollTop > 0 && results.scrollTop + results.clientHeight >= results.scrollHeight - 1;
  });
  await page.getByRole('button', { name: '清除搜索' }).click();
  assert.equal(await search.inputValue(), '');
  assert.equal(await search.evaluate(element => element === document.activeElement), true);
  await resultRegion.waitFor({ state: 'hidden' });
  const optionsOpened = context.waitForEvent('page');
  await worker.evaluate(() => chrome.runtime.openOptionsPage());
  const options = await optionsOpened;
  await options.getByRole('heading', { name: '屏蔽书签文件夹' }).waitFor();
  const urlSearch = options.getByRole('switch', { name: '网址搜索' });
  const urlScope = options.getByRole('combobox', { name: '检索范围' });
  const projectBookmark = page.getByRole('link', { name: '项目文档', exact: true });
  const noResults = page.getByText('没有找到书签。');
  await options.locator('#url-search-enabled:enabled').waitFor();
  assert.equal(await urlSearch.isChecked(), false);
  assert.equal(await urlScope.isVisible(), false);
  const untitledMatches = await page.evaluate(async () => {
    const { BookmarkSearch } = await import('./js/search.js');
    return BookmarkSearch.find('hidden-bookmark');
  });
  assert.deepEqual(untitledMatches, []);
  await search.fill('unique-route');
  await noResults.waitFor();
  await urlSearch.check();
  assert.equal(await urlScope.inputValue(), 'domain');
  await search.fill('docs.example.net');
  await projectBookmark.waitFor();
  await search.fill('unique-route');
  await noResults.waitFor();
  await urlScope.selectOption('domain-uri');
  await projectBookmark.waitFor();
  const uriMatches = await page.evaluate(async () => {
    const { BookmarkSearch } = await import('./js/search.js');
    const queries = ['mode=preview', '#setup', 'https://docs.example.net/unique-route?mode=preview#setup'];
    return Promise.all(queries.map(async query => (await BookmarkSearch.find(query))[0]?.title));
  });
  assert.deepEqual(uriMatches, ['项目文档', '项目文档', '项目文档']);
  await options.reload();
  await options.locator('#url-search-enabled:enabled').waitFor();
  assert.equal(await urlSearch.isChecked(), true);
  assert.equal(await urlScope.inputValue(), 'domain-uri');
  await urlSearch.uncheck();
  await noResults.waitFor();
  assert.equal(await urlScope.isVisible(), false);
  await search.fill('zhihu');
  await page.getByRole('link', { name: '网上共青团·智慧团建' }).waitFor();
  assert.deepEqual(await resultTitles.allTextContents(), ['zhihu', '知乎精选', '网上共青团·智慧团建']);
  const midSyllableMatches = await page.evaluate(async () => {
    const { BookmarkSearch } = await import('./js/search.js');
    return (await BookmarkSearch.find('hihu')).map(item => item.title);
  });
  assert.deepEqual(midSyllableMatches, ['zhihu']);

  await urlSearch.check();
  await urlScope.selectOption('domain');
  await page.getByRole('link', { name: '开发札记' }).waitFor();
  assert.deepEqual(await resultTitles.allTextContents(), [
    'zhihu', '开发札记', '专栏文章', '知乎精选', '网上共青团·智慧团建', '镜像站资料'
  ]);
  await search.fill('zhihu.com');
  await page.getByRole('link', { name: '开发札记' }).waitFor();
  assert.deepEqual(await resultTitles.allTextContents(), ['开发札记', '专栏文章', '镜像站资料']);
  await urlSearch.uncheck();
  await search.fill('项目文档');
  await projectBookmark.waitFor();
  const theme = options.getByRole('combobox', { name: '界面主题' });
  assert.equal(await theme.inputValue(), 'dark');
  await theme.selectOption('light');
  await options.waitForFunction(() => getComputedStyle(document.documentElement).colorScheme === 'light');
  await page.waitForFunction(() => getComputedStyle(document.documentElement).colorScheme === 'light');
  const pinyin = options.getByRole('switch', { name: '拼音搜索' });
  assert.equal(await pinyin.isChecked(), true);
  await search.fill('shjtdx');
  await page.getByRole('link', { name: '上海交通大学' }).waitFor();
  await pinyin.uncheck();
  await options.getByRole('status').getByText('已保存').waitFor();
  await page.getByText('没有找到书签。').waitFor();
  await search.fill('上海');
  await page.getByRole('link', { name: '上海交通大学' }).waitFor();
  const fontSize = options.getByRole('spinbutton', { name: '弹窗字号' });
  assert.equal(await fontSize.inputValue(), '16');
  await fontSize.fill('22');
  await fontSize.press('Enter');
  await page.waitForFunction(() => {
    const input = document.querySelector('#pattern');
    const result = document.querySelector('.result-title');
    return getComputedStyle(input).fontSize === '22px' && getComputedStyle(result).fontSize === '22px';
  });
  await options.reload();
  await options.locator('#pinyin-enabled:enabled').waitFor();
  assert.equal(await pinyin.isChecked(), false);
  assert.equal(await fontSize.inputValue(), '22');
  assert.equal(await theme.inputValue(), 'light');
  await search.fill('shjtdx');
  await page.getByText('没有找到书签。').waitFor();
  await pinyin.check();
  await page.getByRole('link', { name: '上海交通大学' }).waitFor();
  const expandParent = options.getByRole('button', { name: `展开 ${parentTitle}`, exact: true });
  const excludedFolder = options.getByRole('checkbox', { name: '测试文件夹', exact: true });
  await expandParent.waitFor();
  assert.equal(await excludedFolder.isVisible(), false);
  await expandParent.press('Enter');
  await excludedFolder.waitFor();
  const childFolder = options.getByRole('checkbox', { name: '子文件夹', exact: true });
  assert.equal(await childFolder.isVisible(), false);
  await options.getByRole('button', { name: '展开 测试文件夹', exact: true }).click();
  await childFolder.waitFor();
  await options.getByRole('button', { name: '收起 测试文件夹', exact: true }).click();
  assert.equal(await childFolder.isVisible(), false);
  assert.equal(await excludedFolder.isChecked(), false);
  await excludedFolder.check();
  await options.getByRole('status').getByText('已保存').waitFor();
  await search.fill('北京');
  await page.getByText('没有找到书签。').waitFor();
  const matches = await page.evaluate(async () => (await import('./js/search.js')).BookmarkSearch.find('beijing'));
  assert.equal(matches.length, 0);
  await options.reload();
  await expandParent.waitFor();
  assert.equal(await excludedFolder.isVisible(), false);
  await expandParent.click();
  const saved = await excludedFolder.isChecked();
  assert.equal(saved, true);
  await excludedFolder.uncheck();
  await options.getByRole('status').getByText('已保存').waitFor();
  await page.getByText('北京大学').waitFor();
  await worker.evaluate(() => chrome.action.openPopup());
  await options.waitForFunction(() => chrome.extension.getViews({ type: 'popup' })[0]?.document.querySelector('#pattern'));
  const empty = await measurePopup(options, '', 0);
  const filled = await measurePopup(options, 'gitlab', 13);
  const single = await measurePopup(options, 'GitLab 项目 12', 1);
  const cleared = await measurePopup(options, '', 0);
  assert.equal(filled.scrollbar, 'none');
  assert.equal(filled.theme, 'light');
  assert.equal(filled.fontSize, '22px');
  assert.equal(filled.resultsHeight, 390);
  assert.ok(filled.scrollHeight > filled.resultsHeight);
  assert.ok(empty.height < single.height && single.height < filled.height);
  assert.equal(cleared.height, empty.height);
  await options.evaluate(() => chrome.storage.local.set({ popupFontSize: 12 }));
  await options.waitForFunction(() => {
    const popup = chrome.extension.getViews({ type: 'popup' })[0];
    return popup.getComputedStyle(popup.document.querySelector('#pattern')).fontSize === '12px';
  });
  const compact = await measurePopup(options, 'gitlab', 13);
  assert.ok(compact.width < filled.width);
  assert.ok(compact.rowHeight < filled.rowHeight);
  assert.equal(compact.scrollbar, 'none');
  console.log('扩展搜索与文件夹设置验证通过');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await context?.close();
});
