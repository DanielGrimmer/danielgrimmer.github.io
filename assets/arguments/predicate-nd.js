import { escapeHtml, difficultyLabel, problemStatement, renderFitch, svgFigure } from "./encyclopedia.js";

const section = "#predicate-nd";
const exerciseLink = (exercise) => `${section}/${encodeURIComponent(exercise.id)}`;

export function predicateProblem(exercise) {
  const { proof } = exercise;
  const argument = {
    _premises: proof.filter((line) => line.rule === "Pr").map((line) => line.f),
    _conclusion: proof[proof.length - 1].f,
  };
  const figure = svgFigure({ id: `predicate-${exercise.id}` }, "nd", renderFitch(proof, (formula) => formula));
  return `<article class="ae-problem"><h3>${escapeHtml(exercise.title)}</h3>` +
    `<p class="ae-progress">${escapeHtml(exercise.source)} · ${escapeHtml(difficultyLabel(exercise.difficulty))}${exercise.extension ? " · Beyond the final exam" : ""}</p><p>${escapeHtml(exercise.task)}</p>` +
    problemStatement(argument) +
    `<details class="ae-reveal"><summary>Show the worked proof</summary><div class="ae-reveal-body">` +
    figure + `<p>${escapeHtml(exercise.explanation)}</p></div></details>` +
    `<p><a data-practice-link href="${exerciseLink(exercise)}">Link to this practice problem</a></p></article>`;
}
