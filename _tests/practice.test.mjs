import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const moduleURL = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const readModule = (file) => readFileSync(new URL(file, import.meta.url), 'utf8') + `\n//# sourceURL=${file}\n`;
const moduleFrom = (file) => import(moduleURL(readModule(file)));
// The renderer registers a delegated click listener at load. These tests
// exercise its HTML output; live clicks and answer resets are checked in-browser.
globalThis.document = { addEventListener() {} };
const { assessmentSymbol, renderCard, renderEntry, problemStatement, difficultyLabel, methodPanel } = await moduleFrom('../assets/arguments/encyclopedia.js');
delete globalThis.document;
const { METHOD_KEYS, practiceLink, parsePracticeLink, resolvePracticeLink, canPractise } = await moduleFrom('../assets/arguments/practice-links.js');
const raw = JSON.parse(readFileSync(new URL('../assets/arguments/argument-db.json', import.meta.url), 'utf8'));
const entries = raw.entries.map((e) => ({ ...e, _premises: e.display.premises, _conclusion: e.display.conclusion, _lookAlikes: e.looks_like }));
const db = { entries, byId: new Map(entries.map((e) => [e.id, e])) };
const plain = (html) => html.replace(/<[^>]+>/g, '');

test('typeset proofs match the current predicate exercise data', () => {
  execFileSync(process.env.PYTHON || 'python3', ['svg.py', '--check'], {
    cwd: new URL('../EncyclopediaOfArguments/latexgen/', import.meta.url),
    env: { ...process.env, PYTHONUTF8: '1' }
  });
});

const exercises = JSON.parse(readFileSync(new URL('../_data/predicate_nd.json', import.meta.url), 'utf8'));
const levels = ['easy', 'medium', 'hard', 'extremely hard'];
const core = moduleURL(readModule('../assets/arguments/encyclopedia.js'));
const predicate = moduleURL(readModule('../assets/arguments/predicate-nd.js').replace('"./encyclopedia.js"', JSON.stringify(core)));
const { predicateProblem } = await import(predicate);

test('predicate practice stays within the identity-free language', () => {
  for (const exercise of exercises) {
    for (const line of exercise.proof) {
      assert.doesNotMatch(line.f, /[=≠]/, exercise.id);
      assert.ok(!['IdentI', 'IdentE'].includes(line.rule), exercise.id);
    }
  }
});

test('predicate problems have a difficulty, a source, a stable link and a hidden worked proof', () => {
  assert.equal(new Set(exercises.map((e) => e.id)).size, exercises.length);
  assert.deepEqual(new Set(exercises.map((e) => e.difficulty)), new Set(levels));
  for (const ex of exercises) {
    const [prompt, solution] = predicateProblem(ex).split('<details class="ae-reveal">');
    assert.ok(prompt.includes(ex.source));
    assert.equal(prompt.includes('Beyond the final exam'), !!ex.extension);
    assert.ok(!prompt.includes('ae-nd-line'));
    assert.ok(!prompt.includes(ex.explanation));
    assert.equal((solution.match(/class="ae-nd-line/g) || []).length, ex.proof.length);
    assert.ok(solution.includes('data-ae-svg="predicate-' + ex.id + '-nd"'));
    assert.ok(solution.includes('href="#predicate-nd/' + ex.id + '"'));
    assert.equal(ex.proof.at(-1).depth ?? 0, 0);
  }
});

test('predicate difficulty controls draw without repeats and restore linked problems', async () => {
  const imports = {
    'encyclopedia': core,
    'predicate-nd': predicate,
    'practice-links': moduleURL(readModule('../assets/arguments/practice-links.js')),
    'construction': moduleURL('export function renderConstruction() {}'),
  };
  const source = readModule('../assets/arguments/practice.js').replace(/"\.\/(.*?)\.js"/g, (_, name) => JSON.stringify(imports[name]));
  globalThis.document = { getElementById() { return null; } };
  const { startPredicate } = await import(moduleURL(source));
  delete globalThis.document;
  const parts = {};
  const root = { querySelector(selector) {
    return parts[selector] ??= { addEventListener(name, cb) { this[name] = cb; }, querySelectorAll: () => [], scrollIntoView() {} };
  } };
  let url;
  globalThis.history = {
    pushState(_s, _t, h) { url = h; }, replaceState(_s, _t, h) { url = h; }
  };
  try {
    const controller = startPredicate(root, exercises);
    const draw = parts['[data-drill-draw]'], choices = parts['[data-drill-choices]'], stage = parts['[data-drill-stage]'];
    const choose = value => choices.click({ target: { closest: () => ({ dataset: { group: 'level', value } }) } });
    assert.ok(draw.disabled);
    assert.equal((root.innerHTML.match(/data-group="level"/g) || []).length, 4);
    assert.ok(root.innerHTML.indexOf('New problem') > root.innerHTML.indexOf('Extremely hard (optional)'));
    assert.ok(!root.innerHTML.includes('data-group="method"'));
    choose('easy');
    choose('hard');
    const eligible = exercises.filter(e => ['easy','hard'].includes(e.difficulty));
    const drawn = new Set();
    for (let i = 0; i < eligible.length; i++) {
      draw.click();
      assert.ok(eligible.some(e => url === '#predicate-nd/' + e.id));
      assert.ok(!drawn.has(url));
      drawn.add(url);
    }
    choose('easy');
    assert.equal(url, '#predicate-nd');
    assert.ok(!stage.innerHTML.includes('<details'));
    for (const e of exercises) {
      controller.open('#predicate-nd/' + e.id);
      assert.ok(stage.innerHTML.includes('data-ae-svg="predicate-' + e.id + '-nd"'));
    }
    controller.open('#predicate-nd/missing');
    assert.match(stage.innerHTML, /unavailable/);
    assert.ok(!stage.innerHTML.includes('<details'));
  } finally {
    delete globalThis.history;
  }
});

test('catalogue notation follows the verdict even without display turnstiles', () => {
  for (const e of entries) {
    const symbol = e.verdict.valid ? '⊨' : '⊭';
    assert.equal(assessmentSymbol(e), symbol, e.id);
    const card = plain(renderCard(e, `#/${e.id}`));
    assert.ok(card.includes(symbol), e.id);
    assert.ok(!card.includes(e.verdict.valid ? '⊭' : '⊨'), e.id);
  }
  const converse = db.byId.get('disguised-converse');
  assert.equal(converse.display.turnstiles, undefined);
  const page = renderEntry(converse, db);
  const sequents = [...page.matchAll(/class="ae-(?:seq-note|rel-seq)"[^>]*>(.*?)<\/div>/gs)];
  assert.ok(sequents.length > 1);
  assert.ok(sequents.every((m) => !plain(m[1]).includes('⊨')));
});

test('unknown assessments and unanswered practice use neutral therefore notation', () => {
  for (const valid of [undefined, null, 'false']) {
    for (const method of METHOD_KEYS) {
      assert.equal(assessmentSymbol({ verdict: { valid }, display: { turnstiles: { table: '⊨' } } }, method), '∴');
    }
  }
  assert.equal(assessmentSymbol({ verdict: { valid: false }, display: { turnstiles: { table: '⊨' } } }), '⊭');
  for (const e of entries) {
    const prompt = plain(problemStatement(e));
    assert.match(prompt, /∴/);
    assert.doesNotMatch(prompt, /[⊨⊭⊢⊬]/);
  }
});

test('practice links restore every available argument and method independently of filters', () => {
  for (const e of entries) {
    for (const method of METHOD_KEYS) {
      const hash = practiceLink(e.id, method);
      assert.deepEqual(parsePracticeLink(hash), { id: e.id, method });
      const restored = resolvePracticeLink(hash, db);
      if (canPractise(e, method)) assert.deepEqual(restored, { entry: e, method });
      else assert.equal(restored, null);
      assert.doesNotMatch(hash, /answer|reveal/);
    }
  }
});

test('shared URLs cannot bypass problem-set locks, quarantine, or missing proofs', () => {
  const base = entries.find((e) => canPractise(e, 'nd'));
  for (const method of METHOD_KEYS) {
    for (const e of [
      { ...base, course: { quarantined: true } },
      { ...base, course: { problem_set: { [method]: 'PS1' } } },
    ]) {
      assert.equal(resolvePracticeLink(practiceLink(e.id, method), { byId: new Map([[e.id, e]]) }), null);
    }
  }
  assert.equal(canPractise({ ...base, verdict: { valid: false } }, 'nd'), false);
  assert.equal(canPractise({ ...base, nd: { exists: false } }, 'nd'), false);
  for (const hash of ['#arguments', '#arguments/missing/table', '#arguments/%E0%A4%A/table', '#arguments/a/tree/answer', '#arguments/a/unknown', '#arguments/<script>/table']) {
    assert.equal(resolvePracticeLink(hash, db), null);
  }
});

test('optional difficulty labels preserve the underlying filter values', () => {
  assert.equal(difficultyLabel('extremely hard'), 'extremely hard (optional)');
  assert.equal(difficultyLabel('easy'), 'easy');
  assert.equal(difficultyLabel(null), null);
});


test('assessment tables offer calculations without filtering rows, even before SVG loading', () => {
  for (const e of entries) {
    const html = methodPanel(e, 'table');
    assert.match(html, />Show calculations<.*>Hide calculations</s, e.id);
    assert.match(html, /data-view="table-final" aria-pressed="true"/, e.id);
    assert.match(html, /data-ae-view="table" hidden/, e.id);
    assert.match(html, /data-ae-view="table-final">/, e.id);
    assert.doesNotMatch(html, /Key rows|data-view="table-compact"|all premises true<\/span>/, e.id);
    const bodies = [...html.matchAll(/<tbody>(.*?)<\/tbody>/gs)].map((m) => m[1]);
    assert.equal(bodies.length, 2, e.id);
    for (const body of bodies) {
      assert.equal((body.match(/<tr[ >]/g) ?? []).length, e.truth_table.rows.length, e.id);
      assert.equal((body.match(/aria-label="Countermodel"/g) ?? []).length,
        e.truth_table.rows.filter((r) => r.countermodel).length, e.id);
    }
    const cm = e.truth_table.rows.find((r) => r.countermodel);
    if (cm) {
      assert.match(html, /Highlighted rows are countermodels. For example,/, e.id);
      for (const atom of e.truth_table.atoms) assert.ok(plain(html).includes(`${atom.replace('_', '')} = ${cm.assignment[atom]}`), e.id);
    } else {
      assert.doesNotMatch(html, /Highlighted rows/, e.id);
      assert.match(html, /Every row has|true on every row|There is no row with all premises true/, e.id);
    }
  }
});
