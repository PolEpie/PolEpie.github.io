// Builds the site into dist/. `bun build.ts --serve` also rebuilds on change and serves on http://localhost:3000.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, watch, writeFileSync } from "node:fs";

const site = {
  name: "Pol Epié",
  description: "Pol Epié, a self-taught gameplay and systems developer who grew up on Garry's Mod and now builds with s&box.",
  // Path the site is served from: "/" for a user page or custom domain, "/repo-name/" for a GitHub project page.
  base: "/",
};
const out = "dist";

type Post = { slug: string; title: string; date: string; description: string; html: string };

const esc = (s: string) =>
  s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function layout(title: string, description: string, body: string) {
  const b = site.base;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="${b}style.css">
</head>
<body>
<header class="nav">
  <div class="wrap nav-inner">
    <a class="brand" href="${b}"><span class="brand-mark">PE</span><span class="brand-name">${esc(site.name)}</span></a>
    <nav><a href="#story">Story</a><a href="${b}#projects">Projects</a><a href="${b}blog/">Blog</a><a href="${b}#contact">Contact</a></nav>
  </div>
</header>
<main>
${body}
</main>
<footer class="footer"><div class="wrap"><span>© ${new Date().getFullYear()} ${esc(site.name)}</span><a href="https://github.com/PolEpie" target="_blank" rel="noopener noreferrer">GitHub ↗</a></div></footer>
</body>
</html>
`;
}

function readPosts(): Post[] {
  return readdirSync("posts")
    .filter(file => file.endsWith(".md"))
    .map(file => {
      const src = readFileSync(`posts/${file}`, "utf8");
      const front = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
      if (!front) throw new Error(`posts/${file}: missing --- front matter ---`);
      let meta: Record<string, unknown>;
      try {
        meta = Bun.YAML.parse(front[1]) as Record<string, unknown>;
      } catch (e) {
        throw new Error(`posts/${file}: invalid front matter: ${(e as Error).message}`);
      }
      if (!meta.title || !meta.date) throw new Error(`posts/${file}: front matter needs title and date`);
      return {
        slug: file.slice(0, -3),
        title: String(meta.title),
        date: String(meta.date),
        description: String(meta.description ?? ""),
        html: Bun.markdown.html(src.slice(front[0].length)),
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

const postList = (posts: Post[]) =>
  `<ul class="posts">${posts
    .map(
      p => `<li><a href="${site.base}blog/${p.slug}/"><time datetime="${p.date}">${formatDate(p.date)}</time><span><span class="post-title">${esc(p.title)}</span>${
        p.description ? `<span class="post-desc">${esc(p.description)}</span>` : ""
      }</span><span class="arrow">→</span></a></li>`,
    )
    .join("")}</ul>`;

function write(path: string, html: string) {
  mkdirSync(path.slice(0, path.lastIndexOf("/")), { recursive: true });
  writeFileSync(path, html);
}

function build() {
  const posts = readPosts();
  rmSync(out, { recursive: true, force: true });
  cpSync("public", out, { recursive: true });

  const home = readFileSync("pages/index.html", "utf8").replace(
    "<!-- latest-posts -->",
    posts.length ? postList(posts.slice(0, 3)) : `<p class="empty">No posts yet.</p>`,
  );
  write(`${out}/index.html`, layout(`${site.name} | Gameplay & Systems Developer`, site.description, home));

  write(
    `${out}/blog/index.html`,
    layout(
      `Blog | ${site.name}`,
      `Posts by ${site.name}.`,
      `<section class="wrap-narrow page-top"><h1 class="page-title">Blog</h1><p class="page-sub">Notes on engines, rendering and making things fast.</p>${postList(posts)}</section>`,
    ),
  );
  for (const p of posts) {
    const body = `<article class="wrap-narrow page-top"><a class="back" href="${site.base}blog/">← All posts</a><header class="post-head"><time datetime="${p.date}">${formatDate(p.date)}</time><h1>${esc(p.title)}</h1>${
      p.description ? `<p class="lead">${esc(p.description)}</p>` : ""
    }</header><div class="prose">${p.html}</div></article>`;
    write(`${out}/blog/${p.slug}/index.html`, layout(`${p.title} | ${site.name}`, p.description || p.title, body));
  }
  console.log(`built ${posts.length} post(s) into ${out}/`);
}

build();

if (process.argv.includes("--serve")) {
  for (const dir of ["pages", "posts", "public"])
    watch(dir, { recursive: true }, () => {
      try {
        build();
      } catch (e) {
        console.error(e);
      }
    });

  const server = Bun.serve({
    hostname: "localhost",
    port: 3000,
    async fetch(req) {
      const path = decodeURIComponent(new URL(req.url).pathname).slice(site.base.length - 1);
      if (path.includes("..")) return new Response("Not found", { status: 404 });
      const file = Bun.file(`${out}${path}${path.endsWith("/") ? "index.html" : ""}`);
      return (await file.exists()) ? new Response(file) : new Response("Not found", { status: 404 });
    },
  });
  console.log(`serving on ${server.url}`);
}
