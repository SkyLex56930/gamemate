const ts = require("typescript"),
  fs = require("node:fs");
require.extensions[".ts"] = (mod, file) => {
  const src = fs.readFileSync(file, "utf8");
  mod._compile(
    ts.transpileModule(src, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
};
