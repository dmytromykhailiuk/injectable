import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const TIMEOUT = 30_000;
const TYPES_PATH = fileURLToPath(new URL("../src/types.ts", import.meta.url));
const VIRTUAL_ROOT = join(dirname(TYPES_PATH), "__two-copies__");
const SNIPPET_PATH = join(VIRTUAL_ROOT, "snippet.ts");
const ASSIGNMENT = "export const target";

const typesSource = readFileSync(TYPES_PATH, "utf8");

const options: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2020,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ["lib.es2020.d.ts"],
  types: [],
  strict: true,
  noEmit: true,
  skipDefaultLibCheck: true,
};

const realFiles = new Map<string, ts.SourceFile | undefined>();

const createHost = (snippet: string): ts.CompilerHost => {
  const virtualFiles = new Map([
    [SNIPPET_PATH, snippet],
    [join(VIRTUAL_ROOT, "a", "types.ts"), typesSource],
    [join(VIRTUAL_ROOT, "b", "types.ts"), typesSource],
  ]);
  const virtualText = (path: string) =>
    [...virtualFiles].find(([file]) => ts.sys.resolvePath(path) === file)?.[1];
  const host = ts.createCompilerHost(options);

  return {
    ...host,
    directoryExists: undefined,
    fileExists: (path) => virtualText(path) !== undefined || host.fileExists(path),
    readFile: (path) => virtualText(path) ?? host.readFile(path),
    getSourceFile: (path, languageVersion) => {
      const text = virtualText(path);
      if (text !== undefined) return ts.createSourceFile(path, text, languageVersion);
      if (!realFiles.has(path)) realFiles.set(path, host.getSourceFile(path, languageVersion));
      return realFiles.get(path);
    },
  };
};

const checkAssignment = (source: string, target: string) => {
  const snippet = [
    'import type * as A from "./a/types";',
    'import type * as B from "./b/types";',
    `declare const source: ${source};`,
    `${ASSIGNMENT}: ${target} = source;`,
    "",
  ].join("\n");
  const program = ts.createProgram([SNIPPET_PATH], options, createHost(snippet));

  return ts.getPreEmitDiagnostics(program).map(({ code, file, start, messageText }) => ({
    code,
    inSnippet: file !== undefined && ts.sys.resolvePath(file.fileName) === SNIPPET_PATH,
    onAssignment: start !== undefined && start >= snippet.indexOf(ASSIGNMENT),
    message: ts.flattenDiagnosticMessageText(messageText, "\n"),
  }));
};

describe("containers from two copies of the types", () => {
  it.each([
    ["A.Container", "B.Container"],
    ["B.Container", "A.Container"],
    ['A.TypedContainer<"a">', 'B.TypedContainer<"a">'],
    ['B.TypedContainer<"a">', 'A.TypedContainer<"a">'],
    ['A.TypedContainer<"a" | "b">', 'B.TypedContainer<"a">'],
  ])(
    "%s is assignable to %s",
    (source, target) => {
      expect(checkAssignment(source, target)).toEqual([]);
    },
    TIMEOUT,
  );

  it.each([
    ['A.TypedContainer<"a">', 'B.TypedContainer<"b">', 2322],
    ['A.TypedContainer<"a">', 'B.TypedContainer<"a" | "b">', 2322],
    ["A.Container", 'B.TypedContainer<"a">', 2741],
    ["B.Container", 'A.TypedContainer<"a">', 2741],
  ])(
    "%s is not assignable to %s",
    (source, target, code) => {
      expect(checkAssignment(source, target)).toEqual([
        { code, inSnippet: true, onAssignment: true, message: expect.any(String) },
      ]);
    },
    TIMEOUT,
  );
});
