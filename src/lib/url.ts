// Base-aware links. The site lives under /jordi-evals/, so never write a bare "/foo".
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

export function url(path = '/'): string {
  if (/^([a-z]+:)?\/\//i.test(path) || path.startsWith('#') || path.startsWith('mailto:')) return path;
  return `${BASE}/${path.replace(/^\//, '')}`;
}
