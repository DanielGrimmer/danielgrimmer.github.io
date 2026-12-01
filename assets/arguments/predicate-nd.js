import { escapeHtml, hydrateSvgs, problemStatement, renderFitch, svgFigure } from "./encyclopedia.js";

const section = "#predicate-nd";
const exerciseLink = (exercise) => `${section}/${encodeURIComponent(exercise.id)}`;

export function renderPredicatePractice(root, hash, exercises) {
  if (hash === section) {
    const choices = exercises.map((ex) =>
      `<li><a href="${exerciseLink(ex)}">${escapeHtml(ex.title)}</a> · ${escapeHtml(ex.source)}</li>`
    ).join("");
    root.innerHTML = `<h2 tabindex="-1">Predicate natural deduction</h2><ol>${choices}</ol>`;
    return;
  }

  const exercise = exercises.find((ex) => exerciseLink(ex) === hash);
  const back = `<p><a href="${section}">All predicate ND problems</a></p>`;
  if (!exercise) {
    root.innerHTML = `<h2 tabindex="-1">Exercise not found</h2>${back}`;
    return;
  }

  const { proof } = exercise;
  const argument = {
    _premises: proof.filter((line) => line.rule === "Pr").map((line) => line.f),
    _conclusion: proof[proof.length - 1].f,
  };
  const figure = svgFigure({ id: `predicate-${exercise.id}` }, "nd", renderFitch(proof, (formula) => formula));
  root.innerHTML = `<article class="ae-problem"><h2 tabindex="-1">${escapeHtml(exercise.title)}</h2>` +
    `<p class="ae-progress">${escapeHtml(exercise.source)}</p><p>${escapeHtml(exercise.task)}</p>` +
    problemStatement(argument) +
    `<details class="ae-reveal"><summary>Show the worked proof</summary><div class="ae-reveal-body">` +
    figure + `<p>${escapeHtml(exercise.explanation)}</p></div></details>${back}</article>`;
  const answer = root.querySelector("details");
  answer.addEventListener("toggle", () => { if (answer.open) hydrateSvgs(answer); });
}
