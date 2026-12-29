// 区のページ。公開データ（index.json と text-年.json）を読んで、一覧・絞り込み・検索・全文表示をする。
const $ = id => document.getElementById(id);
const { ward, slug, base } = document.body.dataset;
const DATA = `${base}data/`, PAGE = 30, KEYS = ['q', 'stage', 'field', 'year', 'member'];
const get = async p => { const r = await fetch(DATA + p); if (!r.ok) throw new Error(p); return r.json(); };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (cls, text, onclick) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = onclick; return b; };
const loads = {}, texts = {}, plain = {}, opened = new Set();
let tags, data, shown = PAGE, run = 0;

// 全角・半角と大文字・小文字の違いを無視して探す。本文の表示は変えない。
const norm = s => s.normalize('NFKC').toLowerCase();
const loadYear = y => loads[y] ??= get(`${slug}/text-${y}.json`).then(d => { Object.assign(texts, d); })
  .catch(e => { delete loads[y]; throw e; });
const bodyOf = id => plain[id] ??= norm(texts[id].flatMap(r => [...r.question, ...r.answers.flatMap(a => a.text)]).join('\n'));

function marked(p, words) {
  const e = el('p');
  if (!words.length) { e.textContent = p; return e; }
  let flat = ''; const at = [];                     // 正規化した文字が、もとの何文字目か
  [...p].reduce((i, c) => { for (const x of norm(c)) { flat += x; for (let n = 0; n < x.length; n++) at.push(i); } return i + c.length; }, 0);
  at.push(p.length);
  const hit = new Array(p.length).fill(false);
  for (const w of words) for (let i = flat.indexOf(w); i >= 0; i = flat.indexOf(w, i + w.length)) hit.fill(true, at[i], Math.max(at[i + w.length], at[i] + 1));
  for (let i = 0; i < p.length;) { let j = i; while (j < p.length && hit[j] === hit[i]) j++; e.append(hit[i] ? el('mark', '', p.slice(i, j)) : p.slice(i, j)); i = j; }
  return e;
}
function turn(kind, who, chunks, words, isAnswer) {
  const s = el('section', isAnswer ? 'turn a' : 'turn'), h = el('h3');
  h.append(el('span', 'k', kind), who); s.append(h);
  chunks.forEach((c, i) => { if (i) s.append(el('hr')); for (const p of c.split('\n')) s.append(marked(p, words)); });
  return s;
}
function body(it, words) {
  const b = el('div', 'body');
  for (const r of texts[it.id]) {
    b.append(turn(r.type, it.member, r.question, words));
    r.answers.forEach((a, i) => b.append(turn('回答' + (r.answers.length > 1 ? i + 1 : ''), a.by, a.text, words, true)));
    if (!r.answers.length) {
      const s = turn('回答', '', [], [], true);
      s.append(el('p', 'no', '（注）この質問に対応する答弁は、議事録では確認できませんでした。')); b.append(s);
    }
  }
  const src = document.body.dataset.source;
  if (src) { const p = el('p', 'src'), a = el('a', '', `${ward}議会の会議録のページを開く`); a.href = src; a.target = '_blank'; a.rel = 'noopener'; p.append(a, `（${it.date}の会議）`); b.append(p); }
  return b;
}
function card(it, words) {
  const a = el('article'), top = el('div', 'top'), meta = el('div', 'meta');
  const btn = button('open', '続きを読む', async () => {
    if (opened.delete(it.id)) return show(false);
    btn.textContent = '読み込み中';
    try { await loadYear(it.date.slice(0, 4)); opened.add(it.id); show(true); } catch { btn.textContent = 'もう一度読み込む'; }
  });
  const show = on => { btn.textContent = on ? '閉じる' : '続きを読む'; btn.setAttribute('aria-expanded', on); a.querySelector('.body')?.remove(); if (on) a.append(body(it, words)); };
  top.append(el('h2', '', it.title), btn);
  meta.append(el('span', '', it.date), el('span', '', it.meeting), button('link', it.member, () => showMember(it.member)),
    el('span', 'tag st', it.stage), el('span', 'tag fd', it.field));
  if (words.length && !words.every(w => norm(it.title).includes(w))) meta.append(el('span', 'tag hit', '本文に一致'));
  a.append(top, meta);
  show(opened.has(it.id) && !!texts[it.id]);
  return a;
}

const values = () => Object.fromEntries(KEYS.map(k => [k, $(k).value]));
function fillForm(v) { for (const k of KEYS) $(k).value = v?.[k] ?? ''; }
function showMember(name) {
  try { history.replaceState(values(), ''); } catch {}
  fillForm({ member: name });
  try { history.pushState(values(), ''); } catch {}
  $('giin').open = false; update(); $('top').scrollIntoView();
}
async function update(keepCount) {
  const me = ++run, v = values(), words = norm(v.q).split(/\s+/).filter(Boolean);
  if (!keepCount) shown = PAGE;
  if (words.length) {
    $('count').textContent = '本文を読み込んでいます';
    try { await Promise.all(data.years.map(loadYear)); }
    catch { $('count').textContent = '本文を読み込めませんでした。通信を確かめて、もう一度お試しください。'; return; }
    if (me !== run) return;
  }
  const stages = v.stage && tags.stageFilter[v.stage];
  const hits = data.items.filter(i => (!stages || stages.includes(i.stage)) && (!v.field || i.field === v.field)
    && (!v.year || i.date.startsWith(v.year)) && (!v.member || i.member === v.member)
    && words.every(w => norm(i.title).includes(w) || bodyOf(i.id).includes(w)));
  const who = data.members.find(m => m.name === v.member);
  $('who').hidden = !who;
  if (who) {
    const d = el('div');
    if (who.kana) d.append(el('p', '', who.kana));
    d.append(el('h2', '', who.name), el('p', '', `子育て関連の質疑 ${who.count}件`));
    $('who').replaceChildren(d, button('link', 'すべての議員に戻る', () => { $('member').value = ''; update(); }));
  }
  $('count').textContent = hits.length ? `${hits.length.toLocaleString()}件（新しい順）` : '該当する質疑はありません。条件を変えてください。';
  $('list').replaceChildren(...hits.slice(0, shown).map(i => card(i, words)));
  $('list').hidden = !hits.length;
  $('more').hidden = hits.length <= shown;
  if (hits.length > shown) $('more').textContent = `さらに表示（残り${(hits.length - shown).toLocaleString()}件）`;
}

try {
  [tags, data] = await Promise.all([get('tags.json'), get(`${slug}/index.json`)]);
  const fill = (id, xs) => $(id).append(...xs.map(([v, t]) => new Option(t, v)));
  fill('stage', Object.keys(tags.stageFilter).map(x => [x, x]));
  fill('field', tags.fields.map(x => [x, x]));
  fill('year', data.years.map(y => [y, `${y}年`]));
  fill('member', data.members.map(m => [m.name, m.name]));
  $('names').replaceChildren(...data.members.map(m => { const li = el('li'); li.append(button('link', m.name, () => showMember(m.name)), ` ${m.count}件`); return li; }));
  $('giin').hidden = false;
  const jp = d => { const [y, m, n] = d.split('-').map(Number); return `${y}年${m}月${n}日`; };
  $('span').textContent = `載せている会議：${jp(data.items.at(-1).date)}から${jp(data.items[0].date)}まで`;
  let t;
  $('q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(update, 250); });
  for (const k of KEYS.slice(1)) $(k).addEventListener('change', () => update());
  $('form').addEventListener('submit', e => { e.preventDefault(); clearTimeout(t); update(); });
  $('form').addEventListener('reset', () => setTimeout(() => { opened.clear(); update(); }));
  $('more').onclick = () => { shown += PAGE; update(true); };
  addEventListener('popstate', e => { fillForm(e.state); update(); });
  update();
} catch { $('count').textContent = 'データを読み込めませんでした。ページを開き直してください。'; }
