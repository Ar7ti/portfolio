/**
 * One 3D object that is first a line drawing and then fills with colour, from the ground up.
 *
 * Two passes go to textures: the lit object, and its normals + depth + height. A plane in the scene
 * then finds the edges between neighbouring pixels, so any mesh gets clean outlines, not only boxy ones.
 */
import {
  Box3,
  Color,
  DirectionalLight,
  Group,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { breathe } from './math';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const FIT = 1.5;

export class ObjectView {
  /** Put this in a scene; it is 2 × 2 units and always faces the camera. */
  readonly plane: Mesh<PlaneGeometry, ShaderMaterial>;
  yaw = 0;
  pitch = 0.16;
  /** 0 → 1: how much of the drawing, and of the colour, is there. */
  lines = 0;
  fill = 0;

  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(24, 1, 1, 30);
  private readonly pivot = new Group();
  private readonly loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private readonly cache = new Map<string, Promise<Object3D>>();
  private readonly colour: WebGLRenderTarget;
  private readonly shape: WebGLRenderTarget;
  private readonly shapeMat: ShaderMaterial;
  private current: Object3D | null = null;
  private wanted = '';
  private size = 0;

  private constructor(private readonly renderer: WebGLRenderer) {
    this.colour = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 });
    this.colour.texture.minFilter = LinearFilter;
    this.shape = new WebGLRenderTarget(4, 4, { type: HalfFloatType });
    this.shape.texture.minFilter = this.shape.texture.magFilter = NearestFilter;

    this.scene.environmentIntensity = 0.62;
    const key = new DirectionalLight('#fff6ea', 1.75);
    key.position.set(-3, 5, 5);
    const rim = new DirectionalLight('#dbe8ff', 0.9);
    rim.position.set(4, 2, -4);
    this.scene.add(key, rim, this.pivot);
    this.camera.position.z = FIT / Math.tan((this.camera.fov * Math.PI) / 360);

    this.shapeMat = new ShaderMaterial({
      uniforms: { toObject: { value: new Matrix4() }, low: { value: -1 }, tall: { value: 2 } },
      vertexShader: /* glsl */ `
        uniform mat4 toObject; uniform float low; uniform float tall;
        varying vec3 vN; varying float vD; varying float vH;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vH = ((toObject * w).y - low) / tall;
          vec4 mv = viewMatrix * w;
          vN = normalize(normalMatrix * normal);
          vD = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN; varying float vD; varying float vH;
        void main() { vec3 n = normalize(vN); gl_FragColor = vec4(n.xy, vD, 0.02 + clamp(vH, 0.0, 1.0)); }`,
    });

    this.plane = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          colour: { value: this.colour.texture },
          shape: { value: this.shape.texture },
          texel: { value: new Vector2(1, 1) },
          paper: { value: new Color('#ffffff') },
          ink: { value: new Color('#000000') },
          lines: { value: 0 },
          fill: { value: 0 },
          alpha: { value: 1 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D colour, shape; uniform vec2 texel; uniform vec3 paper, ink;
          uniform float lines, fill, alpha; varying vec2 vUv;
          float luma(vec2 p) { vec4 c = texture2D(colour, p); return sqrt(max(dot(c.rgb, vec3(0.3, 0.6, 0.1)), 0.0)); }
          void pair(vec2 at, vec2 o, vec4 c, inout float edge, inout float height, inout float tone) {
            vec4 a = texture2D(shape, at + o), b = texture2D(shape, at - o);
            float ha = step(0.01, a.a), hb = step(0.01, b.a), hc = step(0.01, c.a);
            height = max(height, max(a.a, b.a));
            edge = max(edge, abs(ha - hb));
            edge = max(edge, max(abs(ha - hc), abs(hb - hc)));
            float all3 = ha * hb * hc;
            edge = max(edge, all3 * smoothstep(0.35, 0.75, distance(a.xy, b.xy)));
            edge = max(edge, all3 * smoothstep(0.02, 0.05, abs(a.z + b.z - 2.0 * c.z)));
            tone = max(tone, all3 * smoothstep(0.13, 0.32, abs(luma(at + o) - luma(at - o))));
          }
          void main() {
            // Four looks inside every screen pixel keep the pen lines smooth.
            float edge = 0.0, h = 0.0, cover = 0.0;
            for (int i = 0; i < 4; i++) {
              vec2 at = vUv + texel * 0.5 * vec2(i == 0 || i == 3 ? -0.5 : 0.5, i < 2 ? -0.5 : 0.5);
              vec4 c = texture2D(shape, at);
              float e = 0.0, tone = 0.0;
              h = max(h, c.a);
              pair(at, vec2(texel.x, 0.0), c, e, h, tone);
              pair(at, vec2(0.0, texel.y), c, e, h, tone);
              pair(at, texel * 0.72, c, e, h, tone);
              pair(at, texel * vec2(0.72, -0.72), c, e, h, tone);
              edge += max(e, tone * 0.6) * 0.25;
              cover += step(0.01, c.a) * 0.25;
            }
            if (h < 0.01) discard;
            float there = 1.0 - smoothstep(lines - 0.03, lines, h);
            float full = 1.0 - smoothstep(fill - 0.004, fill, h);
            vec4 lit = texture2D(colour, vUv);
            float body = cover * there;
            vec3 rgb = paper; float a = body;
            float sweep = (1.0 - smoothstep(0.0, 0.012, abs(h - fill))) * step(0.001, fill) * step(fill, 1.01) * body;
            float l = max(edge * there, sweep);
            rgb = mix(rgb, ink, l); a = max(a, l);
            vec3 solid = lit.rgb / max(lit.a, 0.001);
            rgb = mix(rgb, solid, full); a = mix(a, lit.a, full);
            gl_FragColor = vec4(min(rgb, 1.0), a * alpha);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.plane.renderOrder = 20;
    this.plane.visible = false;
  }

  /** Sides of the textures in pixels, for a plane shown at this size on screen. */
  resize(cssSize: number, dpr: number) {
    const px = Math.round(Math.min(1500, cssSize * Math.max(dpr, 1.5)));
    if (Math.abs(px - this.size) < 2) return;
    this.size = px;
    this.colour.setSize(px, px);
    this.shape.setSize(px, px);
    const w = (px / cssSize) * 0.62;
    this.set('texel', new Vector2(w / px, w / px));
  }

  private set(name: string, value: unknown) {
    const u = this.plane.material.uniforms[name];
    if (u) u.value = value;
  }

  paint(paper: string, ink: string) {
    (this.plane.material.uniforms['paper']?.value as Color).set(paper);
    (this.plane.material.uniforms['ink']?.value as Color).set(ink);
  }

  /** In steps with pauses, because every step is heavy on a phone. */
  static async create(renderer: WebGLRenderer): Promise<ObjectView> {
    const view = new ObjectView(renderer);
    const room = new RoomEnvironment();
    await renderer.compileAsync(room, view.camera).catch(() => undefined);
    const pmrem = new PMREMGenerator(renderer);
    await breathe();
    view.scene.environment = pmrem.fromScene(room, 0.04, 0.1, 100, { size: 128 }).texture;
    pmrem.dispose();
    await breathe();
    return view;
  }

  preload(src: string): Promise<Object3D> {
    let got = this.cache.get(src);
    if (!got) {
      got = this.loader.loadAsync(src).then((gltf) => {
        // Blender's units: already centred and two units tall; centre again after the packing.
        const box = new Box3().setFromObject(gltf.scene);
        const centre = box.getCenter(new Vector3());
        const g = new Group();
        gltf.scene.position.sub(centre);
        g.add(gltf.scene);
        g.userData['low'] = box.min.y - centre.y;
        g.userData['tall'] = box.max.y - box.min.y;
        // Whatever the shape, the turning object stays inside the plane.
        const r = Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
        const top = (box.max.y - box.min.y) / 2;
        g.userData['fit'] = Math.min(1.22 / Math.max(top, 0.001), 1.38 / Math.max(r, 0.001));
        return g;
      });
      this.cache.set(src, got);
      got.catch(() => this.cache.delete(src));
    }
    return got;
  }

  /** Shows an object, drawing nothing until `lines` and `fill` grow. */
  async show(src: string): Promise<boolean> {
    this.wanted = src;
    const o = await this.preload(src);
    if (this.wanted !== src) return false;
    if (this.current !== o) {
      if (this.current) this.pivot.remove(this.current);
      this.current = o;
      o.scale.setScalar(o.userData['fit'] as number);
      this.pivot.add(o);
      const low = this.shapeMat.uniforms['low'];
      const tall = this.shapeMat.uniforms['tall'];
      if (low) low.value = o.userData['low'];
      if (tall) tall.value = o.userData['tall'];
    }
    await this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined);
    return this.wanted === src;
  }

  get ready() {
    return this.current !== null;
  }

  render(alpha = 1) {
    if (!this.current || alpha <= 0.001 || this.lines <= 0.001) {
      this.plane.visible = false;
      return;
    }
    this.plane.visible = true;
    this.set('lines', this.lines * 1.09);
    this.set('fill', this.fill * 1.09);
    this.set('alpha', alpha);
    this.pivot.rotation.set(this.pitch, this.yaw, 0, 'XYZ');
    this.pivot.updateMatrixWorld(true);
    (this.shapeMat.uniforms['toObject']?.value as Matrix4).copy(this.current.matrixWorld).invert();

    const r = this.renderer;
    const target = r.getRenderTarget();
    const clear = r.getClearAlpha();
    r.setClearAlpha(0);
    r.setRenderTarget(this.colour);
    r.clear();
    r.render(this.scene, this.camera);
    this.scene.overrideMaterial = this.shapeMat;
    r.setRenderTarget(this.shape);
    r.clear();
    r.render(this.scene, this.camera);
    this.scene.overrideMaterial = null;
    r.setRenderTarget(target);
    r.setClearAlpha(clear);
  }
}
