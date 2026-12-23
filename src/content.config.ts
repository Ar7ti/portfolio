/**
 * Content collections. Every claim carries FACTS.md ids: the build fails if a number has no
 * FACTS id or an id doesn't exist (see src/content/facts.ts).
 */
import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { factIds, findFactProblems } from './content/facts';

const ids = factIds();
const factId = z.string().refine((id) => ids.has(id), { message: 'Unknown FACTS.md id' });
const facts = z.array(factId);

/** A piece of copy. `**word**` is bold. */
const claim = z.strictObject({
  text: z.string(),
  facts: facts.default([]),
  /** Why a number here needs no FACTS id (e.g. "HTTP status code"). */
  nofacts: z.string().optional(),
  /** Kirill's own statement. */
  source: z.literal('Kirill').optional(),
});

const link = z.strictObject({ label: z.string(), href: z.url(), facts: facts.min(1) });

const image = z.strictObject({
  kind: z.literal('image').default('image'),
  /** Path without extension: `<src>.webp`, or `<src>-sm/-lg/-full.webp`. */
  src: z.string().startsWith('/media/'),
  alt: z.string().min(1),
  caption: claim.optional(),
  href: z.url().optional(),
});

/** A muted loop: `<src>.webm`, `<src>.mp4` and a poster. */
const video = z.strictObject({
  kind: z.literal('video'),
  src: z.string().startsWith('/media/'),
  poster: z.string().startsWith('/media/'),
  alt: z.string().min(1),
  caption: claim.optional(),
});

/** Runs the "no number without a FACTS id" rule on a whole entry. */
function sourced<T extends z.ZodType>(schema: T) {
  return schema.superRefine((data, ctx) => {
    for (const problem of findFactProblems(data, ids)) {
      ctx.addIssue({ code: 'custom', message: `${problem.path}: ${problem.message}` });
    }
  });
}

const works = defineCollection({
  loader: glob({ pattern: '*.yaml', base: 'src/content/works' }),
  schema: sourced(
    z.strictObject({
      order: z.number().int(),
      /** Kept in the repository but not on the site. */
      hidden: z.boolean().default(false),
      title: z.string(),
      /** For the list, when the title is long. */
      short: z.string().optional(),
      kind: z.enum(['game', 'ai', 'web', 'video']),
      label: claim,
      oneliner: claim,
      /** The one thing to know, for the list. */
      result: claim,
      /** Colour of the room on the cover (art/covers.py) and of the project's page. */
      room: z.string().regex(/^#[0-9a-f]{6}$/),
      object: z.strictObject({
        /** public/media/objects/<src>.glb */
        src: z.string(),
        name: z.string(),
        turn: z.number(),
        note: z.string(),
        facts: facts.min(1),
      }),
      results: z
        .array(
          z.strictObject({
            value: z.string(),
            label: z.string(),
            facts: facts.min(1),
            asOf: z.coerce.date().optional(),
          }),
        )
        .min(2)
        .max(3),
      stack: z.strictObject({ items: z.array(z.string()).min(1), facts: facts.min(1) }).optional(),
      media: z.array(z.union([video, image])),
      blocks: z.array(
        z.strictObject({
          lead: z.string(),
          text: z.string(),
          facts: facts.default([]),
          source: z.literal('Kirill').optional(),
        }),
      ),
      links: z.array(link).min(1),
      flow: z.strictObject({ heading: z.string(), steps: z.array(claim).min(2) }).optional(),
    }),
  ),
});

const site = defineCollection({
  loader: file('src/content/site.yaml'),
  schema: sourced(
    z.strictObject({
      title: z.string(),
      description: claim,
      og: z.strictObject({ title: z.string(), description: claim }),
      hero: z.strictObject({
        h1: z.array(z.string()).min(1),
        line: claim,
        start: z.string(),
        all: z.string(),
      }),
      list: z.strictObject({ h2: z.string(), small: z.string() }),
      kinds: z.strictObject({
        all: z.string(),
        game: z.string(),
        ai: z.string(),
        web: z.string(),
        video: z.string(),
      }),
      contact: z.strictObject({
        h2: z.string(),
        line: claim,
        copy: z.string(),
        copied: z.string(),
      }),
      footer: z.strictObject({ text: z.string(), label: z.string(), href: z.url() }),
      notFound: z.strictObject({ title: claim, body: z.string(), button: z.string() }),
    }),
  ),
});

const contacts = defineCollection({
  loader: file('src/content/contacts.yaml'),
  schema: sourced(
    z.strictObject({
      id: z.enum(['email', 'linkedin', 'github', 'cv', 'telegram']),
      label: z.string(),
      labelLong: z.string().optional(),
      display: z.string().optional(),
      href: z.string(),
      copy: z.boolean().optional(),
      facts: facts.default([]),
    }),
  ),
});

const archive = defineCollection({
  loader: file('src/content/archive.yaml'),
  schema: sourced(
    z.strictObject({
      id: z.string(),
      summary: z.string(),
      items: z.array(
        z.strictObject({
          name: z.string(),
          year: z.string(),
          text: z.string(),
          tag: z.enum(['paused', 'planned']).optional(),
          link: z.strictObject({ label: z.string(), href: z.url() }).optional(),
          facts: facts.min(1),
        }),
      ),
    }),
  ),
});

export const collections = { works, site, contacts, archive };
