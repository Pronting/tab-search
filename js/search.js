import { pinyin as toPinyin } from '../node_modules/pinyin-pro/dist/esm/index.mjs';
import { searchDefaults } from './search-settings.js';

function titleScore(title, query) {
  const normalized = title.trim().toLowerCase().replace(/\s+/g, ' ');
  if (normalized === query) return 1000;
  const position = normalized.indexOf(query);
  if (position === -1) return 0;
  const coverage = query.length / normalized.length;
  return (position === 0 ? 240 : 160) + 40 * coverage;
}

function splitKeywords(text) {
  return text.split(/[\s._-]+/u).filter(Boolean);
}

function orderedTitleScore(title, keywords) {
  if (keywords.length < 2) return 0;
  const titleKeywords = splitKeywords(title.toLowerCase());
  let nextKeyword = 0;
  for (const keyword of titleKeywords) {
    if (keyword !== keywords[nextKeyword]) continue;
    nextKeyword++;
    if (nextKeyword === keywords.length) return keywords.length / titleKeywords.length;
  }
  return 0;
}

function pinyinScore(title, query) {
  if (!/\p{Script=Han}/u.test(title)) return 0;
  const syllables = toPinyin(title.toLowerCase(), { toneType: 'none', type: 'array' })
    .map(part => part.replace(/\s+/g, ''))
    .filter(Boolean);
  const full = syllables.join('');
  if (full === query) return 100;

  const boundaries = new Set([0]);
  let end = 0;
  for (const syllable of syllables) {
    end += syllable.length;
    boundaries.add(end);
  }

  let prefixMatch = false;
  for (const start of boundaries) {
    if (!full.startsWith(query, start)) continue;
    if (boundaries.has(start + query.length)) return 80;
    prefixMatch = true;
  }

  const initials = syllables.map(part => part[0]).join('');
  if (initials === query) return 60;
  if (initials.includes(query)) return 40;
  return prefixMatch ? 20 : 0;
}

function urlSearchText(url, scope) {
  if (!URL.canParse(url)) return '';
  const { hostname, pathname, search, hash } = new URL(url);
  if (!hostname) return '';
  const text = scope === 'domain-uri' ? hostname + pathname + search + hash : hostname;
  return text.toLowerCase();
}

function urlScore(url, query, scope) {
  if (!query) return 0;
  const normalized = urlSearchText(url, scope);
  if (normalized === query) return 400;
  if (!normalized.includes(query)) return 0;

  const hostname = new URL(url).hostname.toLowerCase().replace(/\.$/, '');
  const fullDomainMatch = hostname === query || hostname.endsWith(`.${query}`) ||
    hostname.split('.').includes(query);
  return fullDomainMatch ? 320 : 8;
}

export const BookmarkSearch = {
  async tree() {
    return chrome.bookmarks.getTree();
  },
  async find(query) {
    const term = query.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!term) return [];
    const pinyinTerm = term.replace(/ /g, '');
    const keywords = splitKeywords(term);
    const [tree, settings] = await Promise.all([
      this.tree(), chrome.storage.local.get(searchDefaults)
    ]);
    const excluded = new Set(settings.excludedFolders);
    const { urlSearchEnabled, urlSearchScope } = settings;
    const urlTerm = urlSearchEnabled ? urlSearchText(query.trim(), urlSearchScope) || term : '';
    const results = [];
    function visit(node) {
      if (excluded.has(node.id)) return;
      if (node.url) {
        const title = node.title || '';
        const textScore = titleScore(title, term) || (settings.pinyinEnabled ? pinyinScore(title, pinyinTerm) : 0);
        const addressScore = urlScore(node.url, urlTerm, urlSearchScope);
        const score = Math.max(textScore, addressScore) || orderedTitleScore(title, keywords);
        const secondaryScore = Math.min(textScore, addressScore);
        if (score > 0) results.push({ title: title || node.url, url: node.url, score, secondaryScore });
      } else if (node.children) {
        node.children.forEach(visit);
      }
    }
    tree.forEach(visit);
    return results.sort((first, second) => second.score - first.score || second.secondaryScore - first.secondaryScore)
      .map(({ title, url }) => ({ title, url }));
  }
};
