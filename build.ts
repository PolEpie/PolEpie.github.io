// Builds the site into dist/. `bun build.ts --serve` also rebuilds on change and serves on http://localhost:3000.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, watch, writeFileSync } from "node:fs";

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
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&amp;family=Newsreader:ital,opsz,wght@0,60,500;1,60,500&amp;display=swap">
<link rel="stylesheet" href="${b}style.css">
</head>
<body id="top">
<header class="masthead wrap">
  <a class="brand" href="${b}"><img src="${b}me.jpg" width="38" height="38" alt="">${esc(site.name)}</a>
  <nav><a href="${b}blog/">Writing</a><a href="${b}#projects">Projects</a><a href="${b}#story">My story</a><a href="${b}#contact">Contact</a></nav>
</header>
<main>
${body}
</main>
<footer class="wrap"><span>© ${new Date().getFullYear()} ${esc(site.name)}</span><a href="#top">Back to top ↑</a></footer>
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
    .map(p => {
      const art = `blog/${p.slug}.webp`;
      return `<li><a href="${site.base}blog/${p.slug}/">
        ${existsSync(`public/${art}`) ? `<img src="${site.base}${art}" width="100" height="72" alt="">` : ""}
        <span class="summary"><strong>${esc(p.title)}</strong>${p.description ? `<span>${esc(p.description)}</span>` : ""}</span>
        <time datetime="${p.date}">${formatDate(p.date)}</time>
      </a></li>`;
    })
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
      `Writing | ${site.name}`,
      `Posts by ${site.name} on game engines, rendering and performance.`,
      `<section class="wrap archive"><h1>Writing</h1>${postList(posts)}</section>`,
    ),
  );
  for (const p of posts) {
    const body = `<article class="wrap"><a class="back" href="${site.base}blog/">← All posts</a><header class="post-head"><time datetime="${p.date}">${formatDate(p.date)}</time><h1>${esc(p.title)}</h1>${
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
