import { Fragment } from 'react';
import { Link as RouterLink } from 'react-router';
import { Kbd } from '@heroui/react';

const TOKEN = /(\*\*[^*]+\*\*|`[^`]+`|\[\[[^\]]+\]\]|\[[^\]]+\]\([^)\s]+\))/g;

/** Replaces {name} placeholders with values (unknown names are left as they are). */
const fill = (text, vars = {}) =>
  String(text).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));

/**
 * Renders the small markup used in src/i18n/en.js: **bold**, `code`, [label](#/route or URL)
 * and [[keys]]. Text is never parsed as HTML.
 */
export function RichText({ text, vars }) {
  const parts = fill(text, vars).split(TOKEN);
  return parts.map((p, i) => {
    if (!p) return null;
    if (p.startsWith('**') && p.endsWith('**')) return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (p.startsWith('`') && p.endsWith('`')) {
      return (
        <code key={i} className="rounded bg-surface-secondary px-1 font-mono text-[0.9em]">
          {p.slice(1, -1)}
        </code>
      );
    }
    if (p.startsWith('[[') && p.endsWith(']]')) return <Kbd key={i}>{p.slice(2, -2)}</Kbd>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(p);
    if (link) {
      const [, label, href] = link;
      if (href.startsWith('#/')) {
        return (
          <RouterLink key={i} to={href.slice(1)} className="underline">
            {label}
          </RouterLink>
        );
      }
      if (/^https:\/\//.test(href)) {
        return (
          <a key={i} href={href} target="_blank" rel="noopener noreferrer" className="underline">
            {label}
          </a>
        );
      }
      return <Fragment key={i}>{label}</Fragment>;
    }
    return <Fragment key={i}>{p}</Fragment>;
  });
}
