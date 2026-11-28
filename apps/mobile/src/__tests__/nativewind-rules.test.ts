// Sem @types/node no app (é React Native): só o mínimo do `fs`, carregado pelo Jest.
type Fs = {
  readdirSync(path: string): string[];
  readFileSync(path: string, encoding: "utf8"): string;
  statSync(path: string): { isDirectory(): boolean };
};
const { readdirSync, readFileSync, statSync } = jest.requireActual<Fs>("fs");
const join = (...parts: string[]) => parts.join("/");

/**
 * NativeWind 4: utilitários que usam variáveis CSS (shadow, ring, transform, gradiente...) não podem
 * aparecer só depois da primeira renderização. O componente é "promovido", o aviso de dev tenta
 * serializar as props e, dentro do Expo Router, quebra com "Couldn't find a LinkingContext context".
 * Use a classe sempre (ex.: `shadow-none` ↔ `shadow-sm`) em vez de adicioná-la num condicional.
 */
const CSS_VARIABLE_UTILITY = /(^|\s)!?-?(shadow|ring|translate-|rotate-|scale-|skew-|from-|via-|to-|blur|space-[xy]-|divide-)/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : sourceFiles(path);
    return path.endsWith(".tsx") ? [path] : [];
  });
}

/** Strings que só entram no className quando uma condição é verdadeira: `cond && "..."`, `cond ? "..." : "..."`. */
function conditionalClassStrings(source: string): string[] {
  const found: string[] = [];
  for (const match of source.matchAll(/(?:&&|\?|:)\s*"([^"]*)"/g)) found.push(match[1]);
  return found;
}

describe("regras do NativeWind", () => {
  // Pasta `src`, a partir do caminho deste teste (funciona com \\ no Windows).
  const root = expect.getState().testPath!.replace(/[\\/]__tests__[\\/][^\\/]+$/, "");

  it.each(sourceFiles(root).map((f) => [f.slice(root.length + 1), f]))(
    "%s não adiciona utilitários com variável CSS de forma condicional",
    (_name, file) => {
      const offending = conditionalClassStrings(readFileSync(file, "utf8")).filter((cls) =>
        cls.split(/\s+/).some((token) => CSS_VARIABLE_UTILITY.test(` ${token}`)),
      );
      expect(offending).toEqual([]);
    },
  );

  it.each(sourceFiles(root).map((f) => [f.slice(root.length + 1), f]))(
    "%s não passa `style` em função para um <Pressable> (no aparelho o NativeWind descarta; use <PressableBox>)",
    (_name, file) => {
      const source = readFileSync(file, "utf8");
      // Do "<Pressable" até o próximo "<" (o primeiro filho): é onde ficam as props do elemento.
      const offending = source
        .split(/<Pressable\b/)
        .slice(1)
        .map((rest) => rest.slice(0, rest.indexOf("<") === -1 ? undefined : rest.indexOf("<")))
        .filter((props) => /\bstyle=\{\s*\(/.test(props));
      expect(offending).toEqual([]);
    },
  );

  it.each(sourceFiles(root).map((f) => [f.slice(root.length + 1), f]))(
    "%s não usa `text-lost` em texto (mensagem de erro é `text-lost-deep`, que passa no contraste AA)",
    (_name, file) => {
      expect(readFileSync(file, "utf8").match(/text-lost(?![-\w])/g) ?? []).toEqual([]);
    },
  );
});
