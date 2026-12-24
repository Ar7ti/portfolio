import { getCollection, type CollectionEntry } from 'astro:content';

export type Work = CollectionEntry<'works'>['data'] & { slug: string; href: string; dark: boolean };

/** WCAG relative luminance of a #rrggbb colour. */
export function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** White text on the room colour if it is the more readable of the two. */
export const isDark = (hex: string) =>
  1.05 / (luminance(hex) + 0.05) > (luminance(hex) + 0.05) / 0.0576;

/** All projects in the order they are shown. */
export async function works(): Promise<Work[]> {
  const all = await getCollection('works');
  return all
    .filter((e) => !e.data.hidden)
    .sort((a, b) => a.data.order - b.data.order)
    .map((e) => ({ ...e.data, slug: e.id, href: `/work/${e.id}`, dark: isDark(e.data.room) }));
}
