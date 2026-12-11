import { themePreference } from './theme.js';
import { searchDefaults } from './search-settings.js';

const [tree, settings, theme] = await Promise.all([
  chrome.bookmarks.getTree(),
  chrome.storage.local.get({ ...searchDefaults, popupFontSize: 16 }),
  themePreference
]);
const excluded = new Set(settings.excludedFolders);
const folders = document.querySelector('#folders');
const status = document.querySelector('#save-status');
const pinyinEnabled = document.querySelector('#pinyin-enabled');
const urlSearchEnabled = document.querySelector('#url-search-enabled');
const urlSearchScope = document.querySelector('#url-search-scope');
const urlScopeRow = document.querySelector('#url-scope-row');
const fontSize = document.querySelector('#popup-font-size');
const themeChoice = document.querySelector('#theme-choice');
themeChoice.value = theme;
themeChoice.disabled = false;
pinyinEnabled.checked = settings.pinyinEnabled;
pinyinEnabled.disabled = false;
urlSearchEnabled.checked = settings.urlSearchEnabled;
urlSearchEnabled.disabled = false;
urlSearchScope.value = settings.urlSearchScope;
urlScopeRow.hidden = !urlSearchEnabled.checked;
fontSize.valueAsNumber = settings.popupFontSize;
fontSize.disabled = false;

function createFolderToggle(title, children) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'folder-toggle';
  button.setAttribute('aria-controls', children.id);

  function setExpanded(expanded) {
    children.hidden = !expanded;
    button.setAttribute('aria-expanded', String(expanded));
    button.setAttribute('aria-label', `${expanded ? '收起' : '展开'} ${title}`);
  }

  setExpanded(false);
  button.addEventListener('click', () => setExpanded(children.hidden));
  return button;
}

function renderFolders(nodes) {
  const list = document.createElement('ul');
  list.className = 'folder-list';
  for (const node of nodes) {
    if (node.url) continue;
    const item = document.createElement('li');
    const row = document.createElement('div');
    row.className = 'folder-row';
    const title = node.title || '未命名文件夹';
    const label = document.createElement('label');
    const name = document.createElement('span');
    name.textContent = title;
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = excluded.has(node.id);
    checkbox.value = node.id;
    label.append(name, checkbox);
    item.append(row);
    const children = renderFolders(node.children || []);
    if (children.childElementCount) {
      children.id = `folder-children-${node.id}`;
      row.append(createFolderToggle(title, children));
      item.append(children);
    }
    row.append(label);
    list.append(item);
  }
  return list;
}

const list = renderFolders(tree[0].children);
folders.append(list);
folders.setAttribute('aria-busy', 'false');
status.textContent = list.childElementCount ? '' : '没有可设置的书签文件夹。';

let saveVersion = 0;
async function saveSettings(values) {
  const version = ++saveVersion;
  status.textContent = '正在保存…';
  await chrome.storage.local.set(values);
  if (version === saveVersion) status.textContent = '已保存';
}

themeChoice.addEventListener('change', () => saveSettings({ theme: themeChoice.value }));
pinyinEnabled.addEventListener('change', () => saveSettings({ pinyinEnabled: pinyinEnabled.checked }));
urlSearchEnabled.addEventListener('change', () => {
  urlScopeRow.hidden = !urlSearchEnabled.checked;
  return saveSettings({ urlSearchEnabled: urlSearchEnabled.checked });
});
urlSearchScope.addEventListener('change', () => saveSettings({ urlSearchScope: urlSearchScope.value }));
fontSize.addEventListener('change', () => {
  if (fontSize.reportValidity()) return saveSettings({ popupFontSize: fontSize.valueAsNumber });
});
fontSize.addEventListener('keydown', event => {
  if (event.key === 'Enter') fontSize.blur();
});
folders.addEventListener('change', event => {
  const checkbox = event.target;
  if (checkbox.checked) excluded.add(checkbox.value);
  else excluded.delete(checkbox.value);
  return saveSettings({ excludedFolders: Array.from(excluded) });
});
