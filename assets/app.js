(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const labels = { reading: 'Reading', streaming: 'Streaming', gaming: 'Gaming' };
  const normalize = value => String(value ?? '').normalize('NFKD')
    .replace(/[\u0300-\u036f\u200b\u2060\ufe0f]/g, '')
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const words = value => normalize(value).split(' ').filter(Boolean).slice(0, 24);
  const catalog = (window.ACEZ_CATALOG ?? []).filter(item =>
    Object.hasOwn(labels, item.cat) && /^r-\d+$/.test(item.id));
  const records = catalog.map(item => ({
    ...item,
    normalizedName: normalize(item.name),
    normalizedSection: normalize(item.section),
    normalizedText: normalize([item.text, ...item.urls, item.section, labels[item.cat]].join(' ')),
    nameWords: words(item.name),
  }));
  const byId = new Map(records.map(item => [`${item.cat}:${item.id}`, item]));

  function nearMatch(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    if (a.length === b.length) {
      const differences = [];
      for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) differences.push(i);
        if (differences.length > 2) return false;
      }
      return differences.length <= 1 || (differences[1] === differences[0] + 1 &&
        a[differences[0]] === b[differences[1]] && a[differences[1]] === b[differences[0]]);
    }
    if (a.length > b.length) [a, b] = [b, a];
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i) === b.slice(i + 1);
  }

  function score(item, terms) {
    let total = 0;
    for (const term of terms) {
      if (item.normalizedName === term) total += 100;
      else if (item.normalizedName.startsWith(term)) total += 65;
      else if (item.normalizedName.includes(term)) total += 45;
      else if (item.normalizedSection.includes(term)) total += 22;
      else if (item.normalizedText.includes(term)) total += 10;
      else if (term.length >= 4 && item.nameWords.some(word => nearMatch(word, term))) total += 6;
      else return -1;
    }
    return total + (item.normalizedName === terms.join(' ') ? 150 : 0) + Number(item.rec);
  }

  function search(query, category) {
    const terms = words(query);
    if (!terms.length) return [];
    return records.filter(item => category === 'all' || item.cat === category)
      .map(item => ({ item, rank: score(item, terms) }))
      .filter(result => result.rank >= 0)
      .sort((a, b) => b.rank - a.rank || a.item.name.localeCompare(b.item.name))
      .map(result => result.item);
  }

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function highlight(el, text, query) {
    const term = query.trim();
    const index = term ? text.toLowerCase().indexOf(term.toLowerCase()) : -1;
    if (index < 0) {
      el.textContent = text;
      return;
    }
    el.append(document.createTextNode(text.slice(0, index)),
      node('mark', '', text.slice(index, index + term.length)),
      document.createTextNode(text.slice(index + term.length)));
  }

  function setupGlobalSearch() {
    const dialog = $('search-dialog');
    const input = $('global-query');
    const results = $('search-results');
    const filters = $('search-filters');
    const status = $('search-status');
    let category = 'all';
    let selected = 0;
    let previousFocus;

    function select(index, scroll = false) {
      const items = all('.search-result', results);
      if (!items.length) return;
      selected = Math.max(0, Math.min(index, items.length - 1));
      items.forEach((item, i) => {
        item.classList.toggle('selected', i === selected);
        if (i === selected) item.setAttribute('aria-current', 'true');
        else item.removeAttribute('aria-current');
      });
      if (scroll) items[selected].scrollIntoView({ block: 'nearest' });
    }

    function render() {
      const query = input.value;
      const matches = search(query, category);
      const displayed = matches.slice(0, 100);
      const fragment = document.createDocumentFragment();
      for (const item of displayed) {
        const link = node('a', 'search-result');
        link.href = `${item.cat}.html#${item.id}`;
        const text = node('div', 'result-text');
        const title = node('div', 'result-title');
        const description = node('div', 'result-desc');
        highlight(title, item.name, query);
        highlight(description, item.text, query);
        text.append(title, description);
        link.append(text, node('span', 'result-meta', `${labels[item.cat]} / ${item.section}`),
          node('span', 'result-go', '↗'));
        fragment.append(link);
      }
      results.replaceChildren(fragment);
      results.scrollTop = 0;
      selected = 0;
      status.textContent = !words(query).length ? 'Search names, descriptions, categories and URLs.' :
        matches.length ? `${matches.length.toLocaleString()} matches${matches.length > 100 ? ' · first 100 shown' : ''}` :
          'No matching resources. Try a different search.';
      select(0);
    }

    function open() {
      if (!dialog.open) {
        previousFocus = document.activeElement;
        dialog.showModal();
      }
      input.focus();
      input.select();
      render();
    }

    $('open-search').addEventListener('click', open);
    $('hero-search')?.addEventListener('click', open);
    $('close-search').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => previousFocus?.focus({ preventScroll: true }));
    dialog.addEventListener('click', event => {
      if (event.target === dialog || event.target.closest('.search-result')) dialog.close();
    });
    input.addEventListener('input', render);
    filters.addEventListener('click', event => {
      const button = event.target.closest('button[data-cat]');
      if (!button) return;
      category = button.dataset.cat;
      all('button', filters).forEach(item => {
        item.classList.toggle('selected', item === button);
        item.setAttribute('aria-pressed', String(item === button));
      });
      render();
      input.focus();
    });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        select(selected + (event.key === 'ArrowDown' ? 1 : -1), true);
      } else if (event.key === 'Enter' && document.activeElement === input) {
        event.preventDefault();
        all('.search-result', results)[selected]?.click();
      }
    });
    document.addEventListener('keydown', event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        open();
      } else if (event.key === '/' && !dialog.open &&
        !document.activeElement.matches('input,textarea,[contenteditable=true]')) {
        event.preventDefault();
        open();
      }
    });
  }

  function getLayout() {
    try { return localStorage.getItem('acez-layout') === 'grid' ? 'grid' : 'list'; }
    catch { return 'list'; }
  }

  function setupDirectory() {
    const query = $('local-query');
    if (!query) return;
    const recommended = $('recommended');
    const entries = all('.entry');
    const sections = all('.directory-section');
    const toc = all('.toc-link');
    const page = document.body.dataset.page;
    const toggle = $('toggle-toc');
    const mobile = matchMedia('(max-width: 720px)');

    function filter(updateUrl = true) {
      const terms = words(query.value);
      const active = terms.length > 0 || recommended.checked;
      let count = 0;
      for (const entry of entries) {
        const item = byId.get(`${page}:${entry.id}`);
        const match = (!recommended.checked || entry.dataset.rec === '1') &&
          (!terms.length || (item && score(item, terms) >= 0));
        entry.hidden = !match;
        if (match) count++;
      }
      // A nested matching entry must not be concealed by an unmatched parent.
      for (const entry of entries) {
        if (entry.hidden && entry.querySelector('.entry:not([hidden])')) entry.hidden = false;
      }
      sections.forEach(section => {
        section.hidden = active && !section.querySelector('.entry:not([hidden])');
      });
      $('filter-status').textContent = `${count.toLocaleString()} ${active ? 'matching ' : ''}entries`;
      $('no-results').hidden = count !== 0;
      if (!updateUrl) return;
      const url = new URL(location.href);
      if (query.value) url.searchParams.set('q', query.value);
      else url.searchParams.delete('q');
      if (recommended.checked) url.searchParams.set('highlighted', '1');
      else url.searchParams.delete('highlighted');
      if (url.href !== location.href) {
        try { history.replaceState(null, '', url); } catch { /* local file preview */ }
      }
    }

    function reset() {
      query.value = '';
      recommended.checked = false;
      filter();
    }

    function readFilters() {
      const params = new URLSearchParams(location.search);
      query.value = (params.get('q') || '').slice(0, 256);
      recommended.checked = params.get('highlighted') === '1';
      filter(false);
    }

    function layout(mode) {
      $('entries').classList.toggle('grid', mode === 'grid');
      $('layout-list').setAttribute('aria-pressed', String(mode === 'list'));
      $('layout-grid').setAttribute('aria-pressed', String(mode === 'grid'));
      try { localStorage.setItem('acez-layout', mode); } catch { /* storage unavailable */ }
    }

    function sidebar(open) {
      document.body.classList.toggle('sidebar-collapsed', !mobile.matches && !open);
      document.body.classList.toggle('sidebar-open', mobile.matches && open);
      toggle.setAttribute('aria-expanded', String(open));
    }

    function revealTarget() {
      let id;
      try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
      if (!id) return;
      const target = $(id);
      if (!target) return;
      if (target.closest('[hidden]')) reset();
      requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
    }

    query.addEventListener('input', () => filter());
    recommended.addEventListener('change', () => filter());
    $('reset-filter').addEventListener('click', () => { reset(); query.focus(); });
    $('layout-list').addEventListener('click', () => layout('list'));
    $('layout-grid').addEventListener('click', () => layout('grid'));
    toggle.addEventListener('click', () => sidebar(toggle.getAttribute('aria-expanded') !== 'true'));
    $('close-toc').addEventListener('click', () => { sidebar(false); toggle.focus(); });
    mobile.addEventListener('change', () => sidebar(!mobile.matches));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && mobile.matches && !$('search-dialog').open && document.body.classList.contains('sidebar-open')) {
        sidebar(false);
        toggle.focus();
      }
    });
    $('toc-query').addEventListener('input', event => {
      const term = normalize(event.target.value);
      toc.forEach(link => { link.hidden = !!term && !normalize(link.textContent).includes(term); });
    });
    toc.forEach(link => link.addEventListener('click', () => {
      if (mobile.matches) sidebar(false);
      if (query.value || recommended.checked) reset();
    }));
    window.addEventListener('hashchange', revealTarget);
    window.addEventListener('popstate', () => { readFilters(); revealTarget(); });

    let scheduled = false;
    function updateToc() {
      scheduled = false;
      let current = null;
      for (const section of sections) {
        if (section.hidden) continue;
        if (section.getBoundingClientRect().top > 170) break;
        current = section;
      }
      for (const link of toc) {
        const active = current && link.hash === `#${current.id}`;
        link.classList.toggle('current', !!active);
        if (active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    }
    window.addEventListener('scroll', () => {
      if (!scheduled) {
        scheduled = true;
        requestAnimationFrame(updateToc);
      }
    }, { passive: true });
    readFilters();
    layout(getLayout());
    sidebar(!mobile.matches);
    revealTarget();
    updateToc();
  }

  setupGlobalSearch();
  setupDirectory();
})();
