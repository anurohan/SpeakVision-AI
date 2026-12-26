import { test, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { HistoryPage } from "./pages";
vi.stubGlobal("localStorage", {});
test("empty history links to practice", () => {
  expect(
    renderToStaticMarkup(
      <MemoryRouter>
        <HistoryPage h={{ rows: [] }} topics={[]} />
      </MemoryRouter>,
    ),
  ).toContain("/practice");
});
test("recorded session shows replay and duration", () => {
  expect(
    renderToStaticMarkup(
      <MemoryRouter>
        <HistoryPage
          h={{ rows: [{ id: 5, topic: 1, saved: true, seconds: 71 }] }}
          topics={[{ title: "Demo" }]}
        />
      </MemoryRouter>,
    ),
  ).toContain("01:11");
});

import { focusData } from "./Focus";
test("focus compares normalized fillers and prioritizes unused words", () => {
  const topic = { guide: { vocabulary: ["usually", "especially", "because"] } };
  const rows = [20, 10].map((words) => ({
    report: {
      words,
      fillers: 1,
      segments: [{ text: "Usually I walk." }],
      mistakes: [{ kind: "Filler" }],
    },
  }));
  const result = focusData({ rows, reviews: {} }, topic);
  expect(result.delta).toBe(-5);
  expect(result.count).toBe(2);
  expect(result.words).not.toContain("usually");
  expect(focusData({ rows: [], reviews: {} }, topic).delta).toBeNull();
});
