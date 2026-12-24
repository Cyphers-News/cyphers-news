import { blankCover, boardFace, canvas, edgePicture, FOIL, glyphPicture, namePicture, neonPicture, shelfCover, SPLIT, TONE, wrapper, type Fonts, type Print } from "./art";
import { freeTarget, mesh, picture, program, target, type GL, type Mesh, type Program, type Target } from "./gl";
import { clamp, cubeView, damp, ease, easeBack, easeOut, lerp, mix3, mul, norm, perspective, place, qAxis, qMul, qRotate, qSlerp, rayBox, turn, viewFrom, type Mat4, type Quat, type Vec3 } from "./math";
import { archMesh, BOARD, HELD_STRIDE, heldMesh, nameMesh, SCREEN, sheetMesh, shelfTape } from "./mesh";
import { ARCH, ARCH_TOP, buildScene, EDGE, RING, TAPE, toLocal, toWorld, type Bay, type Scene } from "./scene";
import * as S from "./shaders";

/**
 * The video shop, drawn with WebGL2 and nothing else: no 3D library is
 * downloaded. The page (components/video-store) tells it what is on the
 * shelves, and what each shelf is called, and listens for what happens;
 * everything you walk up to, pick up, open and wrap is in here.
 *
 * How a frame is made: the sky and the ring of arches upside down for the
 * water to reflect, then the arches, the water and the sky, then the clouds
 * from the furthest to the nearest. When a tape is in your hand all of that
 * goes out of focus behind it. Last come the glow, the shafts of sunlight
 * and the screen's colours. The big clouds are a picture painted beforehand
 * (scripts/movies/clouds.ts), so a phone only has to look them up.
 */

export type Stage = "none" | "wrapping" | "coming" | "held" | "leaving";
export type Quality = "best" | "balanced" | "fast";
/** A shelf as the page fills it: the name on its edge, and its films from left to right. */
export type Shelf = { name: string; films: Print[] };
/** A place on the picture, in the page's pixels from its top left corner. */
export type Place = { x: number; y: number; w: number; h: number };
export type ShopEvents = {
  ready: () => void;
  /** The browser took the graphics away (too many tabs, a driver restart). */
  lost: () => void;
  /** The rack in front of you, or null out on the floor. */
  place: (bay: string | null) => void;
  hover: (tape: Print | null, x: number, y: number) => void;
  held: (id: string | null, stage: Stage, open: boolean) => void;
  /** The case is open and has come to rest: where the picture of the television in it is, for the page to lay the trailer on. Null when there is none to lay it on. */
  screen: (at: Place | null) => void;
  /** An empty case pressed: somebody wants to add a film. */
  blank: () => void;
};
export type ShopOptions = { fonts: Fonts; value: (text: string) => number; still: boolean; phone: boolean; on: ShopEvents };

/** 0 none, 1 the small copy, 2 the cover itself. */
type Size = 0 | 1 | 2;
/**
 * A film's place in the shelves' picture. `got` is the best cover it has had so
 * far and `asking` the one on its way; `whole` says there is no small copy to
 * ask for. After `tries` that brought nothing it is left alone until `wait`.
 */
type Cover = { print: Print; layer: number; drawn: boolean; asking: Size; got: Size; whole: boolean; tries: number; wait: number; img: HTMLImageElement | null; slots: number[] };
/**
 * Somewhere pictures come from. One that refuses three in a row is asking for
 * quiet, not missing them, and from then on it is asked `rate` times a second,
 * no sooner than `next`. The rate falls when it refuses (once for all that were
 * asked before the last `cut`) and climbs while it keeps up, so it settles at
 * whatever the host allows. `lacks` counts small copies that did not come before
 * the first that did: if covers come and small copies never do, it has none.
 */
type Host = { refused: number; rate: number; next: number; cut: number; lacks: number };
const AT_ONCE = 10;
const host = (): Host => ({ refused: 0, rate: Infinity, next: 0, cut: -1, lacks: 0 });
type Pose = { p: Vec3; q: Quat };
type Flight = { from: Vec3; to: Vec3; rise: number; t: number; dur: number; yaw0: number; yaw1: number; pitch0: number; pitch1: number; done?: () => void };

/** How many dots across a tape may be drawn before the small copy of its cover looks soft. */
const SMALL = 104;
/**
 * The same cover 120 pixels wide, for tapes too far off to read: a tenth of the
 * size, so the shelves fill at once and a phone is not sent every cover in
 * full. Wikipedia keeps a copy of that width of every picture, and the film
 * chart makes its covers to any measure.
 */
function smallCover(url: string): string | null {
  const chart = /^(https:\/\/[a-z0-9-]+\.mzstatic\.com\/.+)\/\d+x\d+bb\.jpg$/.exec(url);
  if (chart) return `${chart[1]}/120x180bb.jpg`;
  const m = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/[a-z]+)\/(?:thumb\/)?([0-9a-f]\/[0-9a-f]{2}\/([^/]+))(?:\/\d+px-([^/]+))?$/.exec(url);
  return m ? `${m[1]}/thumb/${m[2]}/120px-${m[4] ?? m[3]}` : null;
}

const EYE = 1.6;
const FOV = (50 * Math.PI) / 180;
/** Where you arrive: far enough back to see it is a ring. A tall, thin screen comes closer, or the arches would be tiny. */
const HOME: Vec3 = [0, 1.85, 3.1];
const HOME_TALL: Vec3 = [0, 1.62, 0.6];
const ENV_AT: Vec3 = [0, 1.7, -1.5];
/** Which way the sun is: up ahead, to the left. The painted clouds are lit from here. */
const SUN_ROUND = (-38 * Math.PI) / 180;
const SUN_UP = (27 * Math.PI) / 180;
const PIXELS: Record<Quality, number> = { best: 3_000_000, balanced: 1_700_000, fast: 800_000 };
/** Just in has blank cases after its films, waiting for one: how many, and the places left empty round them. */
const BLANK = { most: 8, least: 2, gaps: 4 } as const;
/** Which shelf of it is filled first: eye level, then below, above, and the bottom; and along a shelf the middle first, which is what a phone has in front of it. */
const ORDER = [2, 1, 3, 0];
const ALONG = [2, 3, 1, 4, 0, 5];
/** Where one, two, three or four named shelves are in an arch, from the top down: round eye level, and a bare one at the bottom before a bare one at the top. */
const LEVELS = [[], [2], [2, 1], [3, 2, 1], [3, 2, 1, 0]];
/**
 * The places of a shelf in the order they are left empty. A few films stand
 * apart from one another along the whole of it, and two shelves over one
 * another, or the same shelf in two arches side by side, are never bare in
 * the same place first.
 */
const HOLES = [
  [3, 1, 5, 0, 4, 2],
  [2, 4, 0, 5, 1, 3],
  [1, 3, 5, 0, 4, 2],
  [4, 2, 0, 5, 1, 3],
];

/** The frames of this look, how many of them late; how long one took before the last step down, and from what size; looks to sit out, now and the next time; good looks so far, and how many it takes. */
const FRESH = { n: 0, sum: 0, late: 0, was: 0, from: 1, rest: 0, sit: 30, good: 0, wait: 5 };

export class Shop {
  private gl: GL;
  private scene: Scene;
  private on: ShopEvents;
  private fonts: Fonts;
  private value: (text: string) => number;
  private still: boolean;
  private phone: boolean;

  private pSky!: Program;
  private pArch!: Program;
  private pName!: Program;
  private pEdge!: Program;
  private pBig!: Program;
  private pTapes!: Program;
  private pWater!: Program;
  private pPuff!: Program;
  private pRays!: Program;
  private pRain!: Program;
  private pHeld!: Program;
  private pSheet!: Program;
  private pDown!: Program;
  private pUp!: Program;
  private pBack!: Program;
  private pFinal!: Program;
  private mArch!: Mesh;
  private mName!: Mesh;
  private mEdge!: Mesh;
  private mTape!: Mesh;
  private mPuff!: Mesh;
  private mRain!: Mesh;
  private mHeld!: Mesh;
  private mSheet!: Mesh;
  private mQuad!: Mesh;
  private inst!: WebGLBuffer;
  private instData: Float32Array;
  private instDirty = true;
  /** How many cases there are to draw: the empty places are left out. */
  private cases = 0;
  private edgeInst!: WebGLBuffer;
  /** The names on the shelves as they were last drawn, and how many. */
  private edgeNow = "";
  private edges = 0;
  private puffInst!: WebGLBuffer;
  private puffData: Float32Array;

  private tNames!: WebGLTexture;
  private tEdges!: WebGLTexture;
  private tNeon!: WebGLTexture;
  private tClouds!: WebGLTexture;
  private tPuffs!: WebGLTexture;
  private tWaves!: WebGLTexture;
  private tGlyphs!: WebGLTexture;
  private painted = false;
  private puffed = false;
  private tCovers!: WebGLTexture;
  private tEnv: WebGLTexture | null = null;
  private envReady = false;
  private envAgain = 0;
  private tWrap: WebGLTexture | null = null;
  private tBoard: WebGLTexture | null = null;
  private aniso = 0;
  private hdr = 0;
  private samples = 4;

  private W = 0;
  private H = 0;
  private cssW = 1;
  private cssH = 1;
  private scale = 1;
  private quality: Quality;
  private msFb: WebGLFramebuffer | null = null;
  private msColor: WebGLRenderbuffer | null = null;
  private msDepth: WebGLRenderbuffer | null = null;
  private mirror: Target | null = null;
  private mirrorDepth: WebGLRenderbuffer | null = null;
  private sceneT: Target | null = null;
  private frontT: Target | null = null;
  private chain: Target[] = [];
  private soft: Target | null = null;
  private rays: Target | null = null;

  // the covers on the shelves
  private coverW: number;
  private coverH: number;
  private levels: number;
  private layers = 0;
  private covers = new Map<string, Cover>();
  private behind = new Map<string, Print>();
  private behindImg: { id: string; img: HTMLImageElement } | null = null;
  private slotFilm: (string | null)[];
  private slotBlank: boolean[];
  private slotPull: Float32Array;
  private slotGlow: Float32Array;
  private slotGone = -1;
  private loading = 0;
  private hosts = [host(), host()];
  /** Wikipedia's pictures, or Apple's. */
  private hostOf = (url: string) => this.hosts[url.startsWith("https://upload.wikimedia.org/") ? 0 : 1];
  private scratch: { c: HTMLCanvasElement; x: CanvasRenderingContext2D }[] = [];

  // where you are
  private eye: Vec3 = [...HOME];
  private yaw = 0;
  private pitch = 0.04;
  private spinYaw = 0;
  private spinPitch = 0;
  private flight: Flight | null = null;
  private bay: Bay | null = null;
  private pan = 0;
  private lift = 0;
  private panGo = 0;
  private liftGo = 0;
  private keys = new Set<string>();
  private hovered = -1;
  /** Where the mouse is on the picture, and where you stood when what is under it was last worked out: the shop can move while the mouse does not. */
  private mouse: { x: number; y: number } | null = null;
  private pointedFrom: number[] = [];
  private focused = -1;
  private pointer: { id: number; x: number; y: number; x0: number; y0: number; t0: number; moved: boolean; what: "look" | "tape" | "done" } | null = null;
  private shift = 0;
  private shiftGo = 0;
  private lower = 0;
  private lowerGo = 0;
  /** How much of the picture no panel covers, across and down. */
  private free = { x: 1, y: 1 };
  private freeGo = { x: 1, y: 1 };

  // the tape in your hand
  private stage: Stage = "none";
  private held: Print | null = null;
  private heldSlot = -1;
  private from: Pose = { p: [0, 1.4, -1], q: [0, 0, 0, 1] };
  private hand = 0;
  private openGo = 0;
  private openT = 0;
  private lookYaw = 0;
  private lookPitch = 0;
  private lookYawV = 0;
  private lookPitchV = 0;
  private faceGo = 0;
  private wrapT = -1;
  private waitYaw = 0;
  private sweep = 1;
  private focus = 0;
  /** Where the page was last told the television's picture is. */
  private told: Place | null = null;
  private afterWrap: (() => void) | null = null;
  /** Whoever asked for the wrap is waiting to hear it is over, however it ended. */
  private wrapDone: (() => void) | null = null;

  private raf = 0;
  private last = 0;
  private time = 0;
  private paused = false;
  private gone = false;
  private busyAt = 0;
  /** How long a frame takes here, in milliseconds. */
  private pace = 16;
  /** How well the machine keeps up: see watchSpeed. */
  private watch = { ...FRESH };
  private fade = 0;
  private fadeGo = 1;
  private blink: { t: number; mid: () => void } | null = null;
  private vp: Mat4 = new Float32Array(16);
  private ro: ResizeObserver;
  private cleanup: (() => void)[] = [];

  constructor(private canvas: HTMLCanvasElement, opts: ShopOptions) {
    this.on = opts.on;
    this.fonts = opts.fonts;
    this.value = opts.value;
    this.still = opts.still;
    this.phone = opts.phone;
    this.quality = opts.phone ? "balanced" : "best";
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
    if (!gl) throw new Error("no webgl2");
    this.gl = gl;
    this.scene = buildScene();
    this.puffData = new Float32Array(this.scene.puffs.length * 8);
    this.coverH = opts.phone ? 256 : 384;
    this.coverW = opts.phone ? 200 : 296;
    this.levels = 6;
    this.instData = new Float32Array(this.scene.slots.length * 12);
    this.slotFilm = this.scene.slots.map(() => null);
    this.slotBlank = this.scene.slots.map(() => false);
    this.slotPull = new Float32Array(this.scene.slots.length);
    this.slotGlow = new Float32Array(this.scene.slots.length);
    this.setup();
    this.listen();
    // a new size empties the picture, so it is drawn again before anybody sees that
    const resized = () => {
      if (canvas.clientWidth && this.measure()) this.draw();
    };
    this.ro = new ResizeObserver(resized);
    this.ro.observe(canvas);
    // moved to a sharper or a coarser screen
    let sharp: MediaQueryList | null = null;
    const screen = () => {
      sharp?.removeEventListener("change", screen);
      if (sharp) resized();
      sharp = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      sharp.addEventListener("change", screen);
    };
    screen();
    this.cleanup.push(() => sharp?.removeEventListener("change", screen));
    this.measure();
    void this.load();
    this.raf = requestAnimationFrame(this.frame);
  }

  // ---- making things ------------------------------------------------------------

  private setup() {
    const gl = this.gl;
    const float = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
    this.hdr = float ? gl.RGBA16F : gl.RGBA8;
    if (gl.getExtension("EXT_texture_filter_anisotropic")) this.aniso = Math.min(this.phone ? 4 : 8, gl.getParameter(0x84ff) as number);
    const most = float ? (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array) : new Int32Array([4]);
    this.samples = Math.min(4, most.length ? most[0] : 0);

    this.pSky = program(gl, S.QUAD_FAR_VS, S.SKY_FS, "sky");
    this.pArch = program(gl, S.ARCH_VS, S.ARCH_FS, "arch");
    this.pName = program(gl, S.NAME_VS, S.NEON_FS, "names");
    this.pEdge = program(gl, S.EDGE_VS, S.NEON_FS, "shelf names");
    this.pBig = program(gl, S.BIG_VS, S.NEON_FS, "sign");
    this.pTapes = program(gl, S.TAPES_VS, S.TAPES_FS, "tapes");
    this.pWater = program(gl, S.WATER_VS, S.WATER_FS, "water");
    this.pPuff = program(gl, S.PUFF_VS, S.PUFF_FS, "clouds");
    this.pRays = program(gl, S.QUAD_VS, S.RAYS_FS, "rays");
    this.pRain = program(gl, S.RAIN_VS, S.RAIN_FS, "rain");
    this.pHeld = program(gl, S.HELD_VS, S.HELD_FS, "held");
    this.pSheet = program(gl, S.SHEET_VS, S.SHEET_FS, "sheet");
    this.pDown = program(gl, S.QUAD_VS, S.DOWN_FS, "down");
    this.pUp = program(gl, S.QUAD_VS, S.UP_FS, "up");
    this.pBack = program(gl, S.QUAD_VS, S.BACK_FS, "back");
    this.pFinal = program(gl, S.QUAD_VS, S.FINAL_FS, "final");

    const names = namePicture(this.scene.signs, this.fonts, this.value);
    this.tNames = picture(gl, names.c, { aniso: this.aniso });
    const { c } = canvas(4, 4);
    this.tEdges = picture(gl, c);
    this.tNeon = picture(gl, c);
    this.tClouds = picture(gl, c, { mips: false });
    this.tPuffs = picture(gl, c);
    this.tWaves = picture(gl, ripplePicture(), { raw: true, repeat: true, aniso: this.aniso });
    this.tGlyphs = picture(gl, glyphPicture(), { raw: true });

    // the arches: one shape, drawn as many times as there are arches
    const each = new Float32Array(this.scene.bays.length * 11);
    this.scene.bays.forEach((b, i) => {
      const pic = names.uv.get(b.id)!;
      each.set([b.o[0], b.o[2], Math.cos(b.yaw), Math.sin(b.yaw), ...TONE[b.tone], pic.x, pic.y, pic.w, pic.h], i * 11);
    });
    const perArch = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, perArch);
    gl.bufferData(gl.ARRAY_BUFFER, each, gl.STATIC_DRAW);
    const once = (m: Mesh, parts: [number, number, number][]) => {
      gl.bindVertexArray(m.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, perArch);
      for (const [at, n, from] of parts) {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, n, gl.FLOAT, false, 44, from * 4);
        gl.vertexAttribDivisor(at, 1);
      }
      gl.bindVertexArray(null);
    };
    this.mArch = mesh(gl, archMesh(), [3, 3, 2, 1]);
    once(this.mArch, [[4, 4, 0], [5, 3, 4]]);
    this.mName = mesh(gl, nameMesh(), [3, 2]);
    once(this.mName, [[4, 4, 0], [6, 4, 7]]);
    this.mTape = mesh(gl, shelfTape(), [3, 3, 2, 1]);
    gl.bindVertexArray(this.mTape.vao);
    this.inst = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.bufferData(gl.ARRAY_BUFFER, this.instData.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(4 + i);
      gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 48, i * 16);
      gl.vertexAttribDivisor(4 + i, 1);
    }
    gl.bindVertexArray(null);
    this.mHeld = mesh(gl, heldMesh(), [3, 3, 2, 1, 1]);
    if (HELD_STRIDE !== 10) throw new Error("held mesh");
    this.mSheet = mesh(gl, sheetMesh(), [2]);
    const square = { v: new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), i: new Uint16Array([0, 1, 2, 0, 2, 3]) };
    this.mQuad = mesh(gl, square, [2]);
    this.mEdge = mesh(gl, square, [2]);
    gl.bindVertexArray(this.mEdge.vao);
    this.edgeInst = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.edgeInst);
    gl.bufferData(gl.ARRAY_BUFFER, this.scene.bays.length * ARCH.rows.length * 48, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(4 + i);
      gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 48, i * 16);
      gl.vertexAttribDivisor(4 + i, 1);
    }
    this.mRain = mesh(gl, square, [2]);
    gl.bindVertexArray(this.mRain.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()!);
    gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(this.scene.showers.flatMap((r) => [...r.at, r.w])), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 16, 0);
    gl.vertexAttribDivisor(4, 1);
    gl.bindVertexArray(null);
    this.mPuff = mesh(gl, square, [2]);
    gl.bindVertexArray(this.mPuff.vao);
    this.puffInst = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.puffInst);
    gl.bufferData(gl.ARRAY_BUFFER, this.puffData.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(4 + i);
      gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 32, i * 16);
      gl.vertexAttribDivisor(4 + i, 1);
    }
    gl.bindVertexArray(null);

    let w = this.coverW;
    let h = this.coverH;
    for (let i = 0; i < this.levels; i++) {
      this.scratch.push(canvas(Math.max(1, w), Math.max(1, h)));
      w >>= 1;
      h >>= 1;
    }
    this.makeLayers(8);
  }

  /** Room for `n` covers on the shelves' picture; the ones already drawn are copied across. */
  private makeLayers(n: number) {
    const gl = this.gl;
    const most = Math.min(256, gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) as number);
    const want = Math.min(most, n);
    if (want <= this.layers) return;
    const old: WebGLTexture | undefined = this.tCovers;
    this.tCovers = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tCovers);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, this.levels, gl.SRGB8_ALPHA8, this.coverW, this.coverH, want);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (this.aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, 0x84fe, this.aniso);
    this.layers = want;
    // the first is the blank case
    const { x } = this.scratch[0];
    blankCover(x, this.coverW, this.coverH, this.fonts, "YOUR\nFILM\nHERE");
    this.uploadCover(0);
    if (!old) return;
    const from = gl.createFramebuffer();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    for (const c of this.covers.values()) {
      if (!c.drawn) continue;
      for (let i = 0; i < this.levels; i++) {
        gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, old, i, c.layer);
        gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, i, 0, 0, c.layer, 0, 0, this.scratch[i].c.width, this.scratch[i].c.height);
      }
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.deleteFramebuffer(from);
    gl.deleteTexture(old);
  }

  private uploadCover(layer: number) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tCovers);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    for (let i = 0; i < this.levels; i++) {
      const s = this.scratch[i];
      if (i) {
        s.x.imageSmoothingQuality = "high";
        s.x.drawImage(this.scratch[i - 1].c, 0, 0, s.c.width, s.c.height);
      }
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, i, 0, 0, layer, s.c.width, s.c.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, s.c);
    }
  }

  private drawCover(c: Cover) {
    const { x } = this.scratch[0];
    x.save();
    x.clearRect(0, 0, this.coverW, this.coverH);
    shelfCover(x, c.print, c.img, this.coverW, this.coverH, this.fonts);
    x.restore();
    this.uploadCover(c.layer);
    c.drawn = true;
  }

  private async load() {
    const gl = this.gl;
    const image = (src: string) =>
      new Promise<HTMLImageElement>((ok, no) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = no;
        i.src = src;
      });
    const small = this.phone ? "-small" : "";
    // a second try for one that does not come: without it the sky has no clouds in it
    const again = (src: string) => new Promise((r) => setTimeout(r, 900)).then(() => image(src));
    const [sky, puffs, logo] = await Promise.all([`/movies/sky${small}.webp`, `/movies/puffs${small}.webp`, "/cyphers-logo.png"].map((src) => image(src).catch(() => again(src)).catch(() => null)));
    if (this.gone) return;
    if (sky) {
      this.tClouds = picture(gl, sky, { mips: false, into: this.tClouds });
      // all the way round without a seam
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      this.painted = true;
    }
    if (puffs) {
      this.tPuffs = picture(gl, puffs, { into: this.tPuffs });
      this.puffed = true;
    }
    if (logo) this.tNeon = picture(gl, neonPicture(logo, this.fonts), { into: this.tNeon });
    this.fadeGo = 1;
    this.envAgain = 1;
    this.lit = true;
    if (this.still) this.eye = this.start();
    // you come in over the clouds and down to the middle of the ring
    if (!this.still && this.stage === "none" && !this.flight) {
      const to = this.start();
      const from: Vec3 = [to[0], to[1] + 2.6, to[2] + 7];
      this.eye = from;
      this.flight = { from, to, rise: 0, t: 0, dur: 3.1, yaw0: this.yaw, yaw1: this.yaw, pitch0: -0.1, pitch1: this.pitch };
      this.wake();
    }
    this.on.ready();
  }
  private lit = false;

  // ---- the shelves ----------------------------------------------------------------

  /**
   * Puts films on the shelves, one tape of each: for each arch its shelves
   * from the top down. What has just come in is one list, the newest first,
   * that starts in the middle of eye level. `behind` are the films there is
   * no room for: they come down out of the sky.
   */
  stock(racks: Record<string, Shelf[]>, behind: Print[] = []) {
    this.behind = new Map(behind.map((p) => [p.id, p]));
    const want = new Map<string, Print>();
    for (const shelf of Object.values(racks).flat()) for (const p of shelf.films) want.set(p.id, p);
    // keep what is already drawn; free the rest
    const taken = new Set<number>([0]);
    for (const [id, c] of this.covers) {
      const p = want.get(id);
      if (!p) this.covers.delete(id);
      else {
        taken.add(c.layer);
        c.slots = [];
        if (p.poster !== c.print.poster || p.title !== c.print.title || p.shelf !== c.print.shelf) {
          if (p.poster !== c.print.poster) {
            c.img = null;
            c.got = c.asking = c.tries = c.wait = 0;
            c.whole = false;
          }
          c.drawn = false;
        }
        c.print = p;
      }
    }
    if (want.size + 1 > this.layers) this.makeLayers(Math.min(256, want.size + 24));
    let next = 1;
    for (const [id, print] of want) {
      if (this.covers.has(id)) continue;
      while (taken.has(next)) next++;
      if (next >= this.layers) {
        this.behind.set(id, print);
        continue;
      }
      taken.add(next);
      this.covers.set(id, { print, layer: next, drawn: false, asking: 0, got: 0, whole: false, tries: 0, wait: 0, img: null, slots: [] });
    }

    this.slotFilm.fill(null);
    this.slotBlank.fill(false);
    const put = (slot: number, p: Print | undefined) => {
      if (!p) return void (this.slotBlank[slot] = true);
      this.slotFilm[slot] = p.id;
      this.covers.get(p.id)!.slots.push(slot);
    };
    const names: { b: Bay; row: number; text: string }[] = [];
    this.scene.bays.forEach((b, i) => {
      const shelves = (racks[b.id] ?? []).map((r) => ({ name: r.name, films: r.films.filter((p) => this.covers.has(p.id)) })).filter((r) => r.films.length);
      // a day without new releases has blank cases there too, rather than nothing under its name
      if (b.kind === "in" || (b.kind === "new" && !shelves.length)) {
        const list = shelves.flatMap((r) => r.films);
        const total = b.slots.length;
        const blank = clamp(total - BLANK.gaps - list.length, BLANK.least, BLANK.most);
        const bare = new Set(b.gaps.slice(0, Math.max(0, total - list.length - blank)));
        // the films from the middle of eye level out, the blank cases after them, round the places left empty
        const places = ORDER.flatMap((row) => ALONG.map((col) => row * b.cols + col)).filter((k) => !bare.has(k));
        places.forEach((k, at) => put(b.slots[k], list[at]));
        return;
      }
      const levels = LEVELS[Math.min(b.rows, shelves.length)];
      levels.forEach((row, n) => {
        const { name, films } = shelves[n];
        const bare = new Set(HOLES[(i + row) % HOLES.length].slice(0, Math.max(0, b.cols - films.length)));
        let at = 0;
        for (let col = 0; col < b.cols; col++) if (!bare.has(col)) put(b.slots[row * b.cols + col], films[at++]);
        if (name) names.push({ b, row, text: name });
      });
    });
    this.nameShelves(names);
    // the tape in your hand goes back to where its film stands now
    if (this.held && this.heldSlot >= 0 && this.slotFilm[this.heldSlot] !== this.held.id) {
      this.heldSlot = this.covers.get(this.held.id)?.slots[0] ?? -1;
      if (this.slotGone >= 0) this.slotGone = this.heldSlot;
    }
    this.instDirty = true;
    const mine = this.held && (want.get(this.held.id) ?? this.behind.get(this.held.id));
    if (mine && (this.stage === "held" || this.stage === "coming")) this.reprint(mine);
    this.wake();
  }

  /** Letters the shelves: every name once on one picture, and a small board for each shelf, on its front edge in the middle of the arch. */
  private nameShelves(names: { b: Bay; row: number; text: string }[]) {
    const now = names.map((n) => `${n.b.id} ${n.row} ${n.text}`).join("\n");
    if (now === this.edgeNow) return;
    this.edgeNow = now;
    this.edges = names.length;
    if (!names.length) return;
    const gl = this.gl;
    const key = (n: { b: Bay; text: string }) => `${n.b.tone} ${n.text}`;
    const each = new Map(names.map((n) => [key(n), { key: key(n), text: n.text, tone: n.b.tone }]));
    const { c, at } = edgePicture([...each.values()], this.fonts);
    this.tEdges = picture(gl, c, { aniso: this.aniso, into: this.tEdges });
    const d = new Float32Array(names.length * 12);
    names.forEach((n, i) => {
      const { uv, wide } = at.get(key(n))!;
      const { b } = n;
      d.set([b.o[0], b.o[2], Math.cos(b.yaw), Math.sin(b.yaw), EDGE.h * wide, EDGE.h, ARCH.rows[n.row] - EDGE.under - EDGE.h / 2, EDGE.out, uv.x, uv.y, uv.w, uv.h], i * 12);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.edgeInst);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, d);
  }

  /** Draws a few covers a frame, the nearest first, and asks for their pictures: the small copies, and the covers themselves of the tapes near enough to read. */
  private feed() {
    let near: Cover | null = null;
    let best = 1e9;
    let next: Cover | null = null;
    let nextIn = 1e9;
    let nextWhole = false;
    // on the way somewhere, what matters is what you will see there
    const go = this.flight;
    const eye = go ? go.to : this.eye;
    const yaw = go ? go.yaw1 : this.yaw;
    const f: Vec3 = [-Math.sin(yaw), 0, -Math.cos(yaw)];
    const half = Math.atan(Math.tan(this.fov() / 2) * (this.cssW / this.cssH));
    const edge = Math.cos(half + 0.08);
    const beside = Math.cos(Math.min(Math.PI, half + 0.3));
    const reach = (TAPE.w * this.canvas.height) / (2 * Math.tan(this.fov() / 2) * SMALL);
    for (const c of this.covers.values()) {
      if (c.drawn && (c.asking === 2 || c.got === 2 || !c.print.poster || c.wait > this.time)) continue;
      // the ones in view first, then the nearest
      let d = 1e8;
      let whole = c.whole;
      for (const s of c.slots) {
        const a = this.scene.slots[s].at;
        const dx = a[0] - eye[0];
        const dz = a[2] - eye[2];
        const far = Math.hypot(dx, dz) || 0.01;
        const way = (dx * f[0] + dz * f[2]) / far;
        d = Math.min(d, far * (way > edge ? 1 : 4));
        if (far < reach && way > beside) whole = true;
      }
      // the one in your hand before any of them
      if (this.held && c.print.id === this.held.id) {
        d = -1;
        whole = true;
      }
      if (!c.drawn) {
        if (d < best) {
          best = d;
          near = c;
        }
      } else if (whole ? c.got < 2 : !c.got && !c.asking) {
        const from = this.hostOf(c.print.poster!);
        if (d >= 0 && from.next > this.time) continue;
        // a host short of patience: something on every tape before better ones
        if (d >= 0 && c.got && from.rate < Infinity) d += 1e4;
        if (d >= nextIn) continue;
        nextIn = d;
        next = c;
        nextWhole = whole;
      }
    }
    if (near) this.drawCover(near);
    if (next && (nextIn < 0 || this.loading < AT_ONCE)) this.fetchCover(next, nextWhole);
    return !!near;
  }

  private fetchCover(c: Cover, whole: boolean) {
    const url = c.print.poster!;
    const from = this.hostOf(url);
    const small = whole || from.lacks === Infinity ? null : smallCover(url);
    const brings = small ? 1 : 2;
    c.asking = brings;
    this.loading++;
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.referrerPolicy = "no-referrer";
    i.decoding = "async";
    let waiting = true;
    /** The asking is over; true while the shelf still wants what it was for. */
    const over = () => {
      if (waiting) {
        waiting = false;
        clearTimeout(slow);
        this.loading--;
      }
      if (this.gone || this.covers.get(c.print.id) !== c || c.print.poster !== url) return false;
      if (c.asking === brings) c.asking = 0;
      return true;
    };
    const asked = this.time;
    from.next = asked + 1 / from.rate;
    const failed = () => {
      if (!waiting) return;
      if (small && from.lacks >= 0) from.lacks++;
      if ((++from.refused > 2 || from.rate < Infinity) && asked > from.cut) {
        from.cut = this.time;
        from.rate = Math.max(0.2, Math.min(4, from.rate * 0.6));
        from.next = this.time + Math.max(1, 1 / from.rate);
      }
      if (!over()) return;
      c.tries++;
      // the same once more; then there is no small copy, so ask for the cover itself; not that either: the drawn one stands there, and it is asked for again later
      if (!small) c.wait = this.time + [1.5, 3, 6, 12, 40, 180][Math.min(5, c.tries - 1)];
      else if (c.tries < 2) c.wait = this.time + 1.5;
      else {
        c.whole = true;
        c.tries = 0;
      }
    };
    const slow = setTimeout(failed, 12_000);
    const came = () => {
      from.refused = 0;
      if (small) from.lacks = -1;
      if (from.lacks > 2 && from.lacks < Infinity) from.lacks = from.rate = Infinity;
      else if (from.rate < Infinity) from.rate = Math.min(12, from.rate * 1.12);
      if (!over() || c.got >= brings) return;
      c.img = i;
      c.got = brings;
      c.tries = c.wait = 0;
      this.drawCover(c);
      if (this.held?.id === c.print.id && (this.stage === "coming" || this.stage === "held")) this.printHeld(this.held);
      this.envAgain = Math.max(this.envAgain, this.time + 1.2);
      this.wake();
    };
    i.onload = () => {
      if (i.decode) i.decode().then(came, came);
      else came();
    };
    i.onerror = failed;
    i.src = small ?? url;
  }

  /** The cover of a film that is not on a shelf, for as long as it is in your hand. */
  private fetchBehind(p: Print, tries = 0) {
    if (this.gone || !p.poster || this.held?.id !== p.id || this.behindImg?.id === p.id) return;
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.referrerPolicy = "no-referrer";
    i.onload = () => {
      if (this.gone || this.held?.id !== p.id) return;
      this.behindImg = { id: p.id, img: i };
      this.printHeld(this.held);
      this.wake();
    };
    i.onerror = () => tries < 6 && setTimeout(() => this.fetchBehind(p, tries + 1), 1500 * 2 ** tries);
    i.src = p.poster;
  }
  /** A film's own cover, if it is on hand already: not the small copy. */
  imageOf(id: string): HTMLImageElement | null {
    const c = this.covers.get(id);
    return (c?.got === 2 && c.img) || (this.behindImg?.id === id ? this.behindImg.img : null);
  }

  /** Only what stands on a shelf: not the empty places, nor the tape in your hand. */
  private writeInstances() {
    const d = this.instData;
    this.cases = 0;
    this.scene.slots.forEach((s, i) => {
      const id = this.slotFilm[i];
      const c = id ? this.covers.get(id) : null;
      if (i === this.slotGone || (!c && !this.slotBlank[i])) return;
      const o = this.cases++ * 12;
      const b = this.scene.bays[s.bay];
      d[o] = b.o[0];
      d[o + 1] = b.o[2];
      d[o + 2] = Math.cos(b.yaw);
      d[o + 3] = Math.sin(b.yaw);
      d[o + 4] = s.in[0];
      d[o + 5] = s.in[1];
      d[o + 6] = s.in[2];
      d[o + 7] = ARCH.rows[s.row + 1] ?? ARCH_TOP;
      d[o + 8] = c?.layer ?? 0;
      d[o + 9] = this.slotPull[i];
      d[o + 10] = this.slotGlow[i];
    });
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, this.cases * 12);
    this.instDirty = false;
  }

  // ---- getting about ----------------------------------------------------------------

  private start(): Vec3 {
    return [...(this.cssW / this.cssH < 0.9 ? HOME_TALL : HOME)];
  }
  /** Goes up to an arch, or back to the middle. */
  go(id: string | "home", done?: () => void) {
    if (id === "home") {
      this.leaveRack();
      this.walk(this.start(), 0, 0.04, done);
      return;
    }
    const b = this.scene.bays.find((x) => x.id === id);
    if (!b) return done?.();
    this.enterRack(b, 0, done);
  }

  /** Back to the middle from wherever you are, looking the way you did when you arrived. A tape in your hand goes back to its shelf by itself. False when you are there already. */
  middle(): boolean {
    const [x, , z] = this.start();
    const there = !this.flight && Math.hypot(this.eye[0] - x, this.eye[2] - z) < 0.05 && Math.abs(turn(this.yaw, 0)) < 0.02 && Math.abs(this.pitch - 0.04) < 0.02;
    if (!this.held && !this.bay && there) return false;
    this.keys.clear();
    this.putBack();
    this.go("home");
    return true;
  }

  private leaveRack() {
    if (this.bay) {
      this.bay = null;
      this.focused = -1;
      this.on.place(null);
    }
  }

  private enterRack(b: Bay, pan: number, done?: () => void, lift = 0) {
    const same = this.bay === b;
    this.bay = b;
    this.pan = this.panGo = clamp(pan, ...this.panRange(b));
    this.lift = this.liftGo = lift;
    if (!same) this.on.place(b.id);
    this.walk(this.rackEye(b, this.pan, this.lift), b.yaw, 0, done);
  }

  /** Where your eyes are at an arch, moved along it by `pan` and up by `lift`. */
  private rackEye(b: Bay, pan: number, lift: number): Vec3 {
    const { up, out } = this.stand();
    return [...toWorld(b, pan, up + lift, EDGE.out + out)];
  }
  /**
   * How high your eyes are at an arch, and how far from its shelves. All four
   * of them fill the picture, down to the name on the edge of the bottom one,
   * which is just over the buttons the page has along its foot. On a tall,
   * thin screen that would be too close: it has four tapes across at least.
   * Where the shelves reach as far as the two buttons in the top corner, they
   * start under those.
   */
  private stand(): { up: number; out: number } {
    const half = Math.tan(this.fov() / 2);
    const h = Math.max(this.cssH, 200);
    const low = ARCH.rows[0] - EDGE.under - EDGE.h;
    const high = ARCH.rows[ARCH.rows.length - 1] + TAPE.h;
    // the parts of a half of the picture that are taken: 68 pixels at its foot, 10 at its top
    const foot = Math.min(136 / h, 0.34);
    const from = (top: number) => Math.max((high - low) / (half * (2 - foot - (2 * top) / h)), (ARCH.pitch * 4) / (2 * half * (this.cssW / this.cssH)));
    let out = from(10);
    // the buttons are 58 pixels down to their foot, and their words go when the picture is narrow
    const beside = this.cssW / 2 - ((ARCH.cols * ARCH.pitch) / 2) * (h / (2 * half * out));
    if (h > 360 && beside < (this.cssW < 860 ? 116 : 300)) out = from(66);
    return { up: low + out * half * (1 - foot), out };
  }
  private panRange(b: Bay): [number, number] {
    const seen = Math.tan(this.fov() / 2) * (this.cssW / this.cssH) * 2 * this.stand().out;
    const spare = Math.max(0, b.width / 2 - seen / 2 + 0.2);
    return [-spare, spare];
  }
  /** The next arch round the ring; past the last one is the first. */
  private neighbour(b: Bay, step: 1 | -1): Bay {
    const all = this.scene.bays;
    return all[(all.indexOf(b) + step + all.length) % all.length];
  }
  /** The arch beside this one, for the arrows on the page. */
  beside(step: 1 | -1): boolean {
    if (!this.bay) return false;
    this.enterRack(this.neighbour(this.bay, step), 0);
    return true;
  }

  private walk(to: Vec3, yaw: number, pitch: number, done?: () => void) {
    this.spinYaw = this.spinPitch = 0;
    this.setHover(-1, 0, 0);
    this.wake();
    if (this.still) {
      // no travelling: a short blink, and you are there
      this.blink = {
        t: 0,
        mid: () => {
          this.eye = [...to];
          this.yaw = yaw;
          this.pitch = pitch;
          done?.();
        },
      };
      this.flight = null;
      return;
    }
    // nothing stands in the middle, so the way there is a straight line, a little higher half way
    const len = Math.hypot(to[0] - this.eye[0], to[1] - this.eye[1], to[2] - this.eye[2]);
    const swing = Math.abs(turn(this.yaw, yaw));
    this.flight = { from: [...this.eye], to: [...to], rise: Math.min(0.3, len * 0.035), t: 0, dur: clamp(0.55 + len * 0.13 + swing * 0.24, 0.6, 2.3), yaw0: this.yaw, yaw1: this.yaw + turn(this.yaw, yaw), pitch0: this.pitch, pitch1: pitch, done };
  }

  /** As far out as you can go: the fronts of the arches, and as far again over the open water. */
  private within(p: Vec3): Vec3 {
    const far = Math.hypot(p[0], p[2]);
    return far > RING.reach ? [(p[0] / far) * RING.reach, p[1], (p[2] / far) * RING.reach] : p;
  }

  // ---- taking a tape ------------------------------------------------------------------

  /** Takes a film off the shelf and into your hand, going up to it first when it is across the water; `call` brings it straight to you from wherever it stands. */
  pick(id: string, slot = -1, call = false) {
    if (this.stage === "wrapping") return;
    const c = this.covers.get(id);
    const kept = this.behind.get(id);
    if ((!c && !kept) || (this.held?.id === id && this.stage !== "leaving")) return;
    if (this.stage !== "none") this.dropNow();
    if (!c) {
      this.take(kept!, -1);
      return this.fetchBehind(kept!);
    }
    if (slot < 0) slot = c.slots[0] ?? -1;
    if (slot < 0) return this.take(c.print, -1);
    const o = this.scene.slots[slot];
    const b = this.scene.bays[o.bay];
    const far = Math.hypot(o.at[0] - this.eye[0], o.at[2] - this.eye[2]);
    if (call || this.bay === b || far < 2.8) return this.take(c.print, slot);
    this.held = c.print;
    this.stage = "coming";
    this.openGo = this.openT = this.faceGo = 0;
    this.on.held(id, "coming", false);
    this.enterRack(b, o.in[0], () => {
      if (this.held?.id === id && this.stage === "coming") this.take(c.print, slot);
    });
  }
  /** Where a tape is when it is on its shelf. */
  private home(slot: number): Pose {
    const s = this.scene.slots[slot];
    return { p: [...s.at], q: qAxis(0, 1, 0, this.scene.bays[s.bay].yaw) };
  }

  private take(p: Print, slot: number) {
    const c = this.covers.get(p.id);
    if (c) c.wait = 0;
    // opened, or turned over, before you had even reached it: that is how it arrives
    const asked = this.stage === "coming" && this.held?.id === p.id;
    this.held = p;
    this.heldSlot = slot;
    this.stage = "coming";
    this.hand = this.still ? 1 : 0;
    this.openT = 0;
    if (!asked) this.openGo = this.faceGo = 0;
    this.lookYaw = this.lookPitch = this.lookYawV = this.lookPitchV = 0;
    this.sweep = 1;
    this.wrapT = -1;
    if (slot >= 0) {
      this.from = this.home(slot);
      this.slotGone = slot;
    } else {
      // on no shelf: down out of the sky, turning as it comes
      const f = this.basis();
      this.from = { p: [this.eye[0] - f.b[0] * 2.4, this.eye[1] + 2.2, this.eye[2] - f.b[2] * 2.4], q: qMul(qAxis(0, 1, 0, this.yaw + 2.6), qAxis(1, 0, 0, 0.5)) };
    }
    this.hovered = -1;
    this.on.hover(null, 0, 0);
    this.printHeld(p);
    this.instDirty = true;
    this.on.held(p.id, "coming", this.openGo > 0);
    this.wake();
  }

  /** Prints the wrapper and the television's front for the tape in your hand. */
  private printHeld(p: Print, img: HTMLImageElement | null = this.imageOf(p.id) ?? this.covers.get(p.id)?.img ?? null) {
    const gl = this.gl;
    this.tWrap = picture(gl, wrapper(p, img, this.phone ? 860 : 1170, this.fonts), { aniso: this.aniso, into: this.tWrap ?? undefined });
    this.tBoard = picture(gl, boardFace(img, this.phone ? 600 : 900, this.fonts), { aniso: this.aniso, into: this.tBoard ?? undefined });
  }
  private reprint(p: Print) {
    const was = this.held;
    this.held = p;
    if (was?.by !== p.by || JSON.stringify(was?.lines) !== JSON.stringify(p.lines)) this.printHeld(p);
  }

  /** Opens the case, or shuts it. */
  open(yes: boolean) {
    if (!this.held || (this.stage !== "held" && this.stage !== "coming")) return;
    this.openGo = yes ? 1 : 0;
    this.faceGo = 0;
    this.lookYawV = this.lookPitchV = 0;
    // an open case is not for turning about: whoever still has hold of it lets go
    if (yes && this.pointer) this.pointer.what = "done";
    if (this.still) {
      this.openT = this.openGo;
      this.lookYaw = this.lookPitch = 0;
    }
    this.on.held(this.held.id, this.stage, yes);
    this.wake();
  }
  get isOpen() {
    return this.openGo > 0;
  }
  /** Turns it over to read the back, or back to the front. */
  turnOver() {
    if (!this.held) return;
    if (this.openGo) this.open(false);
    this.faceGo = this.faceGo ? 0 : Math.PI;
    this.wake();
  }
  /** Puts the tape back on its shelf. */
  putBack() {
    if (!this.held || this.stage === "leaving" || this.stage === "none") return;
    this.wrapT = -1;
    this.wrapOver();
    if (this.stage === "wrapping" && this.held.id === "") return this.dropNow();
    this.openGo = 0;
    this.faceGo = 0;
    const slot = this.heldSlot >= 0 ? this.heldSlot : (this.covers.get(this.held.id)?.slots[0] ?? -1);
    this.heldSlot = slot;
    this.slotGone = slot;
    if (slot >= 0) this.from = this.home(slot);
    this.stage = "leaving";
    this.instDirty = true;
    this.on.held(this.held.id, "leaving", false);
    if (this.still) this.dropNow();
    this.wake();
  }
  private dropNow() {
    this.wrapOver();
    this.held = null;
    this.stage = "none";
    this.slotGone = -1;
    this.hand = 0;
    this.openGo = this.openT = 0;
    this.wrapT = -1;
    this.instDirty = true;
    this.on.held(null, "none", false);
  }

  // ---- wrapping one --------------------------------------------------------------------

  /** A blank case comes to hand and turns while the film is being found. */
  startWrap() {
    if (this.stage !== "none") this.dropNow();
    const empty: Print = { id: "", title: "", year: null, number: 0, shelf: "", lines: [], credit: "wikipedia" };
    this.held = empty;
    this.heldSlot = -1;
    this.stage = "wrapping";
    this.hand = this.still ? 1 : 0;
    this.openGo = this.openT = 0;
    this.lookYaw = this.lookPitch = this.lookYawV = this.lookPitchV = this.faceGo = 0;
    this.waitYaw = -0.5;
    this.wrapT = -1;
    this.sweep = 0;
    const f = this.basis();
    this.from = { p: [this.eye[0] - f.b[0] * 0.9, this.eye[1] - 0.9, this.eye[2] - f.b[2] * 0.9], q: qMul(qAxis(0, 1, 0, this.yaw - 1.4), qAxis(1, 0, 0, 0.8)) };
    this.on.held("", "wrapping", false);
    this.wake();
  }
  /** The film is found: print its sheet and fold it round the case. Comes back when the tape is in your hand, or at once when the wrap was broken off. */
  finishWrap(p: Print, img: HTMLImageElement | null): Promise<void> {
    if (this.gone || this.stage !== "wrapping") return Promise.resolve();
    return new Promise((done) => {
      this.wrapDone = done;
      this.held = p;
      const c = this.covers.get(p.id);
      if (c && img && c.got < 2) {
        c.img = img;
        c.got = 2;
        this.drawCover(c);
      } else if (!c && img) this.behindImg = { id: p.id, img };
      this.printHeld(p, img);
      this.wrapT = 0;
      this.afterWrap = () => {
        this.stage = "held";
        // a cover that came while the sheet was being folded
        const late = !img && (this.imageOf(p.id) ?? this.covers.get(p.id)?.img);
        if (late) this.printHeld(p);
        this.on.held(p.id, "held", false);
        this.wrapOver();
      };
      if (this.still) {
        this.wrapT = -1;
        this.sweep = 1;
        this.waitYaw = 0;
        this.afterWrap();
      }
      this.wake();
    });
  }
  cancelWrap() {
    if (this.stage === "wrapping") this.dropNow();
  }
  private wrapOver() {
    const done = this.wrapDone;
    this.afterWrap = this.wrapDone = null;
    done?.();
  }

  // ---- the page around it ------------------------------------------------------------------

  /** Moves the picture over when a panel covers part of it: how much of the width (right side) and height (bottom) is hidden. */
  cover(right: number, bottom: number) {
    this.shiftGo = right;
    this.lowerGo = -bottom;
    // whatever the page is up to, the case is never smaller than a quarter of the picture allows
    this.freeGo = { x: Math.max(0.25, 1 - right), y: Math.max(0.25, 1 - bottom) };
    if (this.still) {
      this.shift = this.shiftGo;
      this.lower = this.lowerGo;
      this.free = { ...this.freeGo };
    }
    this.wake();
  }
  setQuality(q: Quality) {
    this.quality = q;
    this.watch = { ...FRESH };
    this.resize(1);
    this.draw();
  }
  getQuality() {
    return this.quality;
  }
  setStill(v: boolean) {
    this.still = v;
  }
  pause(v: boolean) {
    if (this.paused === v) return;
    this.paused = v;
    if (!v && !this.gone) {
      this.wake();
      this.last = 0;
      cancelAnimationFrame(this.raf);
      this.raf = requestAnimationFrame(this.frame);
    }
  }
  private wake() {
    this.busyAt = this.time;
  }
  /** A case stands here, a film's or a blank one: the other places are empty. */
  private stands(slot: number) {
    return !!this.slotFilm[slot] || this.slotBlank[slot];
  }
  where() {
    return this.bay?.id ?? null;
  }

  dispose() {
    const lost = this.gone;
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.cleanup.forEach((f) => f());
    this.wrapOver();
    if (!lost) this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  // ---- hands and keys -------------------------------------------------------------------------

  private basis() {
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    return { r: [cy, 0, -sy] as Vec3, u: [sy * sp, cp, cy * sp] as Vec3, b: [sy * cp, -sp, cy * cp] as Vec3 };
  }
  private fov() {
    // a tall phone screen looks further up and down, so the shelves are still in it
    const a = this.cssW / this.cssH;
    return a < 1 ? lerp((68 * Math.PI) / 180, FOV, clamp((a - 0.5) / 0.5, 0, 1)) : FOV;
  }
  private ray(px: number, py: number): Vec3 {
    const f = 1 / Math.tan(this.fov() / 2);
    const x = (((px / this.cssW) * 2 - 1 + this.shift) * (this.cssW / this.cssH)) / f;
    const y = (1 - (py / this.cssH) * 2 + this.lower) / f;
    const { r, u, b } = this.basis();
    return norm([r[0] * x + u[0] * y - b[0], r[1] * x + u[1] * y - b[1], r[2] * x + u[2] * y - b[2]]);
  }
  /** What is under the pointer: a tape, an arch, or a place on the water. */
  private hit(px: number, py: number): { slot: number; bay: Bay | null; t: number; at: Vec3 } | null {
    const d = this.ray(px, py);
    let t = d[1] < -1e-4 ? -this.eye[1] / d[1] : 1e9;
    let bay: Bay | null = null;
    let slot = -1;
    for (const b of this.scene.bays) {
      const o = toLocal(b, this.eye);
      const v = toLocal(b, d, true);
      const h = rayBox(o, v, [-ARCH.half, 0, 0], [ARCH.half, ARCH_TOP, ARCH.depth]);
      if (h === null || h > t) continue;
      // the tapes stand in front of the back of the arch: press one, or what is between them
      let near = 1e9;
      for (const i of b.slots) {
        if (i === this.slotGone || !this.stands(i)) continue;
        const [u, y, w] = this.scene.slots[i].in;
        const k = rayBox(o, v, [u - TAPE.w / 2 - 0.004, y - TAPE.h / 2, w - TAPE.d / 2], [u + TAPE.w / 2 + 0.004, y + TAPE.h / 2, w + TAPE.d / 2]);
        if (k !== null && k < near) {
          near = k;
          slot = i;
        }
      }
      if (near === 1e9) slot = -1;
      // no tape: where the line meets the front of the shelves
      const flat = v[2] < -1e-4 ? (ARCH.front - o[2]) / v[2] : h;
      t = near < 1e9 ? near : Math.max(h, flat);
      bay = b;
    }
    if (t > 60 && !bay) return null;
    return { slot, bay, t, at: [this.eye[0] + d[0] * t, this.eye[1] + d[1] * t, this.eye[2] + d[2] * t] };
  }

  private listen() {
    const c = this.canvas;
    const add = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      el.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => el.removeEventListener(type, fn as EventListener, opts));
    };
    const at = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const up = (e: PointerEvent, cancelled: boolean) => {
      const p = this.pointer;
      if (!p || p.id !== e.pointerId) return;
      this.pointer = null;
      c.style.cursor = "";
      this.wake();
      if (cancelled || p.moved || performance.now() - p.t0 > 700) {
        if (p.what === "tape") {
          // let go: it settles showing whichever side was nearer
          if (!this.openGo) this.faceGo = Math.round((this.faceGo + this.lookYaw + this.lookYawV * 0.12) / Math.PI) * Math.PI;
        }
        return;
      }
      this.tap(p.x, p.y);
    };
    add(c, "pointerdown", (e) => {
      if (e.button > 0 || this.pointer) return;
      const { x, y } = at(e);
      this.pointer = { id: e.pointerId, x, y, x0: x, y0: y, t0: performance.now(), moved: false, what: this.stage !== "held" && this.stage !== "coming" ? "look" : this.openGo ? "done" : "tape" };
      this.spinYaw = this.spinPitch = 0;
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        // the pointer has already gone
      }
      this.wake();
    });
    add(c, "pointermove", (e) => {
      const { x, y } = at(e);
      const p = this.pointer;
      if (!p || p.id !== e.pointerId) {
        if (e.pointerType === "mouse") {
          this.mouse = { x, y };
          this.hoverAt(x, y);
        }
        return;
      }
      if (e.pointerType === "mouse") {
        this.mouse = { x, y };
        // let go where the page could not hear it
        if (!e.buttons) return up(e, true);
      }
      const dx = x - p.x;
      const dy = y - p.y;
      if (!p.moved && Math.hypot(x - p.x0, y - p.y0) > (e.pointerType === "mouse" ? 4 : 9)) {
        p.moved = true;
        if (p.what !== "done") c.style.cursor = "grabbing";
        this.setHover(-1, 0, 0);
      }
      p.x = x;
      p.y = y;
      if (!p.moved) return;
      this.wake();
      if (p.what === "tape") {
        this.lookYaw += dx * 0.0085;
        this.lookPitch = clamp(this.lookPitch + dy * 0.006, -1.1, 1.1);
        this.lookYawV = lerp(this.lookYawV, dx * 0.0085 * 60, 0.4);
        this.lookPitchV = lerp(this.lookPitchV, dy * 0.006 * 60, 0.4);
        return;
      }
      if (this.stage === "wrapping" || p.what === "done") return;
      // on the way to an arch it is set where you will look; on any other way you can look round as you go
      if (this.flight && this.bay) return;
      if (this.bay) {
        // along the rack, one finger's width for one finger's width
        const m = (2 * Math.tan(this.fov() / 2) * this.stand().out) / this.cssH;
        const [lo, hi] = this.panRange(this.bay);
        this.panGo -= dx * m;
        this.liftGo = clamp(this.liftGo + dy * m * 0.7, -0.6, 0.95);
        // well past its end: on to the next arch, and this drag has done its work
        const over = this.panGo > hi + 0.42 ? 1 : this.panGo < lo - 0.42 ? -1 : 0;
        if (over && Math.abs(x - p.x0) > Math.abs(y - p.y0)) {
          p.what = "done";
          this.enterRack(this.neighbour(this.bay, over), 0);
        } else this.panGo = clamp(this.panGo, lo - 0.5, hi + 0.5);
        return;
      }
      const k = this.fov() / this.cssH;
      const f = this.flight;
      if (f) {
        f.yaw0 += dx * k * 1.15;
        f.yaw1 += dx * k * 1.15;
        f.pitch0 = clamp(f.pitch0 + dy * k, -0.75, 1.1);
        f.pitch1 = clamp(f.pitch1 + dy * k, -0.75, 1.1);
        return;
      }
      this.yaw += dx * k * 1.15;
      this.pitch = clamp(this.pitch + dy * k, -0.75, 1.1);
      this.spinYaw = lerp(this.spinYaw, dx * k * 60, 0.5);
      this.spinPitch = lerp(this.spinPitch, dy * k * 60, 0.5);
    });
    add(c, "pointerup", (e) => up(e, false));
    add(c, "pointercancel", (e) => up(e, true));
    add(c, "pointerleave", (e) => {
      if (e.pointerType !== "mouse") return;
      this.mouse = null;
      if (!this.pointer) this.setHover(-1, 0, 0);
    });
    add(c, "keydown", (e) => this.key(e, true));
    add(c, "keyup", (e) => this.key(e, false));
    add(c, "blur", () => this.keys.clear());
    add(c, "webglcontextlost" as keyof HTMLElementEventMap, (e) => {
      // so that the browser gives it back when it can
      e.preventDefault();
      if (this.gone) return;
      this.gone = true;
      cancelAnimationFrame(this.raf);
      this.wrapOver();
      this.on.lost();
    });
  }

  private setHover(slot: number, x: number, y: number) {
    if (slot !== this.hovered) {
      this.hovered = slot;
      this.wake();
    }
    const id = slot >= 0 ? this.slotFilm[slot] : null;
    this.on.hover(id ? (this.covers.get(id)?.print ?? null) : null, x, y);
  }
  private hoverAt(x: number, y: number) {
    if (this.stage !== "none" || this.flight) {
      if (this.hovered >= 0) this.setHover(-1, 0, 0);
      this.canvas.style.cursor = this.stage === "held" && !this.openGo ? "grab" : "";
      return;
    }
    const h = this.hit(x, y);
    this.setHover(h?.slot ?? -1, x, y);
    this.canvas.style.cursor = h && h.slot >= 0 ? "pointer" : "grab";
  }

  private tap(x: number, y: number) {
    this.canvas.focus({ preventScroll: true });
    if (this.stage === "wrapping") return;
    if (this.held) {
      // shut, and at rest: the second of two quick presses on "Close the case" lands here as well
      if (this.stage !== "leaving" && !this.openGo && !this.openT && this.heldHit(x, y)) this.open(true);
      return;
    }
    const h = this.hit(x, y);
    if (!h) return;
    if (h.slot >= 0) {
      const id = this.slotFilm[h.slot];
      const s = this.scene.slots[h.slot];
      const b = this.scene.bays[s.bay];
      if (!id && (this.bay === b || h.t < 5)) return this.on.blank();
      // too far off to read: go up to it first, with that tape in front of you
      if (!id || (this.bay !== b && h.t > (this.phone ? 2.8 : 3.6))) {
        this.focused = h.slot;
        return this.enterRack(b, s.in[0]);
      }
      return this.pick(id, h.slot);
    }
    if (!h.bay) {
      // the water in front of an arch you are facing: that is going up to it
      for (const b of this.scene.bays) {
        const [u, , w] = toLocal(b, h.at);
        if (b !== this.bay && w > ARCH.depth && w < this.stand().out + 0.7 && Math.abs(u) < ARCH.half + 0.3 && Math.cos(turn(this.yaw, b.yaw)) > 0.7) return this.enterRack(b, u);
      }
      this.leaveRack();
      this.walk(this.within([h.at[0], EYE, h.at[2]]), this.yaw, clamp(this.pitch, -0.12, 0.1));
      return;
    }
    if (h.bay !== this.bay) return this.enterRack(h.bay, 0);
    // between two tapes in front of you: the nearer one is meant
    const [u, v] = toLocal(this.bay, h.at);
    let near = -1;
    let gap = 1;
    for (const i of this.bay.slots) {
      if (!this.stands(i)) continue;
      const o = this.scene.slots[i].in;
      const off = Math.max(Math.abs(o[0] - u) / 0.2, Math.abs(o[1] - v) / 0.27);
      if (off < gap) {
        gap = off;
        near = i;
      }
    }
    if (near < 0) return;
    const id = this.slotFilm[near];
    if (id) this.pick(id, near);
    else this.on.blank();
  }

  /** The arch you are most nearly looking at, for the keyboard. */
  private ahead(): Bay | null {
    let best: Bay | null = null;
    let score = 1e9;
    for (const b of this.scene.bays) {
      const x = b.o[0] - this.eye[0];
      const z = b.o[2] - this.eye[2];
      const far = Math.hypot(x, z);
      const off = Math.abs(turn(this.yaw, Math.atan2(-x, -z)));
      if (off > 1.1) continue;
      const v = far * (1 + off * 4);
      if (v < score) {
        score = v;
        best = b;
      }
    }
    return best;
  }

  private key(e: KeyboardEvent, down: boolean) {
    const k = e.key.toLowerCase();
    if (!down) this.keys.delete(k);
    if (e.metaKey || e.ctrlKey || e.altKey) return this.keys.clear();
    // Esc while a tape is being wrapped is the page's to deal with
    if (this.stage === "wrapping") return;
    const moves = ["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", "q", "e"];
    if (moves.includes(k) && !this.held && !this.bay) {
      if (down) this.keys.add(k);
      e.preventDefault();
      this.wake();
      return;
    }
    if (!down) return;
    // held down, these would open and shut the case over and over
    if (e.repeat && ["enter", " ", "o", "t", "escape"].includes(k)) return e.preventDefault();
    if (k === "escape") {
      // already in the middle: the page may have something of its own to close
      if (this.middle()) e.preventDefault();
      return;
    }
    if (this.held) {
      // the page's: it stops the trailer and starts it
      if (k === " " && this.openGo) return;
      if (k === "enter" || k === " " || k === "o") this.open(!this.openGo);
      else if (k === "t") this.turnOver();
      else return;
      e.preventDefault();
      return;
    }
    if (!this.bay && (k === "enter" || k === " ")) {
      e.preventDefault();
      const n = this.ahead();
      if (n) this.enterRack(n, 0);
      return;
    }
    if (this.bay) {
      const b = this.bay;
      if (k === "enter" || k === " ") {
        e.preventDefault();
        const id = this.focused >= 0 ? this.slotFilm[this.focused] : null;
        if (id) this.pick(id, this.focused);
        else if (this.focused >= 0) this.on.blank();
        return;
      }
      const step = k === "arrowright" || k === "d" ? [1, 0] : k === "arrowleft" || k === "a" ? [-1, 0] : k === "arrowup" || k === "w" ? [0, 1] : k === "arrowdown" || k === "s" ? [0, -1] : null;
      if (!step) return;
      e.preventDefault();
      // the keys lead now: a mouse left lying on the shop says nothing until it moves again
      this.mouse = null;
      this.hovered = -1;
      const mineToo = this.focused >= 0 && b.slots.includes(this.focused);
      const cur = mineToo ? this.scene.slots[this.focused] : null;
      const cases = (at: Bay) => at.slots.filter((i) => this.stands(i)).map((i) => ({ i, s: this.scene.slots[i], u: this.scene.slots[i].in[0] }));
      const from = cur ? { u: cur.in[0], row: cur.row } : { u: this.pan - 0.01, row: 2 };
      let pickOne = cases(b)
        .filter((o) => (step[0] ? o.s.row === from.row && (o.u - from.u) * step[0] > 0.01 : (o.s.row - from.row) * step[1] > 0))
        .sort((p, q) => (step[0] ? Math.abs(p.u - from.u) - Math.abs(q.u - from.u) : Math.abs(p.s.row - from.row) * 10 + Math.abs(p.u - from.u) - Math.abs(q.s.row - from.row) * 10 - Math.abs(q.u - from.u)))[0];
      if (!pickOne && step[0]) {
        const n = this.neighbour(b, step[0] as 1 | -1);
        this.enterRack(n, 0);
        // the first on the same shelf, or on the nearest one that has any
        pickOne = cases(n).sort((p, q) => (Math.abs(p.s.row - from.row) - Math.abs(q.s.row - from.row)) * 10 + (p.u - q.u) * step[0])[0];
      }
      if (pickOne) {
        this.focused = pickOne.i;
        this.panGo = clamp(pickOne.u, ...this.panRange(this.bay));
        const id = this.slotFilm[pickOne.i];
        this.on.hover(id ? (this.covers.get(id)?.print ?? null) : null, -1, -1);
      }
      this.wake();
    }
  }

  // ---- where the tape in your hand is ----------------------------------------------------------

  /** The distance at which the case fills the free part of the screen, or (`wide`) the flat sheet does. */
  private reach(wide: number): number {
    const t = Math.tan(this.fov() / 2);
    const a = this.cssW / this.cssH;
    const h = TAPE.h / (2 * t * this.free.y * (this.phone ? 0.8 : 0.72));
    const w = lerp(TAPE.w, 0.54, wide) / (2 * t * a * this.free.x * 0.86);
    return Math.max(h, w, 0.42);
  }
  /** The same for the open case, which is held closer: it is there to be watched. On a narrow screen its picture goes from edge to edge. */
  private openReach(): number {
    const t = Math.tan(this.fov() / 2);
    const across = 2 * t * (this.cssW / this.cssH) * this.free.x;
    const w = this.cssW * this.free.x < 480 ? SCREEN.w / across : 0.54 / (across * 0.965);
    // what is measured is the television, which lies nearer than the middle of the case
    return Math.max(TAPE.h / (2 * t * this.free.y * 0.955), w, 0.3) + BOARD.deep - TAPE.d * 0.2;
  }
  private handPose(): Pose {
    const { u, b } = this.basis();
    const wrapWide = this.wrapT >= 0 ? 1 - ease((this.wrapT - 2.5) / 0.8) : 0;
    const o = ease(this.openT);
    // spread out flat, the sheet stands half a case nearer than the case it goes round
    // and the lid swings towards you on its way round, so the case is held off a little meanwhile
    const d = lerp(this.reach(wrapWide), this.openReach(), o) + wrapWide * TAPE.w * 0.62 + Math.sin(Math.PI * this.openT) * TAPE.w * 1.1;
    const sway = this.still ? 0 : 1;
    // open, it is held quite still and straight in front of you: the trailer is laid on it
    const bob = Math.sin(this.time * 1.1) * 0.0022 * sway * (1 - o);
    const p: Vec3 = [this.eye[0] - b[0] * d + u[0] * bob, this.eye[1] - b[1] * d + u[1] * bob, this.eye[2] - b[2] * d + u[2] * bob];
    let yaw = this.lookYaw;
    let pitch = this.lookPitch;
    if (this.stage === "wrapping" || this.wrapT >= 0) {
      const t = this.wrapT;
      if (t < 0) yaw = this.waitYaw;
      else {
        // spine to you, then round to the front as the sheet closes
        const a = this.waitYaw + turn(this.waitYaw, Math.PI / 2) * ease(t / 0.6);
        yaw = lerp(a, 0, ease((t - 2.62) / 0.95));
      }
      pitch = 0.1;
    } else {
      yaw += Math.sin(this.time * 0.7) * 0.035 * sway * (1 - o);
      pitch += (0.05 + Math.sin(this.time * 0.9 + 1) * 0.014 * sway) * (1 - o) - Math.sin(Math.PI * this.openT) * 0.14;
    }
    // the hand turns with your head
    const cam = qMul(qAxis(0, 1, 0, this.yaw), qAxis(1, 0, 0, this.pitch));
    return { p, q: qMul(cam, qMul(qAxis(1, 0, 0, pitch), qAxis(0, 1, 0, yaw))) };
  }
  private heldPose(): Pose {
    const h = this.handPose();
    if (this.hand >= 1) return h;
    const e = this.stage === "leaving" ? ease(this.hand) : ease(this.hand);
    const f = qRotate(this.from.q, [0, 0, 1]);
    // out of the rack first, then across to you
    const out: Vec3 = [this.from.p[0] + f[0] * 0.34, this.from.p[1] + 0.03, this.from.p[2] + f[2] * 0.34];
    const a = mix3(this.from.p, out, e);
    const m = mix3(out, h.p, e);
    return { p: mix3(a, m, e), q: qSlerp(this.from.q, h.q, ease(clamp((this.hand - 0.12) / 0.88, 0, 1))) };
  }
  /** The three parts of the case: tray, spine and lid, each on its hinge. */
  private parts(pose: Pose): [Mat4, Mat4, Mat4] {
    const o = this.openT;
    const { w: W, d: D } = TAPE;
    // the lid leads and the spine follows
    const lid = ease(clamp(o * 1.15, 0, 1)) * (Math.PI / 2);
    const sp = ease(clamp(o * 1.25 - 0.25, 0, 1)) * (Math.PI / 2);
    const slide = ease(o) * ((W + D) / 2);
    const base = place(pose.p, pose.q);
    const mid = mul(base, place([slide, 0, ease(o) * (D / 2) * 0.6], [0, 0, 0, 1]));
    const hinge = (m: Mat4, x: number, z: number, a: number) => mul(mul(mul(m, place([x, 0, z], [0, 0, 0, 1])), place([0, 0, 0], qAxis(0, 1, 0, -a))), place([-x, 0, -z], [0, 0, 0, 1]));
    const spine = hinge(mid, -W / 2, -D / 2, sp);
    const front = hinge(spine, -W / 2, D / 2, lid);
    return [mid, spine, front];
  }
  /** Where the picture of the television is on the page, once the case is open and at rest. */
  private screenAt(): Place | null {
    if (!this.held || this.stage !== "held" || !this.openGo || this.openT < 1 || Math.abs(this.lookYaw) + Math.abs(this.lookPitch) > 0.004) return null;
    // the middle of the open case is half a case to the left of the tray's own
    const m = mul(this.vp, this.parts(this.handPose())[0]);
    const at = (x: number, y: number) => {
      const p = [x - (TAPE.w + TAPE.d) / 2, y, BOARD.deep - TAPE.d / 2];
      const on = (k: number) => m[k] * p[0] + m[k + 4] * p[1] + m[k + 8] * p[2] + m[k + 12];
      return [(0.5 + on(0) / on(3) / 2) * this.cssW, (0.5 - on(1) / on(3) / 2) * this.cssH];
    };
    const [x, y] = at(-SCREEN.w / 2, SCREEN.up + SCREEN.h / 2);
    const [r, b] = at(SCREEN.w / 2, SCREEN.up - SCREEN.h / 2);
    return { x, y, w: r - x, h: b - y };
  }
  private tellScreen() {
    const at = this.screenAt();
    const was = this.told;
    if (at ? was && Math.max(Math.abs(at.x - was.x), Math.abs(at.y - was.y), Math.abs(at.w - was.w), Math.abs(at.h - was.h)) < 0.3 : !was) return;
    this.told = at;
    this.on.screen(at);
  }
  /** Whether a press lands on the case in your hand. */
  private heldHit(px: number, py: number): boolean {
    const d = this.ray(px, py);
    const [m] = this.parts(this.heldPose());
    const from = [this.eye[0] - m[12], this.eye[1] - m[13], this.eye[2] - m[14]];
    const inv = (v: readonly number[]): Vec3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[4] * v[0] + m[5] * v[1] + m[6] * v[2], m[8] * v[0] + m[9] * v[1] + m[10] * v[2]];
    const half: Vec3 = [TAPE.w / 2, TAPE.h / 2, TAPE.d / 2];
    return rayBox(inv(from), inv(d), [-half[0], -half[1], -half[2]], half) !== null;
  }

  // ---- every frame ----------------------------------------------------------------------------------

  private frame = (now: number) => {
    if (this.gone || this.paused) return;
    this.raf = requestAnimationFrame(this.frame);
    if (!this.last) this.last = now;
    const gap = now - this.last;
    // nothing happening: half as many frames, for the battery, and none at all while a trailer plays in front of it
    const idle = this.time - this.busyAt > 5 && !this.flight && !this.pointer;
    if (idle && gap < 30 && !this.told) return;
    this.last = now;
    if (idle && this.told) return;
    // a hitch holds everything back for a moment, so that nothing jumps; a machine that is always this slow keeps time
    this.pace = lerp(this.pace, Math.min(gap, 250), 0.2);
    const dt = Math.min(gap, Math.max(50, this.pace * 1.2)) / 1000;
    this.time += dt;
    this.update(dt);
    const busy = this.feed();
    if (busy) this.feed();
    // covers being drawn cost time that has nothing to do with the size of the picture, but never this much
    if (!idle && ((!busy && !this.loading) || gap > 60)) this.watchSpeed(gap);
    this.draw();
  };

  /**
   * Looks at a second or so of frames at a time. Late ones make the picture a
   * step smaller, a good deal smaller where they crawl, and a long run of good
   * ones a step bigger again. A smaller picture that is no quicker goes
   * straight back: then it is the browser that holds the frames, as a phone
   * saving its battery does.
   */
  private watchSpeed(gap: number) {
    const w = this.watch;
    w.n++;
    w.sum += Math.min(gap, 250);
    if (gap > 24) w.late++;
    if (w.n < 50 && (w.n < 8 || w.sum < 1200)) return;
    const mean = w.sum / w.n;
    const late = w.late / w.n;
    w.n = w.sum = w.late = 0;
    if (w.rest > 0) return void w.rest--;
    if (w.was) {
      const quicker = mean < w.was * 0.9;
      w.was = 0;
      if (!quicker) {
        w.rest = w.sit;
        w.sit *= 4;
        return this.resize(w.from);
      }
    }
    if (late > 0.55 && this.scale > 0.5) {
      w.was = mean;
      w.from = this.scale;
      w.good = 0;
      w.wait = Math.min(60, w.wait * 2);
      this.resize(Math.max(0.5, this.scale * (mean > 50 ? 0.6 : 0.84)));
    } else if (late > 0.06 || this.scale === 1) w.good = 0;
    else if (++w.good >= w.wait) {
      w.good = 0;
      this.resize(this.scale / 0.84);
    }
  }
  private resize(scale: number) {
    this.scale = Math.min(1, scale);
    this.measure();
  }

  private update(dt: number) {
    if (this.blink) {
      const was = this.blink.t;
      this.blink.t += dt / 0.28;
      if (was < 0.5 && this.blink.t >= 0.5) this.blink.mid();
      this.fade = this.lit ? Math.abs(this.blink.t * 2 - 1) : 0;
      if (this.blink.t >= 1) this.blink = null;
    } else this.fade = this.lit ? Math.min(1, this.fade + dt / 0.7) : 0;

    this.shift = damp(this.shift, this.shiftGo, 7, dt);
    this.lower = damp(this.lower, this.lowerGo, 7, dt);
    this.free = { x: damp(this.free.x, this.freeGo.x, 7, dt), y: damp(this.free.y, this.freeGo.y, 7, dt) };

    // walking
    if (this.flight) {
      const f = this.flight;
      f.t += dt / f.dur;
      const e = ease(f.t);
      this.eye = mix3(f.from, f.to, e);
      this.eye[1] += Math.sin(Math.PI * e) * f.rise;
      this.yaw = lerp(f.yaw0, f.yaw1, e);
      this.pitch = lerp(f.pitch0, f.pitch1, e);
      this.wake();
      if (f.t >= 1) {
        this.flight = null;
        f.done?.();
      }
    } else if (this.bay) {
      if (!this.pointer) this.panGo = damp(this.panGo, clamp(this.panGo, ...this.panRange(this.bay)), 9, dt);
      this.pan = damp(this.pan, this.panGo, 12, dt);
      this.lift = damp(this.lift, this.liftGo, 12, dt);
      const v = this.rackEye(this.bay, this.pan, this.lift);
      this.eye = [...v];
    } else {
      if (!this.pointer) {
        this.yaw += this.spinYaw * dt;
        this.pitch = clamp(this.pitch + this.spinPitch * dt, -0.75, 1.1);
        this.spinYaw = damp(this.spinYaw, 0, 5, dt);
        this.spinPitch = damp(this.spinPitch, 0, 7, dt);
      }
      if (this.keys.size) {
        const k = this.keys;
        const ahead = (k.has("arrowup") || k.has("w") ? 1 : 0) - (k.has("arrowdown") || k.has("s") ? 1 : 0);
        const side = (k.has("d") ? 1 : 0) - (k.has("a") ? 1 : 0);
        const spin = (k.has("arrowleft") || k.has("q") ? 1 : 0) - (k.has("arrowright") || k.has("e") ? 1 : 0);
        this.yaw += spin * 1.5 * dt;
        const s = 2.5 * dt;
        const nx = this.eye[0] + (-Math.sin(this.yaw) * ahead + Math.cos(this.yaw) * side) * s;
        const nz = this.eye[2] + (-Math.cos(this.yaw) * ahead - Math.sin(this.yaw) * side) * s;
        this.eye = this.within([nx, this.eye[1], nz]);
        this.wake();
      }
    }

    // the tape under the pointer leans out of the rack
    if (this.keys.size && this.hovered >= 0) this.setHover(-1, 0, 0);
    if (this.mouse && !this.pointer && !this.flight && !this.keys.size && this.stage === "none") {
      const at = [...this.eye, this.yaw, this.pitch];
      if (at.some((v, i) => Math.abs(v - (this.pointedFrom[i] ?? 1e9)) > 2e-4)) {
        this.pointedFrom = at;
        const slot = this.hit(this.mouse.x, this.mouse.y)?.slot ?? -1;
        if (slot !== this.hovered) this.setHover(slot, this.mouse.x, this.mouse.y);
      }
    }
    const lead = this.hovered >= 0 ? this.hovered : this.focused;
    for (let i = 0; i < this.slotPull.length; i++) {
      const go = i === lead && this.stage === "none" ? 1 : 0;
      if (this.slotPull[i] === 0 && !go) continue;
      const v = damp(this.slotPull[i], go * 0.07, 14, dt);
      this.slotPull[i] = !go && v < 0.0004 ? 0 : v;
      this.slotGlow[i] = this.slotPull[i] / 0.07;
      this.instDirty = true;
    }

    // the tape in your hand
    if (this.held) {
      if (this.stage !== "held" || this.wrapT >= 0 || this.openT !== this.openGo) this.wake();
      if (this.stage === "coming" && !(this.flight && this.flight.done)) {
        this.hand = Math.min(1, this.hand + dt / 0.85);
        if (this.hand >= 1) {
          this.stage = "held";
          this.on.held(this.held.id, "held", this.openGo > 0);
        }
      } else if (this.stage === "wrapping") {
        this.hand = Math.min(1, this.hand + dt / 0.7);
        if (this.wrapT < 0) this.waitYaw += dt * 2.1;
        else {
          this.wrapT += dt;
          if (this.wrapT > 3.05) this.sweep = Math.min(1, this.sweep + dt / 0.95);
          if (this.wrapT > 3.6) this.afterWrap?.();
        }
      } else if (this.stage === "leaving") {
        this.openT = Math.max(0, this.openT - dt / 0.45);
        if (this.openT < 0.05) this.hand = Math.max(0, this.hand - dt / 0.75);
        if (this.hand <= 0) this.dropNow();
      }
      if (this.stage === "held" && this.wrapT >= 0) {
        this.wrapT += dt;
        this.sweep = Math.min(1, this.sweep + dt / 0.95);
        if (this.sweep >= 1) this.wrapT = -1;
      }
      if (this.stage !== "leaving" && (this.stage !== "coming" || this.hand > 0.8)) {
        const speed = this.openGo ? 1 / 1.05 : 1 / 0.7;
        this.openT = clamp(this.openT + (this.openGo > this.openT ? dt : -dt) * speed, Math.min(this.openT, this.openGo), Math.max(this.openT, this.openGo));
      }
      if (this.openGo || this.pointer?.what !== "tape" || !this.pointer.moved) {
        this.lookYawV = damp(this.lookYawV, 0, 4, dt);
        this.lookPitchV = damp(this.lookPitchV, 0, 6, dt);
        this.lookYaw += this.lookYawV * dt * 0.25;
        const rest = this.openGo ? 0 : this.faceGo;
        this.lookYaw = damp(this.lookYaw, rest, 5.5, dt);
        this.lookPitch = damp(this.lookPitch, 0, 4.5, dt);
      }
    }
    const want = this.held && this.stage !== "leaving" ? 1 : 0;
    this.focus = damp(this.focus, want * ease(clamp(this.hand * 1.4, 0, 1)), 6, dt);
    if (this.focus < 0.002) this.focus = 0;
  }

  // ---- drawing -----------------------------------------------------------------------------------------

  /** Makes the picture the size of its place on the page; true when that is a new size. */
  private measure(): boolean {
    if (this.gone) return false;
    const c = this.canvas;
    const w = c.clientWidth || 1;
    const h = c.clientHeight || 1;
    this.cssW = w;
    this.cssH = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const s = Math.min(dpr, Math.sqrt(PIXELS[this.quality] / (w * h))) * this.scale;
    const W = Math.max(2, Math.round(w * s));
    const H = Math.max(2, Math.round(h * s));
    if (W === this.W && H === this.H && this.sceneT) return false;
    this.W = c.width = W;
    this.H = c.height = H;
    const gl = this.gl;
    for (const t of [this.mirror, this.sceneT, this.frontT, this.soft, this.rays, ...this.chain]) freeTarget(gl, t);
    gl.deleteFramebuffer(this.msFb);
    gl.deleteRenderbuffer(this.msColor);
    gl.deleteRenderbuffer(this.msDepth);
    gl.deleteRenderbuffer(this.mirrorDepth);
    const samples = this.quality === "fast" ? 0 : this.samples;
    this.msFb = gl.createFramebuffer();
    this.msColor = gl.createRenderbuffer();
    this.msDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.msColor);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, this.hdr, W, H);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.msDepth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msFb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.msColor);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.msDepth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && this.hdr !== gl.RGBA8) {
      // this machine cannot smooth edges in full brightness: do without the extra range
      this.hdr = gl.RGBA8;
      this.sceneT = null;
      this.W = 0;
      return this.measure();
    }
    this.sceneT = target(gl, W, H, this.hdr);
    this.frontT = target(gl, W, H, this.hdr);
    const half = this.quality === "fast" ? 3 : 2;
    this.mirror = target(gl, Math.max(2, Math.round(W / half)), Math.max(2, Math.round(H / half)), this.hdr, true);
    this.mirrorDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.mirrorDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, this.mirror.w, this.mirror.h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.mirrorDepth);
    this.chain = [];
    let cw = W;
    let ch = H;
    // two steps at the least, however small the picture: the page can be a hair's breadth high while it is being laid out
    for (let i = 0; i < 6 && (i < 2 || Math.min(cw, ch) > 12); i++) {
      cw = Math.max(2, cw >> 1);
      ch = Math.max(2, ch >> 1);
      this.chain.push(target(gl, cw, ch, this.hdr));
    }
    this.soft = target(gl, Math.max(2, W >> 1), Math.max(2, H >> 1), this.hdr);
    this.rays = target(gl, Math.max(2, W >> 2), Math.max(2, H >> 2), this.hdr);
    this.wake();
    return true;
  }

  private bind(unit: number, tex: WebGLTexture | null, kind: number = this.gl.TEXTURE_2D) {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(kind, tex);
  }
  private env(p: Program) {
    const gl = this.gl;
    this.bind(7, this.tEnv, gl.TEXTURE_CUBE_MAP);
    gl.uniform1i(p.u.uEnv, 7);
    gl.uniform1f(p.u.uEnvOn, this.envReady ? 1 : 0);
  }
  /** What the sky's own shader needs, wherever it is used. */
  private sky(p: Program) {
    const gl = this.gl;
    this.bind(6, this.tClouds);
    gl.uniform1i(p.u.uClouds, 6);
    gl.uniform1f(p.u.uCloudsOn, this.painted ? 1 : 0);
    gl.uniform1f(p.u.uTurn, this.drift());
    gl.uniform3fv(p.u.uSun, this.sun());
  }
  /** The clouds go slowly by, and after some minutes slowly back, so the sun stays where it looks best. */
  private drift() {
    return this.still ? 0 : Math.sin(this.time * 0.011) * 0.16;
  }
  private sun(): Vec3 {
    const round = SUN_ROUND + this.drift();
    return [Math.sin(round) * Math.cos(SUN_UP), Math.sin(SUN_UP), -Math.cos(round) * Math.cos(SUN_UP)];
  }

  /**
   * Everything there is, seen through `vp`. `way` is how the picture looks
   * out: its own right, up and back, half its width and height at one metre,
   * and how far it has been slid over; `upside` draws the reflection.
   */
  private drawAll(vp: Mat4, eye: readonly number[], w: number, h: number, way: { r: Vec3; u: Vec3; b: Vec3; lens: number[] }, upside: boolean, water: boolean) {
    const gl = this.gl;
    const clip = upside ? 0.004 : -5;
    const t = this.still ? 0 : this.time;
    const sun = this.sun();
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);

    // the arches
    gl.useProgram(this.pArch.p);
    let u = this.pArch.u;
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uEye, eye);
    gl.uniform3fv(u.uSun, sun);
    gl.uniform1f(u.uClipY, clip);
    gl.uniform1f(u.uTime, t);
    gl.uniform4f(u.uArch, ARCH.half - ARCH.band, ARCH.spring, ARCH.depth, ARCH.front);
    gl.uniform1f(u.uTube, ARCH.half - ARCH.band / 2);
    this.env(this.pArch);
    gl.bindVertexArray(this.mArch.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, this.mArch.count, this.mArch.type, 0, this.scene.bays.length);

    // the tapes
    gl.enable(gl.CULL_FACE);
    gl.useProgram(this.pTapes.p);
    u = this.pTapes.u;
    gl.uniformMatrix4fv(u.uVP, false, vp);
    this.bind(4, this.tCovers, gl.TEXTURE_2D_ARRAY);
    gl.uniform1i(u.uCovers, 4);
    gl.uniform3fv(u.uEye, eye);
    gl.uniform3fv(u.uSun, sun);
    gl.uniform1f(u.uSplit, SPLIT);
    gl.uniform1f(u.uClipY, clip);
    gl.uniform4f(u.uArch, ARCH.half - ARCH.band, ARCH.spring, ARCH.depth, ARCH.front);
    this.env(this.pTapes);
    gl.bindVertexArray(this.mTape.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, this.mTape.count, this.mTape.type, 0, this.cases);
    gl.disable(gl.CULL_FACE);

    // the water, and behind everything the sky
    if (!upside) {
      gl.useProgram(this.pWater.p);
      u = this.pWater.u;
      gl.uniformMatrix4fv(u.uVP, false, vp);
      this.bind(2, water ? this.mirror!.tex : null);
      this.bind(3, this.tWaves);
      gl.uniform1i(u.uMirror, 2);
      gl.uniform1i(u.uWaves, 3);
      gl.uniform1f(u.uMirrorOn, water ? 1 : 0);
      gl.uniform2f(u.uRes, w, h);
      gl.uniform3fv(u.uEye, eye);
      gl.uniform1f(u.uTime, t);
      this.env(this.pWater);
      this.sky(this.pWater);
      gl.bindVertexArray(this.mQuad.vao);
      gl.drawElements(gl.TRIANGLES, this.mQuad.count, this.mQuad.type, 0);
    }
    gl.useProgram(this.pSky.p);
    u = this.pSky.u;
    gl.uniform3fv(u.uRight, way.r);
    gl.uniform3fv(u.uUp, way.u);
    gl.uniform3fv(u.uBack, way.b);
    gl.uniform4fv(u.uLens, way.lens);
    gl.uniform1f(u.uFlip, upside ? -1 : 1);
    this.sky(this.pSky);
    gl.bindVertexArray(this.mQuad.vao);
    gl.drawElements(gl.TRIANGLES, this.mQuad.count, this.mQuad.type, 0);

    // what lets light through: the big sign, the names and the shelves' own, the clouds
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.drawPuffs(vp, eye, clip, true);
    gl.useProgram(this.pBig.p);
    u = this.pBig.u;
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uAt, this.scene.big.at as unknown as Float32List);
    gl.uniform2f(u.uSize, this.scene.big.w, this.scene.big.h);
    gl.uniform1f(u.uTime, t);
    gl.uniform1f(u.uClipY, clip);
    gl.uniform1f(u.uGlow, 1.6);
    this.bind(5, this.tNeon);
    gl.uniform1i(u.uNeon, 5);
    gl.bindVertexArray(this.mQuad.vao);
    gl.drawElements(gl.TRIANGLES, this.mQuad.count, this.mQuad.type, 0);
    gl.useProgram(this.pName.p);
    u = this.pName.u;
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform1f(u.uTime, t);
    gl.uniform1f(u.uClipY, clip);
    gl.uniform1f(u.uGlow, 1.5);
    this.bind(5, this.tNames);
    gl.uniform1i(u.uNeon, 5);
    gl.bindVertexArray(this.mName.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, this.mName.count, this.mName.type, 0, this.scene.bays.length);
    if (this.edges) {
      gl.useProgram(this.pEdge.p);
      u = this.pEdge.u;
      gl.uniformMatrix4fv(u.uVP, false, vp);
      gl.uniform1f(u.uTime, t);
      gl.uniform1f(u.uClipY, clip);
      gl.uniform1f(u.uGlow, 0.75);
      this.bind(5, this.tEdges);
      gl.uniform1i(u.uNeon, 5);
      gl.bindVertexArray(this.mEdge.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.mEdge.count, this.mEdge.type, 0, this.edges);
    }
    // from the middle the showers fall in front of every cloud; from anywhere else, behind the near ones
    const middle = Math.hypot(this.eye[0], this.eye[2]) < 3.5;
    if (!middle) this.drawRain(vp, clip, t);
    this.drawPuffs(vp, eye, clip, false);
    if (middle) this.drawRain(vp, clip, t);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  /** The site's own green code, falling out of two small clouds. */
  private drawRain(vp: Mat4, clip: number, t: number) {
    const gl = this.gl;
    gl.useProgram(this.pRain.p);
    const u = this.pRain.u;
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uEye, this.eye);
    gl.uniform1f(u.uTime, t);
    gl.uniform1f(u.uClipY, clip);
    this.bind(5, this.tGlyphs);
    gl.uniform1i(u.uGlyphs, 5);
    gl.bindVertexArray(this.mRain.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, this.mRain.count, this.mRain.type, 0, this.scene.showers.length);
  }

  /** The drifting clouds, furthest first: those beyond the ring before the signs are drawn, the rest after. */
  private drawPuffs(vp: Mat4, eye: readonly number[], clip: number, beyond: boolean) {
    if (!this.puffed) return;
    const gl = this.gl;
    const t = this.still ? 0 : this.time;
    const from = [this.eye[0], this.eye[2]];
    const list = this.scene.puffs
      .filter((p) => Math.hypot(p.at[0], p.at[2]) > 11 === beyond)
      .map((p) => {
        // each goes its own slow way round, there and back
        const go = Math.sin(t * 0.07 + p.phase) * p.sway;
        const far = Math.hypot(p.at[0], p.at[2]) || 1;
        const x = p.at[0] - (p.at[2] / far) * go;
        const z = p.at[2] + (p.at[0] / far) * go;
        return { p, x, y: p.at[1] + Math.sin(t * 0.21 + p.phase * 3) * p.sway * 0.09, z, d: Math.hypot(x - from[0], z - from[1]) };
      })
      .sort((a, b) => b.d - a.d);
    list.forEach(({ p, x, y, z }, i) => this.puffData.set([x, y, z, p.w, p.h, p.cell, p.flip ? 1 : 0, p.solid], i * 8));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.puffInst);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.puffData, 0, list.length * 8);
    gl.useProgram(this.pPuff.p);
    const u = this.pPuff.u;
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uEye, this.eye);
    gl.uniform3fv(u.uSun, this.sun());
    gl.uniform1f(u.uClipY, clip);
    this.bind(5, this.tPuffs);
    gl.uniform1i(u.uPuffs, 5);
    gl.bindVertexArray(this.mPuff.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, this.mPuff.count, this.mPuff.type, 0, list.length);
    void eye;
  }

  /** Takes the all-round picture that shiny things reflect. */
  private takeEnv() {
    const gl = this.gl;
    const size = this.phone ? 128 : 256;
    const levels = Math.log2(size) + 1;
    if (!this.tEnv) {
      this.tEnv = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.tEnv);
      gl.texStorage2D(gl.TEXTURE_CUBE_MAP, levels, this.hdr, size, size);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    }
    this.envReady = false;
    const fb = gl.createFramebuffer();
    const depth = gl.createRenderbuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, size, size);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    const P = perspective(Math.PI / 2, 1, 0.05, 200);
    const read = this.tEnv;
    this.tEnv = null;
    gl.viewport(0, 0, size, size);
    for (let i = 0; i < 6; i++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, read, 0);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const V = cubeView(ENV_AT, i);
      this.drawAll(mul(P, V), ENV_AT, size, size, { r: [V[0], V[4], V[8]], u: [V[1], V[5], V[9]], b: [V[2], V[6], V[10]], lens: [1, 1, 0, 0] }, false, false);
    }
    this.tEnv = read;
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.tEnv);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    gl.deleteFramebuffer(fb);
    gl.deleteRenderbuffer(depth);
    this.envReady = true;
  }

  private pass(p: Program, to: WebGLFramebuffer | null, w: number, h: number) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(p.p);
    gl.bindVertexArray(this.mQuad.vao);
    return p.u;
  }
  private quad() {
    this.gl.drawElements(this.gl.TRIANGLES, this.mQuad.count, this.mQuad.type, 0);
  }
  /** Shrinks a picture step by step and builds it back up soft, into `out`. `bright` keeps only what glows. */
  private soften(src: Target, out: Target, bright: number, steps: number, gain: number) {
    const gl = this.gl;
    const n = this.shrink(src, bright, steps);
    if (bright > 0) gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = n - 1; i > 0; i--) {
      const to = this.chain[i - 1];
      const u = this.pass(this.pUp, to.fb, to.w, to.h);
      this.bind(0, this.chain[i].tex);
      gl.uniform1i(u.uTex, 0);
      gl.uniform2f(u.uPx, 1 / this.chain[i].w, 1 / this.chain[i].h);
      gl.uniform1f(u.uGain, bright > 0 ? 0.86 : 1);
      this.quad();
    }
    gl.disable(gl.BLEND);
    const u = this.pass(this.pUp, out.fb, out.w, out.h);
    this.bind(0, this.chain[0].tex);
    gl.uniform1i(u.uTex, 0);
    gl.uniform2f(u.uPx, 1 / this.chain[0].w, 1 / this.chain[0].h);
    gl.uniform1f(u.uGain, gain);
    this.quad();
  }
  /** The steps down, each half the size of the last, into `chain`; how many there were. */
  private shrink(src: Target, bright: number, steps: number): number {
    const gl = this.gl;
    const n = Math.min(steps, this.chain.length);
    let from = src;
    for (let i = 0; i < n; i++) {
      const to = this.chain[i];
      const u = this.pass(this.pDown, to.fb, to.w, to.h);
      this.bind(0, from.tex);
      gl.uniform1i(u.uTex, 0);
      gl.uniform2f(u.uPx, 1 / from.w, 1 / from.h);
      gl.uniform1f(u.uBright, i === 0 ? bright : 0);
      this.quad();
      from = to;
    }
    return n;
  }
  private resolve(to: Target) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msFb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.fb);
    gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private draw() {
    const gl = this.gl;
    if (!this.sceneT || !this.mirror || !this.soft || !this.frontT) return;
    if (this.instDirty) this.writeInstances();
    if (this.lit && this.envAgain && this.time >= this.envAgain - 0.0001) {
      this.envAgain = 0;
      this.takeEnv();
    }
    const aspect = this.cssW / this.cssH;
    const fov = this.fov();
    const P = perspective(fov, aspect, 0.05, 200, this.shift, this.lower);
    const V = viewFrom(this.eye, this.yaw, this.pitch);
    this.vp = mul(P, V);
    this.tellScreen();
    const tall = Math.tan(fov / 2);
    const way = { ...this.basis(), lens: [tall * aspect, tall, this.shift, this.lower] };

    // the sky and the ring upside down, for the water
    const flip = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mirror.fb);
    gl.viewport(0, 0, this.mirror.w, this.mirror.h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.frontFace(gl.CW);
    this.drawAll(mul(this.vp, flip), [this.eye[0], -this.eye[1], this.eye[2]], this.mirror.w, this.mirror.h, way, true, false);
    gl.frontFace(gl.CCW);
    gl.bindTexture(gl.TEXTURE_2D, this.mirror.tex);
    gl.generateMipmap(gl.TEXTURE_2D);

    // and the right way up
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msFb);
    gl.viewport(0, 0, this.W, this.H);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.drawAll(this.vp, this.eye, this.W, this.H, way, false, true);
    this.resolve(this.sceneT);

    // shafts of light, when the sun is ahead
    const sun = this.sun();
    const ahead = -(sun[0] * way.b[0] + sun[1] * way.b[1] + sun[2] * way.b[2]);
    const shine = this.quality === "fast" ? 0 : ease(clamp((ahead - 0.35) / 0.4, 0, 1));
    if (shine > 0.01) {
      const sx = (sun[0] * way.r[0] + sun[1] * way.r[1] + sun[2] * way.r[2]) / ahead / way.lens[0] - this.shift;
      const sy = (sun[0] * way.u[0] + sun[1] * way.u[1] + sun[2] * way.u[2]) / ahead / way.lens[1] - this.lower;
      this.shrink(this.sceneT, 0.95, 2);
      const u = this.pass(this.pRays, this.rays!.fb, this.rays!.w, this.rays!.h);
      this.bind(0, this.chain[1].tex);
      gl.uniform1i(u.uTex, 0);
      gl.uniform2f(u.uAt, sx * 0.5 + 0.5, sy * 0.5 + 0.5);
      gl.uniform1f(u.uAspect, aspect);
      this.quad();
    }

    let last = this.sceneT;
    if (this.held && this.stage !== "none" && !(this.stage === "coming" && this.flight?.done)) {
      this.soften(this.sceneT, this.soft, 0, 4, 1);
      let u = this.pass(this.pBack, this.msFb, this.W, this.H);
      this.bind(0, this.sceneT.tex);
      this.bind(1, this.soft.tex);
      gl.uniform1i(u.uTex, 0);
      gl.uniform1i(u.uSoft, 1);
      gl.uniform1f(u.uFocus, this.focus);
      gl.uniform1f(u.uShade, this.focus * 0.24);
      this.quad();
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.drawHeld();
      this.resolve(this.frontT);
      last = this.frontT;
      void u;
      u = this.pFinal.u;
    }

    this.soften(last, this.soft, 1.25, 6, 0.13);
    const u = this.pass(this.pFinal, null, this.W, this.H);
    this.bind(0, last.tex);
    this.bind(1, this.soft.tex);
    gl.uniform1i(u.uTex, 0);
    this.bind(2, this.rays!.tex);
    gl.uniform1i(u.uGlow, 1);
    gl.uniform1i(u.uRays, 2);
    gl.uniform1f(u.uRaysOn, shine * 0.3 * (1 - this.focus * 0.7));
    gl.uniform2f(u.uRes, this.W, this.H);
    gl.uniform1f(u.uTime, this.still ? 0 : this.time);
    gl.uniform1f(u.uExposure, 0.94);
    gl.uniform1f(u.uFade, this.fade);
    gl.uniform1f(u.uGrain, 0.5);
    this.quad();
  }

  private lights(p: Program) {
    const gl = this.gl;
    const { r, u, b } = this.basis();
    const d = lerp(this.reach(0), this.openReach(), ease(this.openT));
    // the sun, up and to the left of you, falling on your hands
    const at: Vec3 = [0, 1, 2].map((i) => this.eye[i] - r[i] * d * 0.62 + u[i] * d * 0.74 - b[i] * d * 0.12) as Vec3;
    const aim: Vec3 = [0, 1, 2].map((i) => this.eye[i] - b[i] * d - at[i]) as Vec3;
    const n = norm(aim);
    const side = norm([n[1] * b[2] - n[2] * b[1], n[2] * b[0] - n[0] * b[2], n[0] * b[1] - n[1] * b[0]]);
    const top: Vec3 = [side[1] * n[2] - side[2] * n[1], side[2] * n[0] - side[0] * n[2], side[0] * n[1] - side[1] * n[0]];
    const s = d * 0.3;
    gl.uniform3fv(p.u.uKeyAt, at);
    gl.uniform3fv(p.u.uKeyU, side.map((v) => v * s));
    gl.uniform3fv(p.u.uKeyV, top.map((v) => v * s * 0.7));
    gl.uniform3fv(p.u.uKeyN, n);
    gl.uniform1f(p.u.uKey, 1.6 * d * d);
    gl.uniform1f(p.u.uDim, 1);
  }

  private drawHeld() {
    const gl = this.gl;
    const pose = this.heldPose();
    const parts = this.parts(pose);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    const t = this.wrapT;
    const folding = this.stage === "wrapping";
    const covered = !folding || (t >= 0 && t > 3.3);
    gl.useProgram(this.pHeld.p);
    let u = this.pHeld.u;
    gl.uniformMatrix4fv(u.uVP, false, this.vp);
    const all = new Float32Array(48);
    parts.forEach((m, i) => all.set(m, i * 16));
    gl.uniformMatrix4fv(u.uPart, false, all);
    this.bind(0, this.tWrap);
    this.bind(1, this.tBoard);
    gl.uniform1i(u.uWrap, 0);
    gl.uniform1i(u.uBoard, 1);
    gl.uniform3fv(u.uEye, this.eye);
    gl.uniform1f(u.uBare, covered ? 0 : 1);
    gl.uniform1f(u.uTime, this.still ? 0 : this.time);
    gl.uniform1f(u.uSweep, this.sweep);
    gl.uniform4f(u.uHolo, FOIL.x, FOIL.y, FOIL.r, 1);
    gl.uniform2f(u.uSize, BOARD.across, BOARD.high);
    gl.uniform4f(u.uPic, 0, SCREEN.up, SCREEN.w / 2, SCREEN.h / 2);
    gl.uniform2f(u.uOn, clamp((this.openT - 0.62) / 0.38, 0, 1), this.still ? 0 : 1);
    gl.uniform1f(u.uAlpha, 1);
    this.env(this.pHeld);
    this.lights(this.pHeld);
    gl.bindVertexArray(this.mHeld.vao);
    gl.drawElements(gl.TRIANGLES, this.mHeld.count, this.mHeld.type, 0);

    if (folding && t >= 0 && !covered) {
      const drop = easeOut((t - 0.3) / 0.55);
      if (drop <= 0) return;
      gl.useProgram(this.pSheet.p);
      u = this.pSheet.u;
      const up = (1 - drop) * 0.62;
      const base = mul(place(pose.p, pose.q), place([0, up, 0], [0, 0, 0, 1]));
      gl.uniformMatrix4fv(u.uVP, false, this.vp);
      gl.uniformMatrix4fv(u.uCase, false, base);
      gl.uniform4f(u.uSize, TAPE.w, TAPE.h, TAPE.d, 0.0014 + 0.02 * (1 - ease((t - 2.45) / 0.8)));
      gl.uniform2f(u.uFold, easeBack((t - 2.42) / 0.72), easeBack((t - 2.56) / 0.74));
      this.bind(0, this.tWrap);
      gl.uniform1i(u.uWrap, 0);
      gl.uniform3fv(u.uEye, this.eye);
      gl.uniform1f(u.uPrint, clamp((t - 0.75) / 1.5, 0, 1));
      gl.uniform1f(u.uTime, this.time);
      gl.uniform1f(u.uAlpha, 1);
      this.env(this.pSheet);
      this.lights(this.pSheet);
      gl.bindVertexArray(this.mSheet.vao);
      gl.drawElements(gl.TRIANGLES, this.mSheet.count, this.mSheet.type, 0);
    }
  }
}

/** Which way the water leans at each point: many small waves in every direction, laid over one another so the picture joins up with itself. */
function ripplePicture(): HTMLCanvasElement {
  const N = 256;
  const { c, x } = canvas(N, N);
  const px = x.createImageData(N, N);
  const lean = new Float32Array(N * N * 2);
  let seed = 7;
  const next = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let k = 0; k < 46; k++) {
    // whole numbers of waves across and down, so both edges match
    const a = next() * Math.PI * 2;
    const many = 2 + next() * next() * 26;
    const fx = Math.round(Math.cos(a) * many);
    const fy = Math.round(Math.sin(a) * many);
    if (!fx && !fy) continue;
    const size = 1 / Math.pow(Math.hypot(fx, fy), 0.75);
    const phase = next() * Math.PI * 2;
    for (let y = 0; y < N; y++) for (let i = 0; i < N; i++) {
      const slope = Math.cos(((fx * i + fy * y) / N) * Math.PI * 2 + phase) * size;
      const l = Math.hypot(fx, fy);
      lean[(y * N + i) * 2] += (slope * fx) / l;
      lean[(y * N + i) * 2 + 1] += (slope * fy) / l;
    }
  }
  let most = 0;
  for (const v of lean) most = Math.max(most, Math.abs(v));
  for (let i = 0; i < N * N; i++) {
    px.data[i * 4] = 127.5 + (lean[i * 2] / most) * 127.5;
    px.data[i * 4 + 1] = 127.5 + (lean[i * 2 + 1] / most) * 127.5;
    px.data[i * 4 + 2] = 0;
    px.data[i * 4 + 3] = 255;
  }
  x.putImageData(px, 0, 0);
  return c;
}
