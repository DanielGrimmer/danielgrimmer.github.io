/*
 * The practice page at /arguments/practice/: a fixed Lecture 3 construction
 * sequence, the propositional encyclopedia drill, and predicate ND exercises.
 *
 * In the encyclopedia drill: two questions, one button, one problem. Which methods do you want to
 * practise, and at what difficulty — then draw. Everything else is deliberately
 * absent: no search, no facets, no metrics. A student arriving between classes
 * should be able to get a problem in two clicks and read nothing.
 *
 * A problem is a **(form, method) pair**, not a form. The same argument can be
 * an easy truth table and a hard derivation, which is why the database scores
 * difficulty per method (`difficulty.table` / `.tree` / `.nd`), and why the bag
 * is drawn over pairs: you can meet one form twice in a session, once as a
 * table and once as a tree, and they are genuinely different exercises.
 *
 * What is withheld, and why. For a table or a tree the student is asked to
 * *assess* the form, so nothing may say whether it is valid: not the turnstile
 * (⊨ against ⊭), not the verdict, not the tags. For natural deduction the task
 * is to derive the conclusion, so validity is given away by the asking — every
 * ND problem is drawn from the valid entries, because an invalid one has no
 * derivation to find.
 */

import {
  loadDatabase,
  methodPanel,
  problemStatement,
  hydrateSvgs,
  escapeHtml,
  difficultyLabel,
} from "./encyclopedia.js";
import { renderConstruction } from "./construction.js";
import { predicateProblem } from "./predicate-nd.js";
import { LEVELS, practiceLink, isArgumentRoute, canPractise, resolvePracticeLink } from "./practice-links.js";

const STORE = "phil1115.practice.v3";

const METHODS = [
  { key: "table", label: "Truth tables", verb: "truth table" },
  { key: "tree", label: "Truth trees", verb: "truth tree" },
  { key: "nd", label: "Natural deduction", verb: "natural deduction" },
];
// The top band is a warning label rather than a fourth slice: only a handful
// of entries per method wear it, so a practice set restricted to it is very
// short by design.

const root = document.getElementById("ae-practice");
if (root) start();

function start() {
  root.innerHTML =
    `<nav class="ae-practice-modes" aria-label="Practice activity">` +
    `<a class="ae-btn" href="#constructing-tables" data-mode="construction">Constructing tables — begin here</a>` +
    `<a class="ae-btn" href="#arguments" data-mode="arguments">Propositional arguments / proofs</a>` +
    `<a class="ae-btn" href="#predicate-nd" data-mode="predicate-nd">Predicate natural deduction</a></nav>` +
    `<section id="ae-construction" hidden></section><section id="ae-argument-practice" hidden></section>` +
    `<section id="ae-predicate-practice" hidden></section>`;
  const construction = root.querySelector("#ae-construction");
  const argumentsRoot = root.querySelector("#ae-argument-practice");
  const predicateRoot = root.querySelector("#ae-predicate-practice");
  let argumentsController = null;
  let predicateController = null;
  function route(focus = false) {
    const constructing = location.hash === "#constructing-tables" || location.hash.startsWith("#constructing-tables/");
    const assessing = isArgumentRoute(location.hash);
    const predicate = location.hash === "#predicate-nd" || location.hash.startsWith("#predicate-nd/");
    construction.hidden = !constructing;
    argumentsRoot.hidden = !assessing;
    predicateRoot.hidden = !predicate;
    const mode = location.hash.slice(1).split("/")[0];
    for (const link of root.querySelectorAll("[data-mode]")) {
      const active = link.hash.slice(1) === mode;
      link.classList.toggle("ae-btn-primary", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    if (constructing) {
      renderConstruction(construction, location.hash);
      if (focus) construction.querySelector("#ae-ct-heading")?.focus({ preventScroll: true });
    } else if (predicate) {
      if (!predicateController) {
        const exercises = JSON.parse(document.getElementById("ae-predicate-bank").textContent);
        predicateController = startPredicate(predicateRoot, exercises);
      }
      predicateController.open(location.hash);
      if (focus) predicateRoot.querySelector("h2")?.focus({ preventScroll: true });
    } else if (assessing) {
      if (!argumentsController) argumentsController = startArguments(argumentsRoot);
      const hash = location.hash;
      argumentsController.then((controller) => {
        // Loading the database may finish after the user has changed activity.
        if (location.hash === hash) controller?.open(hash);
      });
    }
  }
  window.addEventListener("hashchange", () => route(true));
  route();
}

async function startArguments(root) {
  root.innerHTML = `<p class="ae-loading">Loading the argument database…</p>`;
  let db;
  try {
    db = await loadDatabase();
  } catch (err) {
    root.innerHTML =
      `<div class="ae-empty"><p><strong>The argument database did not load.</strong></p>` +
      `<p>${escapeHtml(err.message)}</p></div>`;
    return;
  }

  const problems = [];
  for (const entry of db.entries) {
    for (const { key: method } of METHODS) {
      if (canPractise(entry, method)) {
        problems.push({ entry, method, level: entry.difficulty[method], key: entry.id + "|" + method, link: practiceLink(entry.id, method) });
      }
    }
  }
  return startDrill(root, {
    problems, methods: METHODS, store: STORE, route: "#arguments",
    title: "Assessing arguments and finding proofs",
    intro: 'Draw a random problem from the encyclopedia. For truth tables, this activity uses the validity test introduced in Lecture 4. For calculation practice, <a href="#constructing-tables">begin with constructing tables</a>.',
    note: "Table levels measure the number of truth-value calculations: rows × connective occurrences. Tree levels count rule applications, resolving non-branching rules first. ND levels involve judgment about finding a proof. These levels describe the exercises, not exam expectations.",
    resolve(hash) {
      const linked = resolvePracticeLink(hash, db);
      return linked && linked.entry.id + "|" + linked.method;
    },
    render: ({ entry, method }) => argumentProblem(entry, method),
  });
}

export function startPredicate(root, exercises) {
  const problems = exercises.map((entry) => ({
    entry, key: entry.id, level: entry.difficulty, link: "#predicate-nd/" + encodeURIComponent(entry.id),
  }));
  const links = new Map(problems.map((p) => [p.link, p.key]));
  return startDrill(root, {
    problems, store: "phil1115.predicate-nd.v1", route: "#predicate-nd",
    title: "Predicate natural deduction",
    intro: "Practise proofs from the lectures, completed problem sets, Greg Restall’s Logic, and the classical syllogisms.",
    resolve: (hash) => links.get(hash),
    render: ({ entry }) => predicateProblem(entry),
  });
}

function startDrill(root, activity) {
  const byKey = new Map(activity.problems.map((p) => [p.key, p]));
  // Nothing is chosen to begin with, and the button stays dark until both
  // questions have an answer. A default set of chips would be a set of answers
  // the student did not give: it looks like a filter they chose, and the first
  // problem then arrives from a pool they never picked. Better that the page
  // asks, and waits.
  const saved = load(activity.store);
  const state = {
    methods: new Set(saved.methods ?? []),
    levels: new Set(saved.levels ?? []),
  };
  let bag = saved.bag ?? [];
  let seen = new Set(saved.seen ?? []);
  let current = null;

  root.innerHTML = shell(activity);
  const els = {
    chips: root.querySelector("[data-drill-choices]"),
    draw: root.querySelector("[data-drill-draw]"),
    stage: root.querySelector("[data-drill-stage]"),
    count: root.querySelector("[data-drill-count]"),
  };

  function pool() {
    return activity.problems
      .filter((p) => (!activity.methods || state.methods.has(p.method)) && state.levels.has(p.level))
      .map((p) => p.key);
  }

  function persist() {
    try {
      localStorage.setItem(
        activity.store,
        JSON.stringify({
          methods: [...state.methods],
          levels: [...state.levels],
          bag,
          seen: [...seen],
        }),
      );
    } catch {
      // Private window, or storage switched off. The drill still works; only
      // the memory of it between visits is lost.
    }
  }

  function refresh() {
    const ready = (!activity.methods || state.methods.size > 0) && state.levels.size > 0;
    const n = ready ? pool().length : 0;
    // Three messages, because the button is dark for three different reasons
    // and "0 problems" would explain none of them.
    els.count.textContent = !ready
      ? (activity.methods ? "Choose at least one method and one difficulty." : "Choose at least one difficulty.")
      : n
        ? `${n} problem${n === 1 ? "" : "s"} match`
        : "No problems match those choices.";
    els.draw.disabled = !ready || n === 0;
    for (const b of els.chips.querySelectorAll("button[data-group]")) {
      const on =
        b.dataset.group === "method"
          ? state.methods.has(b.dataset.value)
          : state.levels.has(b.dataset.value);
      b.setAttribute("aria-pressed", String(on));
      b.classList.toggle("ae-chip-on", on);
    }
  }

  function draw() {
    const available = pool();
    if (!available.length) return;

    const allowed = new Set(available);
    bag = bag.filter((k) => allowed.has(k));
    if (!bag.length) {
      const fresh = available.filter((k) => !seen.has(k));
      if (!fresh.length) seen = new Set();
      bag = shuffle(fresh.length ? fresh : available);
    }

    let key = bag.pop();
    // Re-drawing the problem already on screen reads as a broken button.
    if (key === current && bag.length) {
      const swap = bag.pop();
      bag.push(key);
      key = swap;
    }
    current = key;
    seen.add(key);
    persist();

    const problem = byKey.get(key);
    history.pushState(null, "", problem.link);
    showProblem(problem);
  }

  function showProblem(problem) {
    current = problem.key;
    els.stage.innerHTML = activity.render(problem);
    hydrateSvgs(els.stage);
    els.stage.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function open(hash) {
    current = null;
    els.stage.innerHTML = "";
    if (hash === activity.route || hash === activity.route + "/") return;
    const linked = byKey.get(activity.resolve(hash));
    if (!linked) {
      els.stage.innerHTML = `<p class="ae-empty">This practice problem is unavailable. Use the choices above to draw another problem.</p>`;
      return;
    }
    if (activity.methods) state.methods = new Set([linked.method]);
    state.levels = new Set([linked.level]);
    seen.add(linked.key);
    bag = [];
    persist();
    refresh();
    showProblem(linked);
  }

  els.chips.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-group]");
    if (!b) return;
    const set = b.dataset.group === "method" ? state.methods : state.levels;
    const v = b.dataset.value;
    if (set.has(v)) set.delete(v);
    else set.add(v);
    bag = [];
    persist();
    refresh();
    if (current) {
      els.stage.innerHTML = `<p class="ae-empty">Your choices have changed. Draw a new problem to use them.</p>`;
      current = null;
    }
    // The address must not keep pointing at a problem cleared by a filter.
    history.replaceState(null, "", activity.route);
  });

  els.stage.addEventListener("click", (ev) => {
    const link = ev.target.closest("a[data-practice-link]");
    if (!link || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    // Clicking the current URL produces no hashchange; explicitly close its answer.
    open(link.getAttribute("href"));
  });
  els.draw.addEventListener("click", draw);
  refresh();
  return { open };
}

function shell(activity) {
  const group = (name, items) =>
    items
      .map(
        (i) =>
          `<button type="button" class="ae-chip ae-chip-toggle" ` +
          `data-group="${name}" data-value="${i.key}" aria-pressed="false">` +
          `${escapeHtml(i.label)}</button>`,
      )
      .join("");

  return (
    `<h2 tabindex="-1">${escapeHtml(activity.title)}</h2><p>${activity.intro}</p>` +
    `<div class="ae-choices" data-drill-choices>` +
    (activity.methods ? `<div class="ae-choice">` +
    `<h3>Which method would you like to practise?</h3>` +
    `<p>Select one or more.</p>` +
    `<div class="ae-chiprow">${group("method", activity.methods)}</div>` +
    `</div>` : "") +
    `<div class="ae-choice">` +
    `<h3>How hard?</h3>` +
    `<p>Select one or more. Extremely hard problems are optional challenges.</p>` +
    `<div class="ae-chiprow">${group(
      "level",
      LEVELS.map((l) => ({ key: l, label: difficultyLabel(l)[0].toUpperCase() + difficultyLabel(l).slice(1) })),
    )}</div>` +
    (activity.note ? `<p>${escapeHtml(activity.note)}</p>` : "") +
    `</div>` +
    `<div class="ae-drawrow">` +
    `<button type="button" data-drill-draw class="ae-btn ae-btn-primary">New problem</button>` +
    `<span data-drill-count aria-live="polite" class="ae-progress"></span>` +
    `</div></div>` +
    `<div class="ae-practice-stage" data-drill-stage></div>`
  );
}

/* Fisher–Yates: every ordering equally likely. */
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function load(store) {
  try {
    return JSON.parse(localStorage.getItem(store)) || {};
  } catch {
    return {};
  }
}

function argumentProblem(entry, method) {
  const id = entry.id;
  const m = METHODS.find((x) => x.key === method);
  // "Assess" for a table or a tree, because the verdict is the question.
  // "Prove" for a derivation, because the verdict is given and the
  // derivation is the question.
  const task =
    method === "nd"
      ? `Use the <strong>natural deduction</strong> method to prove the following argument form:`
      : `Use the <strong>${m.verb}</strong> method to assess the following argument form:`;

  return (
    `<div class="ae-problem">` +
    `<p class="ae-progress">${escapeHtml(m.label)} · ${escapeHtml(difficultyLabel(entry.difficulty[method]))}</p>` +
    `<p class="ae-task">${task}</p>` +
    problemStatement(entry) +
    `<details class="ae-reveal"><summary>Show the answer</summary>` +
    `<div class="ae-reveal-body">${methodPanel(entry, method)}</div></details>` +
    `<p><a data-practice-link href="${practiceLink(id, method)}">Link to this practice problem</a></p>` +
    `<p class="ae-entry-link">` +
    `<a href="/arguments/browse/#/${encodeURIComponent(id)}">` +
    `Open the encyclopedia entry for this form →</a></p>` +
    `</div>`
  );
}
