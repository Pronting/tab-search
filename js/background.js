import { BookmarkSearch } from './search.js';

chrome.omnibox.setDefaultSuggestion({ description: '随处可达' });
let latestQuery = '';
let firstResult = null;
function escapeDescription(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
chrome.omnibox.onInputChanged.addListener(async (query, suggest) => {
  latestQuery = query;
  firstResult = null;
  const results = await BookmarkSearch.find(query);
  if (query !== latestQuery) return;
  firstResult = results[0] || null;
  chrome.omnibox.setDefaultSuggestion({ description: firstResult ? escapeDescription(firstResult.title + ' - ' + firstResult.url) : '没有找到书签，按 Enter 搜索网页' });
  suggest(results.slice(1, 6).map(item => ({ content: item.url, description: escapeDescription(item.title + ' - ' + item.url) })));
});
chrome.omnibox.onInputEntered.addListener((value, disposition) => {
  const url = value === latestQuery ? (firstResult ? firstResult.url : 'https://www.google.com/search?q=' + encodeURIComponent(value)) : value;
  if (disposition === 'currentTab') chrome.tabs.update({ url });
  else chrome.tabs.create({ url, active: disposition !== 'newBackgroundTab' });
});
