import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseSync } from 'vite';
import { describe, expect, it } from 'vitest';

// HeroUI draws form controls in the "secondary" variant on a surface (a card, an alert, a field with a surface
// colour); in the default one their empty box or circle has the surface's own colour in dark mode and can't be
// seen. Read from the source, so it needs no browser; what a helper component puts into a card elsewhere it
// can't see. The secondary variant on the page itself is fine, so only the other way round counts.
// A control marked with data-on-map floats over a map that lies on a surface; it keeps the default variant.

const UI = join(import.meta.dirname, '../src/ui');
const CONTROLS = new Set(['Checkbox', 'RadioGroup', 'Input', 'Select', 'TextArea']);
const SURFACE_TAGS = /^(Card|Alert)(\.|$)/;
const SURFACE_CLASS = /(^|\s)bg-surface(-[a-z]+)?(\s|$)/;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.tsx') ? [join(dir, e.name)] : [],
  );
}

// A node of the syntax tree (ESTree with JSX), only the fields read here.
interface Node {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}
interface Jsx extends Node {
  openingElement: { name: Node; attributes: (Node & { name: Node; value: Node | null })[] };
}
const isJsx = (n: Node): n is Jsx => n.type === 'JSXElement';
const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && 'type' in v;
const children = (n: Node): Node[] => Object.values(n).flat().filter(isNode);

interface Finding {
  where: string;
  control: string;
  surface: boolean;
  variant?: string;
}

function findings(file: string): Finding[] {
  const code = readFileSync(file, 'utf8');
  const { program, errors } = parseSync(file, code);
  if (errors.length) throw new Error(`${file}: ${errors[0]!.message}`);
  const text = (n: Node) => code.slice(n.start, n.end);
  const tag = (n: Jsx) => text(n.openingElement.name);
  const attrNode = (n: Jsx, name: string) =>
    n.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && text(a.name) === name);
  // the literal parts of a string or a template, enough to find a class or a variant
  const attr = (n: Jsx, name: string) => {
    const value = attrNode(n, name)?.value;
    return value ? text(value).replace(/^[{`'"]+|[}`'"]+$/g, '') : undefined;
  };
  const isSurface = (n: Jsx) => SURFACE_TAGS.test(tag(n)) || SURFACE_CLASS.test(attr(n, 'className') ?? '');
  const hasSurfaceInside = (n: Node): boolean =>
    children(n).some((c) => (isJsx(c) && isSurface(c)) || hasSurfaceInside(c));

  const out: Finding[] = [];
  const walk = (node: Node, ancestors: Jsx[]) => {
    if (isJsx(node)) {
      if (CONTROLS.has(tag(node)) && !attrNode(node, 'data-on-map')) {
        const surface = ancestors.some(isSurface) || hasSurfaceInside(node);
        const line = code.slice(0, node.start).split('\n').length;
        out.push({ where: `${relative(UI, file)}:${line}`, control: tag(node), surface, variant: attr(node, 'variant') });
      }
      ancestors = [...ancestors, node];
    }
    for (const c of children(node)) walk(c, ancestors);
  };
  walk(program as unknown as Node, []);
  return out;
}

describe('form controls', () => {
  const all = files(UI).flatMap(findings);

  it('finds the controls it checks', () => {
    expect(all.length).toBeGreaterThan(0);
  });

  it('use the secondary variant on a surface', () => {
    const wrong = all.filter((f) => f.surface && f.variant !== 'secondary').map((f) => `${f.where} ${f.control}`);
    expect(wrong).toEqual([]);
  });
});
