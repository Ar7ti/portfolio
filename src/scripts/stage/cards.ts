/** The cards: thin solid plates with the cover on the front, facts on the back and a soft shadow. */
import {
  CanvasTexture,
  Color,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  Texture,
  type WebGLRenderer,
} from 'three';
import { CARD_H, CARD_W } from './poses';
import type { StageWork } from './types';

const R = 0.17;
const DEPTH = 0.085;

function rounded(w: number, h: number, r: number): Shape {
  const s = new Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

const face = new ShapeGeometry(rounded(CARD_W, CARD_H, R), 10);
{
  const uv = face.attributes['uv'];
  if (uv)
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) / CARD_W + 0.5, uv.getY(i) / CARD_H + 0.5);
}
const body = new ExtrudeGeometry(rounded(CARD_W, CARD_H, R), {
  depth: DEPTH,
  bevelEnabled: false,
  curveSegments: 10,
});
body.translate(0, 0, -DEPTH / 2);
const shadowPlane = new PlaneGeometry(CARD_W * 1.7, CARD_H * 1.8);

/** The cover in its true colours, plus a window reflection that slides as the card turns. */
function faceMaterial(map: Texture): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { map: { value: map } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = mv.xyz;
        vN = normalMatrix * normal;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        vec3 col = texture2D(map, vUv).rgb;
        vec3 n = normalize(vN + vec3(vUv - 0.5, 0.0) * 0.22);
        vec3 r = reflect(normalize(vV), n);
        float band = r.x * 0.8 + r.y * 0.6;
        float glare = smoothstep(0.22, 0.5, band) * (1.0 - smoothstep(0.62, 0.95, band));
        col = mix(col, vec3(1.0), glare * 0.2);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

function shadowMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { strength: { value: 0.3 } },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float strength; varying vec2 vP;
      void main() {
        vec2 q = abs(vP) - vec2(${(CARD_W / 2 - 0.35).toFixed(2)}, ${(CARD_H / 2 - 0.35).toFixed(2)});
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        float a = 1.0 - smoothstep(-0.55, 0.85, d);
        gl_FragColor = vec4(0.05, 0.06, 0.1, a * a * strength);
      }`,
  });
}

export async function loadTexture(renderer: WebGLRenderer, src: string): Promise<Texture> {
  const res = await fetch(src);
  if (!res.ok) throw new Error(`cover not found: ${src}`);
  // Decoded and turned the right way up away from the main thread.
  const image = await createImageBitmap(await res.blob(), { imageOrientation: 'flipY' });
  const t = new Texture(image);
  t.flipY = false;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

function wrapped(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && g.measureText(`${line} ${word}`).width > width) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  return [...lines, line];
}

/** The back of a card, drawn once when the card first comes to the front. */
function backTexture(work: StageWork): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1280;
  c.height = 960;
  const g = c.getContext('2d');
  if (g) {
    const ink = work.dark ? '#ffffff' : '#14161a';
    g.fillStyle = work.room;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = ink;
    g.textBaseline = 'alphabetic';
    // Large type and one subject: this side is for reading.
    g.font = '800 200px Anybody, sans-serif';
    const size = Math.min(128, (200 * 1120) / g.measureText(work.title).width);
    g.font = `800 ${size}px Anybody, sans-serif`;
    g.fillText(work.title, 80, 80 + size * 0.8);
    let y = 80 + size * 0.8 + 88;
    g.font = '500 48px "Schibsted Grotesk", sans-serif';
    for (const line of wrapped(g, work.what, 1120)) {
      g.fillText(line, 80, y);
      y += 62;
    }
    y = 560;
    for (const r of work.results) {
      g.globalAlpha = 0.28;
      g.fillRect(80, y - 64, 1120, 3);
      g.globalAlpha = 1;
      g.font = '800 62px Anybody, sans-serif';
      g.fillText(r.value, 80, y + 14);
      g.font = '500 42px "Schibsted Grotesk", sans-serif';
      g.fillText(r.label, 440, y + 10, 760);
      y += 112;
    }
    g.font = '500 38px "Schibsted Grotesk", sans-serif';
    g.fillText(work.label, 80, 896, 1120);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export interface Deck {
  /** Shared by every card of a project. */
  front: ShaderMaterial;
  edge: MeshBasicMaterial;
}

export function deckOf(work: StageWork, map: Texture): Deck {
  const edge = new Color(work.room).lerp(
    new Color(work.dark ? '#ffffff' : '#000000'),
    work.dark ? 0.16 : 0.14,
  );
  return { front: faceMaterial(map), edge: new MeshBasicMaterial({ color: edge }) };
}

export class Card extends Group {
  readonly solid: Mesh;
  private readonly shadow: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly back: Mesh<ShapeGeometry, MeshBasicMaterial>;
  private drawn = false;

  constructor(
    readonly work: StageWork,
    deck: Deck,
    shadowMat: ShaderMaterial,
  ) {
    super();
    this.solid = new Mesh(body, deck.edge);
    const front = new Mesh(face, deck.front);
    front.position.z = DEPTH / 2 + 0.002;
    this.back = new Mesh(face, new MeshBasicMaterial({ color: work.room, side: DoubleSide }));
    this.back.position.z = -DEPTH / 2 - 0.002;
    this.back.rotation.y = Math.PI;
    this.shadow = new Mesh(shadowPlane, shadowMat);
    this.shadow.position.set(0.1, -0.24, -0.3);
    this.add(this.solid, front, this.back, this.shadow);
  }

  set shade(v: boolean) {
    this.shadow.visible = v;
  }

  drawBack() {
    if (this.drawn) return;
    this.drawn = true;
    this.back.material.map = backTexture(this.work);
    this.back.material.color.set('#ffffff');
    this.back.material.needsUpdate = true;
  }
}

export { shadowMaterial };
