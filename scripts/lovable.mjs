import { mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const ignored = new Set([".git", ".next", "dist", "build", "node_modules", ".cache", ".data", "coverage"]);
function indexProject(root) {
  const files = new Set();
  function visit(dir, depth) {
    if (depth > 25 || files.size > 30000) throw new Error("Projeto muito grande para este inventário.");
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (ignored.has(entry.name) || entry.name.startsWith(".env") || entry.isSymbolicLink()) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) visit(path, depth + 1);
      else if (entry.isFile()) files.add(relative(root, path).split(sep).join("/"));
    }
  }
  visit(root, 0);
  return files;
}

// No npm scripts, .env, source values or SQL are executed or copied by the scanner.
export function scan(source, destination) {
  const root = realpathSync(source);
  const out = resolve(destination);
  const parent = realpathSync(resolve(out, ".."));
  if (parent === root || parent.startsWith(root + sep))
    throw new Error("Use uma pasta de saída fora do projeto de origem.");
  const files = indexProject(root);
  if (!files.has("package.json")) throw new Error("Selecione a pasta que contém package.json.");
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const packages = { ...pkg.dependencies, ...pkg.devDependencies };
  const variables = new Set();
  const functions = new Set();
  let sql = 0;
  for (const file of files) {
    if (/^supabase\/migrations\/[^/]+\.sql$/i.test(file)) sql++;
    const edge = /^supabase\/functions\/([^/]+)\/index\.[jt]s$/.exec(file);
    if (edge) functions.add(edge[1]);
    if (!/\.[cm]?[jt]sx?$/.test(file) || statSync(join(root, file)).size > 2000000) continue;
    const sourceText = readFileSync(join(root, file), "utf8");
    const pattern =
      /(?:import\.meta\.env\.|process\.env\.|Deno\.env\.get\(\s*["'])([A-Z_][A-Z_0-9]{0,99})\b/g;
    for (const match of sourceText.matchAll(pattern)) variables.add(match[1]);
  }
  const vite = Boolean(packages.vite);
  const docker =
    vite &&
    files.has("package-lock.json") &&
    files.has("index.html") &&
    /\bvite\s+build\b/.test(pkg.scripts?.build ?? "");
  const report = {
    project: String(pkg.name || basename(root)).slice(0, 64),
    vite,
    supabase: Boolean(packages["@supabase/supabase-js"] || sql || functions.size),
    sql,
    functions: functions.size,
    variables: [...variables].sort(),
    docker,
  };
  if (variables.size > 150) throw new Error("Mais de 150 variáveis. Revise os projetos separadamente.");
  mkdirSync(out, { mode: 0o700 });
  function write(name, content) {
    writeFileSync(join(out, name), content + "\n", { flag: "wx", mode: 0o600 });
  }
  write("report.json", JSON.stringify(report, null, 2));
  if (docker) {
    const args = report.variables.filter((v) => v.startsWith("VITE_")).map((v) => "ARG " + v);
    write(
      "Dockerfile",
      [
        "FROM node:24-bookworm-slim AS build",
        "WORKDIR /app",
        "COPY package*.json ./",
        "RUN npm ci",
        "COPY . .",
        ...args,
        "RUN npm run build",
        "FROM nginx:stable-alpine",
        "COPY --from=build /app/dist/ /usr/share/nginx/html/",
        "RUN printf '%s\\n' 'server { listen 80; root /usr/share/nginx/html; location / { try_files $uri $uri/ /index.html; } }' > /etc/nginx/conf.d/default.conf",
      ].join("\n"),
    );
    write(
      "Dockerfile.dockerignore",
      [
        "**/node_modules",
        "**/.git",
        "**/.env*",
        "**/.npmrc",
        "**/*.pem",
        "**/*.key",
        "**/dist",
        "**/.data",
        "supabase",
      ].join("\n"),
    );
  }
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [source, out] = process.argv.slice(2);
  if (!source || !out) throw new Error("Uso: npm run lovable -- ../projeto ./migration-export");
  const report = scan(source, out);
  console.log("Inventário criado em", join(out, "report.json"));
  console.log(
    report.docker
      ? "Revise o Dockerfile e teste em homologação."
      : "Build não padronizado. Prepare o ambiente manualmente.",
  );
}
