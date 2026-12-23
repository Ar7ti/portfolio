/** What the page hands to the 3D code, as JSON next to the stage (see Stage.astro). */
export interface ObjectInfo {
  src: string;
  /** Resting angle in degrees. */
  turn: number;
}

export interface StageWork {
  slug: string;
  title: string;
  label: string;
  /** One line on what it is. */
  what: string;
  room: string;
  /** The room colour needs light text. */
  dark: boolean;
  cover: string;
  coverLarge: string;
  href: string;
  results: { value: string; label: string }[];
  stack: string;
  object: ObjectInfo;
}
