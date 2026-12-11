import './theme.js';
import { BookmarkSearch } from './search.js';
import { searchDefaults } from './search-settings.js';

const input = document.querySelector('#pattern');
const results = document.querySelector('#results');
const clearSearch = document.querySelector('#clear-search');
let searchVersion = 0;
let visibleQuery = '';
let selectedResult = null;

function selectResult(link) {
  if (selectedResult === link) return;
  selectedResult?.removeAttribute('aria-current');
  selectedResult = link;
  selectedResult?.setAttribute('aria-current', 'true');
}

function applyFontSize(size) {
  const style = document.documentElement.style;
  if (size === undefined) style.removeProperty('--popup-font-size');
  else style.setProperty('--popup-font-size', `${size}px`);
}

async function renderResults() {
  const version = ++searchVersion;
  const query = input.value.trim();
  clearSearch.hidden = !input.value;
  const matches = query ? await BookmarkSearch.find(query) : [];
  if (version !== searchVersion) return;
  const rows = document.createDocumentFragment();
  matches.forEach(item => {
    const link = document.createElement('a');
    link.href = item.url;
    link.title = item.title;
    const icon = document.createElement('img');
    const iconUrl = new URL(chrome.runtime.getURL('/_favicon/'));
    iconUrl.searchParams.set('pageUrl', item.url);
    iconUrl.searchParams.set('size', '32');
    icon.loading = 'lazy';
    icon.src = iconUrl.toString();
    icon.alt = '';
    const title = document.createElement('span');
    title.className = 'result-title';
    title.textContent = item.title;
    link.append(icon, title);
    link.addEventListener('click', event => {
      event.preventDefault();
      chrome.tabs.create({ url: item.url });
    });
    rows.append(link);
  });
  if (query && !matches.length) {
    const message = document.createElement('p');
    message.className = 'empty-state';
    message.textContent = '没有找到书签。';
    rows.append(message);
  }
  if (results.contains(document.activeElement)) input.focus();
  results.replaceChildren(rows);
  selectResult(results.querySelector('a'));
  results.hidden = !query;
  if (visibleQuery !== query) results.scrollTop = 0;
  visibleQuery = query;
}

input.addEventListener('input', renderResults);
clearSearch.addEventListener('click', () => {
  input.value = '';
  input.focus();
  renderResults();
});
input.addEventListener('keydown', event => {
  if (event.isComposing || input.value.trim() !== visibleQuery || !selectedResult) return;
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    (selectedResult.nextElementSibling || selectedResult).focus();
  } else if (event.key === 'Enter') {
    event.preventDefault();
    selectedResult.click();
  }
});
results.addEventListener('focusin', event => {
  selectResult(event.target.closest('a'));
});
results.addEventListener('keydown', event => {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  const next = event.key === 'ArrowDown' ? event.target.nextElementSibling : event.target.previousElementSibling;
  if (next) next.focus();
  else if (event.key === 'ArrowUp') input.focus();
});
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (changes.popupFontSize) applyFontSize(changes.popupFontSize.newValue);
  if (Object.keys(searchDefaults).some(key => key in changes)) renderResults();
});

const { popupFontSize } = await chrome.storage.local.get('popupFontSize');
applyFontSize(popupFontSize);
