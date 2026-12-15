import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

export type Post = { slug: string; title: string; description: string; date: string };

const DIR = path.join(process.cwd(), 'src/content/blog');
const REQUIRED = ['title', 'description', 'date'] as const;

/** Parse one article's frontmatter, throwing if a required field is missing (build-time guard). */
export function parsePost(raw: string, slug: string): Post {
  const { data } = matter(raw);
  for (const field of REQUIRED) {
    if (typeof data[field] !== 'string' || !data[field].trim()) {
      throw new Error(`Blog post "${slug}" is missing the "${field}" frontmatter field (quote dates as strings)`);
    }
  }
  return { slug, title: data.title, description: data.description, date: data.date };
}

/** All articles, newest first. Reads `src/content/blog/*.mdx` at build/request time. */
export function getAllPosts(): Post[] {
  return fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith('.mdx'))
    .map((f) => parsePost(fs.readFileSync(path.join(DIR, f), 'utf8'), f.replace(/\.mdx$/, '')))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function getPost(slug: string): Post | null {
  return getAllPosts().find((p) => p.slug === slug) ?? null;
}
