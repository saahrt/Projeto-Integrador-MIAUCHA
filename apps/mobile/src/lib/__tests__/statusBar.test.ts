import { statusBarStyleFor } from "../statusBar";

describe("statusBarStyleFor", () => {
  it.each(["/occurrences/abc", "/pets/abc"])("%s tem foto no topo → ícones claros", (path) => expect(statusBarStyleFor(path)).toBe("light"));

  it.each(["/", "/alerts", "/chat", "/profile", "/login", "/forgot-password", "/verify-email", "/consent", "/services", "/ongs"])("%s tem a faixa laranja no topo → ícones claros", (path) =>
    expect(statusBarStyleFor(path)).toBe("light"),
  );

  it.each([
    "/splash", "/welcome",
    "/map", "/chat/abc", "/privacy", "/help", "/alert-preferences", "/pets/new", "/pets/abc/edit", "/occurrences/new", "/occurrences/abc/edit",
  ])("%s tem topo branco → ícones escuros", (path) => expect(statusBarStyleFor(path)).toBe("dark"));
});
