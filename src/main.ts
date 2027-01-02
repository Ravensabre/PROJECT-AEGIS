import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import "./style.css";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Application root #app was not found.");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9dbbc9);
scene.fog = new THREE.Fog(0x9dbbc9, 2100, 6200);

const camera = new THREE.PerspectiveCamera(76, window.innerWidth / window.innerHeight, 0.1, 10000);
camera.position.set(0, 20, 0); // Replaced by the selected spawn location before play begins.

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
app.appendChild(renderer.domElement);

// Cinematic HDR post-processing: restrained bloom and a cool-shadow / warm-highlight grade.
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.16, 0.34, 0.92);
composer.addPass(bloomPass);
const colorGradePass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uSaturation: { value: 0.96 }, uContrast: { value: 1.025 }, uWarmth: { value: 0.012 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uSaturation; uniform float uContrast; uniform float uWarmth; varying vec2 vUv;
    void main(){
      vec4 source = texture2D(tDiffuse, vUv); vec3 color = source.rgb;
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, uSaturation);
      color = (color - 0.5) * uContrast + 0.5;
      color += vec3(uWarmth, uWarmth * 0.22, -uWarmth * 0.38) * smoothstep(0.25, 0.9, luma);
      color *= vec3(1.0, 1.0, 1.0);
      gl_FragColor = vec4(max(color, 0.0), source.a);
    }`
});
composer.addPass(colorGradePass);
composer.addPass(new OutputPass());

scene.add(new THREE.HemisphereLight(0xe4f0f5, 0x55534b, 1.35));
const sun = new THREE.DirectionalLight(0xfff5e8, 2.55);
sun.position.set(-1080, 765, 990);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.camera.left = -1650;
sun.shadow.camera.right = 1650;
sun.shadow.camera.top = 1650;
sun.shadow.camera.bottom = -1650;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 5200;
sun.shadow.bias = -0.00015;
sun.shadow.normalBias = 0.035;
sun.shadow.radius = 3;
scene.add(sun);

// A real planar reflection gives the ocean a visible mirror-like surface.
const ocean = new Reflector(new THREE.PlaneGeometry(7200, 7200), {
  clipBias: 0.003,
  textureWidth: 1024,
  textureHeight: 1024,
  color: 0x315d78
});
ocean.rotation.x = -Math.PI / 2;
ocean.position.y = -3.96;
ocean.name = "Reflective Ocean";
scene.add(ocean);

// Animated surface shader adds moving wavelets over the planar reflection.
const waveMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uTime: { value: 0 } },
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vWorldPosition;
    uniform float uTime;
    void main() {
      vUv = uv;
      vec3 displaced = position;
      displaced.z += sin(position.x * 0.035 + uTime * 1.1) * 0.11;
      displaced.z += sin(position.y * 0.052 - uTime * 0.8) * 0.07;
      vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
      vWorldPosition = worldPosition.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPosition;
    }
  `,
  fragmentShader: `
    varying vec2 vUv;
    varying vec3 vWorldPosition;
    uniform float uTime;
    void main() {
      float a = sin(vWorldPosition.x * 0.075 + vWorldPosition.z * 0.041 + uTime * 1.7);
      float b = sin(vWorldPosition.z * 0.11 - vWorldPosition.x * 0.028 - uTime * 1.25);
      float c = sin((vWorldPosition.x + vWorldPosition.z) * 0.16 + uTime * 0.9);
      float crest = smoothstep(1.35, 2.35, a + b + c);
      float shimmer = smoothstep(0.25, 1.0, sin(vWorldPosition.x * 0.018 - vWorldPosition.z * 0.023 + uTime * 0.35));
      vec3 deep = vec3(0.035, 0.20, 0.34);
      vec3 foam = vec3(0.40, 0.72, 0.82);
      vec3 color = mix(deep, foam, crest * 0.42 + shimmer * 0.08);
      float alpha = 0.13 + crest * 0.25 + shimmer * 0.035;
      gl_FragColor = vec4(color, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
});
const waveSurface = new THREE.Mesh(new THREE.PlaneGeometry(7200, 7200, 240, 240), waveMaterial);
waveSurface.rotation.x = -Math.PI / 2;
waveSurface.position.y = -3.91;
waveSurface.name = "Animated Ocean Waves";
waveSurface.frustumCulled = false;
scene.add(waveSurface);

const world = new THREE.Group();
scene.add(world);

function makeProceduralSurface(base: string, seed: number, repeatX = 8, repeatY = 8) {
  const canvas = document.createElement("canvas");
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create procedural material texture.");
  ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
  let state = seed >>> 0;
  const rand = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  // Broad, low-contrast color variation prevents the ground from looking flat.
  for (let i = 0; i < 95; i++) {
    const x = rand() * 256, y = rand() * 256;
    const radius = 5 + rand() * 24;
    const shade = Math.floor(75 + rand() * 90);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.035 + rand() * 0.055})`;
    ctx.beginPath();
    ctx.ellipse(x, y, radius * (0.7 + rand()), radius * (0.45 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fine grain gives grass, sand, asphalt and concrete a tactile surface.
  for (let i = 0; i < 5200; i++) {
    const shade = Math.floor(85 + rand() * 105);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.035 + rand() * 0.11})`;
    const size = 0.5 + rand() * 2.2;
    ctx.fillRect(rand() * 256, rand() * 256, size, size);
  }
  // Tiny directional grass blades and darker ground flecks.
  if (base === "#d0d5c7") {
    for (let i = 0; i < 1800; i++) {
      const x = rand() * 256, y = rand() * 256;
      const green = Math.floor(65 + rand() * 65);
      ctx.strokeStyle = `rgba(${green - 12},${green + 18},${green - 5},${0.12 + rand() * 0.2})`;
      ctx.lineWidth = 0.45 + rand() * 0.65;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 2.5, y - 1 - rand() * 4);
      ctx.stroke();
    }
    for (let i = 0; i < 75; i++) {
      ctx.fillStyle = `rgba(89,105,77,${0.08 + rand() * 0.08})`;
      ctx.beginPath();
      ctx.ellipse(rand() * 256, rand() * 256, 3 + rand() * 12, 2 + rand() * 7, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}
const landTexture = makeProceduralSurface("#d0d5c7", 101, 10, 10);
const sandTexture = makeProceduralSurface("#d8c69c", 202, 7, 7);
const asphaltTexture = makeProceduralSurface("#858b91", 303, 5, 5);
const concreteTexture = makeProceduralSurface("#c0c8ce", 404, 6, 6);
const soilTexture = makeProceduralSurface("#8b7655", 505, 8, 8);
const rockTexture = makeProceduralSurface("#777b78", 606, 9, 9);

// Distinct facade surfaces: subtle brick courses, pale render and weathered stone.
// These are generated locally so the game does not depend on external texture hosts.
function makeFacadeTexture(kind: "brick" | "plaster" | "stone", base: string, seed: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create facade texture.");
  ctx.fillStyle = base; ctx.fillRect(0, 0, 512, 512);
  let state = seed >>> 0;
  const rand = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  if (kind === "brick") {
    const mortar = "#b8b0a2";
    ctx.fillStyle = mortar;
    for (let row = 0; row < 18; row++) {
      const y = row * 29;
      const offset = row % 2 ? -30 : 0;
      for (let col = -1; col < 9; col++) {
        const x = col * 64 + offset;
        const shade = 0.88 + rand() * 0.22;
        ctx.fillStyle = `rgba(255,255,255,${(shade - 0.88) * 0.22})`;
        ctx.fillRect(x + 2, y + 2, 60, 25);
        ctx.fillStyle = `rgba(30,22,18,${0.035 + rand() * 0.045})`;
        ctx.fillRect(x + 2, y + 2, 60, 25);
      }
    }
    ctx.strokeStyle = "rgba(39,34,29,0.25)";
    ctx.lineWidth = 2;
    for (let y = 0; y <= 512; y += 29) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    }
    for (let row = 0; row < 18; row++) {
      const y = row * 29;
      const offset = row % 2 ? -30 : 0;
      for (let col = -1; col < 9; col++) {
        const x = col * 64 + offset;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 29); ctx.stroke();
      }
    }
  } else {
    for (let i = 0; i < 5200; i++) {
      const shade = rand() > 0.5 ? 255 : 20;
      ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.018 + rand() * 0.055})`;
      const size = kind === "stone" ? 1 + rand() * 5 : 0.5 + rand() * 2;
      ctx.fillRect(rand() * 512, rand() * 512, size, size);
    }
    if (kind === "stone") {
      ctx.strokeStyle = "rgba(35,42,43,0.10)";
      ctx.lineWidth = 1;
      for (let y = 42; y < 512; y += 86 + rand() * 24) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y + (rand() - 0.5) * 12); ctx.stroke();
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.8, 2.4);
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}
const brickFacadeTexture = makeFacadeTexture("brick", "#956b55", 707);
const plasterFacadeTexture = makeFacadeTexture("plaster", "#c6bca7", 808);
const stoneFacadeTexture = makeFacadeTexture("stone", "#858b89", 909);

const materials = {
  land: new THREE.MeshStandardMaterial({ color: 0x526d62, map: landTexture, roughnessMap: landTexture, bumpMap: landTexture, bumpScale: 0.07, roughness: 0.96 }),
  // Splatting blends grass, soil and rock from a procedural mask in the terrain shader.

  sand: new THREE.MeshStandardMaterial({ color: 0xb7a47a, map: sandTexture, roughnessMap: sandTexture, bumpMap: sandTexture, bumpScale: 0.12, roughness: 1 }),
  road: new THREE.MeshStandardMaterial({ color: 0x596168, map: asphaltTexture, roughnessMap: asphaltTexture, bumpMap: asphaltTexture, bumpScale: 0.025, roughness: 0.97, metalness: 0 }),
  roadLine: new THREE.MeshStandardMaterial({ color: 0xc9b77d, roughness: 0.88, metalness: 0 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x527f98, metalness: 0.42, roughness: 0.2, emissive: 0x102b3b, emissiveIntensity: 0.28 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x8799a5, map: concreteTexture, roughnessMap: concreteTexture, bumpMap: concreteTexture, bumpScale: 0.055, metalness: 0.18, roughness: 0.76 }),
  brick: new THREE.MeshStandardMaterial({ color: 0xffffff, map: brickFacadeTexture, roughnessMap: brickFacadeTexture, bumpMap: brickFacadeTexture, bumpScale: 0.035, roughness: 0.94 }),
  plaster: new THREE.MeshStandardMaterial({ color: 0xffffff, map: plasterFacadeTexture, roughnessMap: plasterFacadeTexture, bumpMap: plasterFacadeTexture, bumpScale: 0.018, roughness: 0.9 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xffffff, map: stoneFacadeTexture, roughnessMap: stoneFacadeTexture, bumpMap: stoneFacadeTexture, bumpScale: 0.045, metalness: 0.04, roughness: 0.88 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x304454, metalness: 0.62, roughness: 0.32 }),
  window: new THREE.MeshStandardMaterial({ color: 0x9bdcf2, emissive: 0x397b9b, emissiveIntensity: 0.85, metalness: 0.25, roughness: 0.18 }),
  warmWindow: new THREE.MeshStandardMaterial({ color: 0xffd99a, emissive: 0xb87932, emissiveIntensity: 0.55, roughness: 0.35 }),
  cyan: new THREE.MeshStandardMaterial({ color: 0x25cfff, emissive: 0x087caa, emissiveIntensity: 1.8 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc99b54, metalness: 0.75, roughness: 0.24 }),
  green: new THREE.MeshStandardMaterial({ color: 0x315c45, roughness: 1 })
};

// Terrain texture splatting: irregular noise masks blend three surface layers.
materials.land.onBeforeCompile = (shader) => {
  shader.uniforms.splatGrass = { value: landTexture };
  shader.uniforms.splatSoil = { value: soilTexture };
  shader.uniforms.splatRock = { value: rockTexture };
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <common>",
    "#include <common>\nuniform sampler2D splatGrass;\nuniform sampler2D splatSoil;\nuniform sampler2D splatRock;"
  );
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <map_fragment>",
    `#ifdef USE_MAP
      vec2 splatUv = vMapUv;
      vec3 grassLayer = texture2D(splatGrass, splatUv * 1.35).rgb;
      vec3 soilLayer = texture2D(splatSoil, splatUv * 1.8).rgb;
      vec3 rockLayer = texture2D(splatRock, splatUv * 1.55).rgb;
      float broadNoise = sin(splatUv.x * 37.0 + sin(splatUv.y * 21.0)) *
                         cos(splatUv.y * 31.0 + splatUv.x * 13.0);
      float edgeMask = smoothstep(0.30, 0.49, length(splatUv - 0.5) + broadNoise * 0.025);
      float soilMask = smoothstep(0.18, 0.62, broadNoise + 0.25);
      vec3 groundBlend = mix(grassLayer, soilLayer, soilMask * 0.42);
      groundBlend = mix(groundBlend, rockLayer, edgeMask * 0.48);
      // The standard map chunk has already applied landTexture. Replace that
      // darkened result with the blended layers instead of multiplying twice.
      diffuseColor.rgb = groundBlend * vec3(0.88, 0.96, 0.84);
    #endif`
  );
};
materials.land.needsUpdate = true;

const collisionMeshes: THREE.Mesh[] = [];
const islandGroundRegions: { x: number; z: number; radius: number; coastline: number[] }[] = [];

function addBox(parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material, collidable = h >= 4) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  // Decorative bridge rails and pylons can opt out: their rotated bounding boxes
  // otherwise cover large sections of roadway and trap the player.
  if (collidable) collisionMeshes.push(mesh);
  return mesh;
}

function addLabel(text: string, x: number, y: number, z: number, color = "#9beaff") {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "rgba(4, 16, 27, 0.78)";
  ctx.fillRect(8, 8, 496, 112);
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.font = "bold 42px Arial";
  ctx.textAlign = "center";
  ctx.fillStyle = color;
  ctx.fillText(text.toUpperCase(), 256, 79);
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.position.set(x, y, z);
  sprite.scale.set(58, 14.5, 1);
  world.add(sprite);
}


// Procedural architectural decals: district IDs, service markings and abstract insignia.
function makeBuildingDecalTexture(label: string, accent: string, variant: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create building decal texture.");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(3, 15, 24, 0.78)";
  ctx.fillRect(8, 8, 496, 176);
  ctx.strokeStyle = accent; ctx.lineWidth = 5; ctx.strokeRect(10, 10, 492, 172);
  ctx.fillStyle = accent; ctx.fillRect(24, 25, 8, 142);
  ctx.font = "700 47px Arial"; ctx.fillText(label, 52, 91);
  ctx.font = "600 19px monospace"; ctx.fillStyle = "#c5e8f1";
  ctx.fillText(variant % 2 ? "AUTHORIZED DISTRICT // AEGIS" : "URBAN INFRASTRUCTURE DIVISION", 54, 137);
  ctx.strokeStyle = accent; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(390, 40); ctx.lineTo(465, 40); ctx.lineTo(465, 150); ctx.lineTo(390, 150); ctx.stroke();
  ctx.beginPath();
  if (variant % 3 === 0) {
    ctx.moveTo(405, 130); ctx.lineTo(427, 58); ctx.lineTo(450, 130); ctx.closePath();
  } else if (variant % 3 === 1) {
    ctx.arc(427, 95, 31, 0, Math.PI * 2);
    ctx.moveTo(427, 64); ctx.lineTo(427, 126);
    ctx.moveTo(396, 95); ctx.lineTo(458, 95);
  } else {
    ctx.moveTo(400, 72); ctx.lineTo(454, 72); ctx.lineTo(427, 125); ctx.closePath();
  }
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}
const decalTextures = [
  makeBuildingDecalTexture("AEGIS // 07", "#4bdfff", 0),
  makeBuildingDecalTexture("SECTOR // 12", "#e3b86d", 1),
  makeBuildingDecalTexture("N-CITY // 04", "#b17cff", 2)
];
const decalMaterials = decalTextures.map((map) => new THREE.MeshBasicMaterial({
  map, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  polygonOffset: true, polygonOffsetFactor: -2
}));

function makeIsland(name: string, x: number, z: number, radius: number) {
  const island = new THREE.Group();
  island.position.set(x, 0, z);
  world.add(island);

  // A repeatable coastline profile gives every island its own uneven outline.
  let seed = Math.abs(Math.floor(x * 19 + z * 37)) + 917;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const segments = 112;
  const coastline = Array.from({ length: segments }, (_, i) => {
    const angle = (i / segments) * Math.PI * 2;
    const phase = (Math.abs(Math.floor(x * 19 + z * 37)) % 100) * 0.031;
    const broad = Math.sin(angle * 2 + phase) * 0.19;
    const medium = Math.sin(angle * 5 + 1.4 + phase * 0.7) * 0.105;
    const small = Math.sin(angle * 9 + 0.7 - phase) * 0.045;
    const bayA = Math.pow(Math.max(0, Math.cos(angle - phase - 1.1)), 10) * 0.16;
    const bayB = Math.pow(Math.max(0, Math.cos(angle - phase - 3.9)), 12) * 0.12;
    return 1 + broad + medium + small - bayA - bayB;
  });
  islandGroundRegions.push({ x, z, radius, coastline });
  const radiusAt = (i: number, scale: number) => {
    const index = (i + segments) % segments;
    return radius * scale * coastline[index];
  };

  // The submerged rock foundation follows the same irregular coastline.
  const basePositions: number[] = [];
  const baseUvs: number[] = [];
  const baseIndices: number[] = [];
  for (let ring = 0; ring < 3; ring++) {
    const y = [-13, -5, 2.8][ring];
    const scale = [0.98, 1.07, 1.0][ring];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const rr = radiusAt(i, scale);
      const px = Math.cos(a) * rr, pz = Math.sin(a) * rr;
      basePositions.push(px, y, pz);
      baseUvs.push(px / (radius * 2) + 0.5, pz / (radius * 2) + 0.5);
    }
  }
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      const a = ring * segments + i;
      const b = ring * segments + next;
      const c = (ring + 1) * segments + i;
      const d = (ring + 1) * segments + next;
      baseIndices.push(a, c, b, b, c, d);
    }
  }
  const baseGeometry = new THREE.BufferGeometry();
  baseGeometry.setAttribute("position", new THREE.Float32BufferAttribute(basePositions, 3));
  baseGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(baseUvs, 2));
  baseGeometry.setIndex(baseIndices);
  baseGeometry.computeVertexNormals();
  const base = new THREE.Mesh(baseGeometry, materials.sand);
  base.castShadow = true;
  base.receiveShadow = true;
  island.add(base);

  // A sloping sandy beach band sits between the waterline and grassy interior.
  const shorePositions: number[] = [];
  const shoreUvs: number[] = [];
  const shoreIndices: number[] = [];
  for (let ring = 0; ring < 2; ring++) {
    const scale = ring === 0 ? 1.0 : 0.87;
    const y = ring === 0 ? 2.8 : 5.05;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const rr = radiusAt(i, scale);
      const px = Math.cos(a) * rr, pz = Math.sin(a) * rr;
      shorePositions.push(px, y, pz);
      shoreUvs.push(px / (radius * 2) + 0.5, pz / (radius * 2) + 0.5);
    }
  }
  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments;
    shoreIndices.push(i, segments + i, next, next, segments + i, segments + next);
  }
  const shoreGeometry = new THREE.BufferGeometry();
  shoreGeometry.setAttribute("position", new THREE.Float32BufferAttribute(shorePositions, 3));
  shoreGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(shoreUvs, 2));
  shoreGeometry.setIndex(shoreIndices);
  shoreGeometry.computeVertexNormals();
  const shore = new THREE.Mesh(shoreGeometry, materials.sand);
  shore.receiveShadow = true;
  island.add(shore);

  // Irregular grassy top, triangulated from a center point to the coastline.
  const landPositions = [0, 5.12, 0];
  const landUvs = [0.5, 0.5];
  const landIndices: number[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const rr = radiusAt(i, 0.87);
    const px = Math.cos(a) * rr, pz = Math.sin(a) * rr;
    landPositions.push(px, 5.12, pz);
    landUvs.push(px / (radius * 2) + 0.5, pz / (radius * 2) + 0.5);
    landIndices.push(0, ((i + 1) % segments) + 1, i + 1);
  }
  const landGeometry = new THREE.BufferGeometry();
  landGeometry.setAttribute("position", new THREE.Float32BufferAttribute(landPositions, 3));
  landGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(landUvs, 2));
  landGeometry.setIndex(landIndices);
  landGeometry.computeVertexNormals();
  const top = new THREE.Mesh(landGeometry, materials.land);
  top.castShadow = true;
  top.receiveShadow = true;
  island.add(top);

  // Lightweight instanced 3D grass: two crossed blades per tuft.
  const bladeGeometry = new THREE.BufferGeometry();
  bladeGeometry.setAttribute("position", new THREE.Float32BufferAttribute([
    -0.09, 0, 0, 0.09, 0, 0, -0.025, 0.82, 0,
    0.09, 0, 0, 0.025, 0.82, 0, -0.025, 0.82, 0
  ], 3));
  bladeGeometry.setIndex([0, 1, 2, 3, 4, 5]);
  bladeGeometry.computeVertexNormals();
  const crossedGrass = new THREE.Group();
  const bladeA = new THREE.Mesh(bladeGeometry);
  const bladeB = new THREE.Mesh(bladeGeometry);
  bladeB.rotation.y = Math.PI / 2;
  crossedGrass.add(bladeA, bladeB);
  crossedGrass.updateMatrixWorld(true);
  const grassGeometry = new THREE.BufferGeometry();
  const positions: number[] = [];
  const indices: number[] = [];
  for (const blade of [bladeA, bladeB]) {
    const offset = positions.length / 3;
    const attr = blade.geometry.getAttribute("position");
    for (let i = 0; i < attr.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(attr, i).applyMatrix4(blade.matrix);
      positions.push(v.x, v.y, v.z);
    }
    const idx = blade.geometry.index!;
    for (let i = 0; i < idx.count; i++) indices.push(offset + idx.getX(i));
  }
  grassGeometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  grassGeometry.setIndex(indices);
  grassGeometry.computeVertexNormals();
  const grassMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    side: THREE.DoubleSide
  });
  const grassCount = Math.max(1800, Math.min(5200, Math.floor(radius * radius * 0.055)));
  const grass = new THREE.InstancedMesh(grassGeometry, grassMaterial, grassCount);
  grass.name = name + " 3D grass";
  grass.frustumCulled = true;
  const dummy = new THREE.Object3D();
  const bladeColor = new THREE.Color();
  for (let i = 0; i < grassCount; i++) {
    const angle = random() * Math.PI * 2;
    const radial = Math.sqrt(random()) * radius * 0.82;
    const coastIndex = Math.floor((angle / (Math.PI * 2)) * segments) % segments;
    const maxRadius = radiusAt(coastIndex, 0.84);
    const rr = Math.min(radial, maxRadius);
    const px = Math.cos(angle) * rr;
    const pz = Math.sin(angle) * rr;
    dummy.position.set(px, 5.15, pz);
    dummy.rotation.y = random() * Math.PI * 2;
    const height = 0.48 + random() * 0.72;
    const width = 0.65 + random() * 0.8;
    dummy.scale.set(width, height, width);
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
    const shade = 0.72 + random() * 0.48;
    bladeColor.setRGB(0.34 * shade, 0.68 * shade, 0.25 * shade);
    grass.setColorAt(i, bladeColor);
  }
  grass.instanceMatrix.needsUpdate = true;
  if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
  grass.castShadow = false;
  grass.receiveShadow = false;
  island.add(grass);

  addLabel(name, x, 48, z - radius * 0.55);
  return island;
}

type CityTile = "tower" | "midrise" | "lowrise" | "park" | "plaza";

function generateCityWFC(
  random: () => number,
  style: "dense" | "harbor" | "hills" | "future",
  blockSize: number
): CityTile[][] {
  const size = 8;
  const compatible: Record<CityTile, CityTile[]> = {
    tower: ["tower", "midrise", "plaza"],
    midrise: ["tower", "midrise", "lowrise", "park", "plaza"],
    lowrise: ["midrise", "lowrise", "park", "plaza"],
    park: ["midrise", "lowrise", "park", "plaza"],
    plaza: ["tower", "midrise", "lowrise", "park", "plaza"]
  };
  const domains: CityTile[][][] = Array.from({ length: size }, (_, gx) =>
    Array.from({ length: size }, (_, gz) => {
      const px = (gx - 4) * blockSize + blockSize / 2;
      const pz = (gz - 4) * blockSize + blockSize / 2;
      const radius = Math.hypot(px, pz);
      if (radius < 125) {
        return style === "hills"
          ? ["midrise", "lowrise", "plaza"]
          : ["tower", "midrise", "plaza"];
      }
      if (radius < 215) {
        return style === "hills"
          ? ["midrise", "lowrise", "park", "plaza"]
          : ["tower", "midrise", "lowrise", "park", "plaza"];
      }
      return ["midrise", "lowrise", "park", "plaza"];
    })
  );

  const neighbors = (gx: number, gz: number): number[][] =>
    [[gx - 1, gz], [gx + 1, gz], [gx, gz - 1], [gx, gz + 1]]
      .filter(([nx, nz]) => nx >= 0 && nx < size && nz >= 0 && nz < size) as number[][];

  const propagate = (queue: number[][]): boolean => {
    while (queue.length) {
      const [gx, gz] = queue.shift()!;
      const source = domains[gx][gz];
      for (const [nx, nz] of neighbors(gx, gz)) {
        const before = domains[nx][nz];
        const next = before.filter(candidate =>
          source.some(tile => compatible[tile].includes(candidate))
        );
        if (!next.length) return false;
        if (next.length !== before.length) {
          domains[nx][nz] = next;
          queue.push([nx, nz]);
        }
      }
    }
    return true;
  };

  // Continue until every block is collapsed. Propagation may collapse many
  // neighbors at once, so a separate countdown would leave uncollapsed blocks.
  while (true) {
    let candidates: number[][] = [];
    let minEntropy = Infinity;
    for (let gx = 0; gx < size; gx++) {
      for (let gz = 0; gz < size; gz++) {
        const count = domains[gx][gz].length;
        if (count > 1 && count < minEntropy) {
          minEntropy = count;
          candidates = [[gx, gz]];
        } else if (count > 1 && count === minEntropy) {
          candidates.push([gx, gz]);
        }
      }
    }
    if (!candidates.length) break;

    const [gx, gz] = candidates[Math.floor(random() * candidates.length)];
    const options = domains[gx][gz];
    const px = (gx - 4) * blockSize + blockSize / 2;
    const pz = (gz - 4) * blockSize + blockSize / 2;
    const radius = Math.hypot(px, pz);
    const weights: Record<CityTile, number> = {
      tower: style === "dense" || style === "future" ? 7 : 4,
      midrise: radius < 215 ? 8 : 5,
      lowrise: style === "hills" || radius >= 215 ? 8 : 3,
      park: radius >= 215 ? 1.2 : 0.65,
      plaza: radius < 160 ? 2 : 1
    };
    const total = options.reduce((sum, tile) => sum + weights[tile], 0);
    let roll = random() * total;
    let selected = options[0];
    for (const tile of options) {
      roll -= weights[tile];
      if (roll <= 0) { selected = tile; break; }
    }
    domains[gx][gz] = [selected];
    if (!propagate([[gx, gz]])) {
      // Midrise is the neutral transition tile and avoids blank fallback blocks.
      domains[gx][gz] = ["midrise"];
      propagate([[gx, gz]]);
    }
  }

  return domains.map(column => column.map(domain => domain[0] ?? "midrise"));
}

// Shared procedural tree builder for park specimens.
function createRealisticTree(scale = 1): THREE.Group {
  const tree = new THREE.Group();
  // Procedural bark texture gives the trunk subtle vertical grain and natural color variation.
  const barkCanvas = document.createElement("canvas");
  barkCanvas.width = 128; barkCanvas.height = 256;
  const barkCtx = barkCanvas.getContext("2d");
  if (barkCtx) {
    barkCtx.fillStyle = "#59412f"; barkCtx.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * 128;
      barkCtx.strokeStyle = i % 3 ? "rgba(25,18,12,0.20)" : "rgba(174,132,83,0.18)";
      barkCtx.lineWidth = 0.5 + Math.random() * 2.2;
      barkCtx.beginPath(); barkCtx.moveTo(x, 0); barkCtx.bezierCurveTo(x - 7, 80, x + 8, 170, x + (Math.random() - 0.5) * 8, 256); barkCtx.stroke();
    }
  }
  const barkTexture = new THREE.CanvasTexture(barkCanvas);
  barkTexture.colorSpace = THREE.SRGBColorSpace;
  barkTexture.wrapS = THREE.RepeatWrapping; barkTexture.wrapT = THREE.RepeatWrapping;
  barkTexture.repeat.set(1.5, 1);
  const bark = new THREE.MeshStandardMaterial({ map: barkTexture, color: 0xffffff, roughness: 1 });
  const leafMaterials = [
    new THREE.MeshStandardMaterial({ color: 0x294f32, roughness: 0.98 }),
    new THREE.MeshStandardMaterial({ color: 0x37663b, roughness: 0.98 }),
    new THREE.MeshStandardMaterial({ color: 0x477747, roughness: 0.98 }),
    new THREE.MeshStandardMaterial({ color: 0x5b854b, roughness: 0.98 })
  ];
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.88, 9.5, 12, 5), bark);
  trunk.position.y = 4.75; trunk.castShadow = true; trunk.receiveShadow = true; tree.add(trunk);
  // Root buttresses blend the trunk into the ground instead of ending as a cylinder.
  for (const i of [0, 1, 2, 3, 4]) {
    const root = new THREE.Mesh(new THREE.ConeGeometry(0.72, 2.3, 6), bark);
    const angle = i * Math.PI * 2 / 5;
    root.position.set(Math.cos(angle) * 0.62, 0.9, Math.sin(angle) * 0.62);
    root.rotation.z = Math.cos(angle) * 0.55;
    root.rotation.x = -Math.sin(angle) * 0.55;
    root.scale.set(0.72, 1, 0.72); root.castShadow = true; tree.add(root);
  }
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 8; i++) {
    const angle = i * 2.399;
    const startPoint = new THREE.Vector3(Math.cos(angle) * 0.16, 4.2 + (i % 3) * 0.7, Math.sin(angle) * 0.16);
    const endPoint = new THREE.Vector3(Math.cos(angle) * (2.7 + (i % 3) * 0.3), 6.5 + (i % 4) * 0.65, Math.sin(angle) * (2.7 + (i % 3) * 0.3));
    const vector = endPoint.clone().sub(startPoint);
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, vector.length(), 7), bark);
    branch.position.copy(startPoint).add(endPoint).multiplyScalar(0.5);
    branch.quaternion.setFromUnitVectors(up, vector.normalize());
    branch.castShadow = true; tree.add(branch);
  }
  // Overlapping, irregular leaf clusters form a broad organic crown with a broken silhouette.
  for (let i = 0; i < 19; i++) {
    const angle = i * 2.399;
    const ring = i < 11 ? 2.0 : 1.0;
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(2.45 + (i % 4) * 0.42, 2), leafMaterials[i % leafMaterials.length]);
    crown.position.set(Math.cos(angle) * ring, 7.9 + (i % 5) * 1.0, Math.sin(angle) * ring);
    crown.scale.set(0.95 + (i % 3) * 0.12, 0.78 + (i % 4) * 0.1, 0.9 + (i % 2) * 0.16);
    crown.rotation.set((i % 3) * 0.17, angle, (i % 4) * 0.11);
    crown.castShadow = true; crown.receiveShadow = true; tree.add(crown);
  }
  tree.scale.setScalar(scale);
  return tree;
}

function makeCity(name: string, x: number, z: number, style: "dense" | "harbor" | "hills" | "future") {
  // Larger landmass gives each city room for a true downtown, midtown and outer ring.
  const radius = 420;
  const island = makeIsland(name, x, z, radius);
  const baseY = 5.75;

  // Clean grid: streets meet at intersections; sidewalks stop before cross streets.
  const blockSize = 88;
  const roadLimit = 350;
  const laneMin = -4;
  const laneMax = 4;
  const roadWidth = 12;
  const roadDashMatrices: THREE.Matrix4[] = [];
  const roadDashDummy = new THREE.Object3D();
  for (let lane = laneMin; lane <= laneMax; lane++) {
    const offset = lane * blockSize;
    if (Math.abs(offset) > roadLimit - 20) continue;
    const halfLength = Math.sqrt(Math.max(0, roadLimit * roadLimit - offset * offset));
    addBox(island, offset, baseY, 0, roadWidth, 0.16, halfLength * 2, materials.road);
    addBox(island, 0, baseY, offset, halfLength * 2, 0.16, roadWidth, materials.road);

    // Dashed center markings are batched per city to avoid hundreds of draw calls.
    for (let along = -halfLength + 14; along < halfLength - 10; along += 27) {
      roadDashDummy.position.set(offset, baseY + 0.115, along);
      roadDashDummy.rotation.set(0, 0, 0);
      roadDashDummy.scale.set(0.22, 0.035, 4.8);
      roadDashDummy.updateMatrix();
      roadDashMatrices.push(roadDashDummy.matrix.clone());

      roadDashDummy.position.set(along, baseY + 0.115, offset);
      roadDashDummy.rotation.set(0, Math.PI / 2, 0);
      roadDashDummy.updateMatrix();
      roadDashMatrices.push(roadDashDummy.matrix.clone());
    }

    for (let block = laneMin; block < laneMax; block++) {
      const center = (block + 0.5) * blockSize;
      const length = blockSize - roadWidth - 2;
      const sidewalk = roadWidth / 2 + 3.1;
      addBox(island, offset + sidewalk, baseY + 0.08, center, 3.2, 0.18, length, materials.concrete);
      addBox(island, offset - sidewalk, baseY + 0.08, center, 3.2, 0.18, length, materials.concrete);
      addBox(island, center, baseY + 0.08, offset + sidewalk, length, 0.18, 3.2, materials.concrete);
      addBox(island, center, baseY + 0.08, offset - sidewalk, length, 0.18, 3.2, materials.concrete);
    }
  }
  if (roadDashMatrices.length) {
    const dashGeometry = new THREE.BoxGeometry(1, 1, 1);
    const roadDashes = new THREE.InstancedMesh(dashGeometry, materials.roadLine, roadDashMatrices.length);
    roadDashMatrices.forEach((matrix, index) => roadDashes.setMatrixAt(index, matrix));
    roadDashes.instanceMatrix.needsUpdate = true;
    roadDashes.receiveShadow = true;
    island.add(roadDashes);
  }

  let seed = Math.abs(Math.floor(x * 17 + z * 31)) + 123;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const windowDummy = new THREE.Object3D();
  // Reusable facade modules are batched into instanced meshes to keep draw calls low.
  const facadeRibMatrices: THREE.Matrix4[] = [];
  const facadeBandMatrices: THREE.Matrix4[] = [];
  const facadeBalconyMatrices: THREE.Matrix4[] = [];
  const cityTiles = generateCityWFC(random, style, blockSize);


  // Buildings occupy broad parcels inside three deliberately different districts.
  for (let gx = -4; gx <= 3; gx++) {
    for (let gz = -4; gz <= 3; gz++) {
      const bx = gx * blockSize + blockSize / 2 + (random() - 0.5) * 12;
      const bz = gz * blockSize + blockSize / 2 + (random() - 0.5) * 12;
      const districtRadius = Math.hypot(bx, bz);
      if (districtRadius < 62 || districtRadius > 278) continue;
      const tile = cityTiles[gx + 4][gz + 4];
      if (tile === "park" || tile === "plaza") {
        // Parks and plazas use varied rectangular footprints instead of identical circles.
        const parkW = 34 + random() * 12;
        const parkD = 30 + random() * 14;
        const parkBase = new THREE.Mesh(
          new THREE.BoxGeometry(parkW, 0.55, parkD),
          tile === "park" ? materials.green : materials.concrete
        );
        parkBase.position.set(bx, baseY + 0.25, bz);
        island.add(parkBase);
        if (tile === "park") {
          const treeCount = 2 + Math.floor(random() * 3);
          for (let p = 0; p < treeCount; p++) {
            const tx = bx + (random() - 0.5) * (parkW - 10);
            const tz = bz + (random() - 0.5) * (parkD - 10);
            const tree = createRealisticTree(1.05 + random() * 0.5);
            tree.position.set(tx, baseY + 0.15, tz);
            island.add(tree);
          }
        } else {
          // Small civic square with an offset planted strip, not a repeated round island.
          addBox(island, bx - parkW * 0.22, baseY + 0.35, bz, 3, 0.2, parkD * 0.72, materials.green);
        }
        continue;
      }
      if (tile === "lowrise") {
        const count = style === "hills" ? 4 : 2 + Math.floor(random() * 2);
        for (let house = 0; house < count; house++) {
          const spread = count === 4 ? 16 : 22;
          const hx = bx + (house - (count - 1) / 2) * spread + (random() - 0.5) * 4;
          const hz = bz + (random() - 0.5) * 12;
          const hw = style === "harbor" ? 14 + random() * 5 : 15 + random() * 5;
          const hd = 14 + random() * 6;
          const hh = style === "hills" ? 12 + random() * 13 : style === "harbor" ? 22 + random() * 18 : 16 + random() * 22;
          const houseRoll = random();
          const houseMat = style === "hills"
            ? (houseRoll > 0.68 ? materials.brick : houseRoll > 0.34 ? materials.plaster : materials.sand)
            : style === "harbor"
              ? (houseRoll > 0.55 ? materials.brick : materials.concrete)
              : (houseRoll > 0.62 ? materials.brick : materials.concrete);
          addBox(island, hx, baseY, hz, hw, hh, hd, houseMat);
          if (style === "hills") {
            const roof = new THREE.Mesh(new THREE.ConeGeometry(hw * 0.72, 7, 4), materials.dark);
            roof.position.set(hx, baseY + hh + 3.5, hz);
            roof.rotation.y = Math.PI / 4;
            island.add(roof);
          } else {
            addBox(island, hx, baseY + hh, hz, hw * 0.92, 2.2, hd * 0.92, materials.dark);
          }
        }
        continue;
      }
      // Each city gets a different architectural massing language.
      const width = style === "harbor"
        ? (tile === "tower" ? 25 + random() * 12 : 30 + random() * 10)
        : style === "future"
          ? 32 + random() * 16
          : style === "hills" ? 27 + random() * 10 : 30 + random() * 14;
      const depth = style === "harbor" ? 24 + random() * 13 : 28 + random() * 13;
      let height = tile === "tower" ? 155 + random() * 125 : 78 + random() * 72;
      if (style === "dense") height += districtRadius < 180 ? 75 : 24;
      if (style === "harbor") height += districtRadius < 210 ? 58 : 20;
      if (style === "hills") height *= 0.62;
      if (style === "future") height += districtRadius < 210 ? 92 : 34;
      if (tile === "midrise") height *= style === "future" ? 0.78 : 0.68;
      if (style === "harbor") height *= 1.08;
      const facadeRoll = random();
      const facadeMaterial = style === "future"
        ? (facadeRoll > 0.30 ? materials.glass : materials.concrete)
        : style === "harbor"
          ? (facadeRoll > 0.58 ? materials.glass : facadeRoll > 0.27 ? materials.concrete : materials.brick)
          : style === "hills"
            ? (facadeRoll > 0.72 ? materials.glass : facadeRoll > 0.38 ? materials.plaster : materials.brick)
            : (facadeRoll > 0.52 ? materials.glass : facadeRoll > 0.25 ? materials.concrete : materials.stone);
      // Main structural mass is also the collision volume.
      addBox(island, bx, baseY, bz, width, height, depth, facadeMaterial);

      // Give every tower a designed silhouette instead of a plain flat roof.
      const profile = Math.floor(random() * (style === "future" ? 6 : style === "harbor" ? 5 : 4));
      if (profile === 0) {
        // Stepped crown with two progressively smaller upper floors.
        addBox(island, bx, baseY + height, bz, width * 0.78, 7, depth * 0.78, materials.dark);
        addBox(island, bx, baseY + height + 7, bz, width * 0.52, 10, depth * 0.52, facadeMaterial);
        addBox(island, bx, baseY + height + 17, bz, width * 0.3, 5, depth * 0.3, materials.cyan);
      } else if (profile === 1) {
        // Sloped, faceted crown.
        const crown = new THREE.Mesh(
          new THREE.CylinderGeometry(Math.max(width, depth) * 0.08, Math.max(width, depth) * 0.62, 15, 4),
          materials.dark
        );
        crown.position.set(bx, baseY + height + 7.5, bz);
        crown.rotation.y = Math.PI / 4;
        crown.castShadow = true;
        island.add(crown);
      } else if (profile === 2) {
        // Twin rooftop shoulders and a raised central lantern.
        addBox(island, bx - width * 0.28, baseY + height, bz, width * 0.34, 8, depth * 0.82, materials.dark);
        addBox(island, bx + width * 0.28, baseY + height, bz, width * 0.34, 8, depth * 0.82, materials.dark);
        addBox(island, bx, baseY + height + 8, bz, width * 0.28, 12, depth * 0.3, materials.cyan);
      } else if (profile === 3) {
        // Offset penthouse creates an asymmetrical roofline.
        addBox(island, bx + width * 0.16, baseY + height, bz - depth * 0.12, width * 0.48, 13, depth * 0.55, materials.dark);
      } else if (profile === 4) {
        // Harbor towers use a narrow stepped crown with a lantern-like top.
        addBox(island, bx, baseY + height, bz, width * 0.72, 12, depth * 0.72, materials.dark);
        addBox(island, bx, baseY + height + 12, bz, width * 0.38, 16, depth * 0.38, materials.cyan);
      } else {
        // Neo City gets an asymmetric luminous crown and antenna mast.
        addBox(island, bx - width * 0.12, baseY + height, bz, width * 0.62, 8, depth * 0.62, materials.cyan);
        addBox(island, bx - width * 0.12, baseY + height + 8, bz, 2, 22, 2, materials.cyan);
      }

      // Facade fins and a recessed-looking entrance podium add depth.
      for (const side of [-1, 1]) {
        const fin = addBox(island, bx + side * (width * 0.43), baseY + 2, bz - depth * 0.505, 1.2, height * 0.82, 1.1, style === "future" ? materials.cyan : materials.dark);
        fin.castShadow = true;
      }
      addBox(island, bx, baseY, bz + depth * 0.51, width * 0.52, 5, 1.8, materials.dark);

      // Modular facade kit: vertical mullions, floor ledges and optional balcony trays.
      // Every module is placed on all four elevations, so buildings read as complete 3D structures.
      const ribCount = Math.max(2, Math.floor(width / 9));
      const ribMaterialOffset = style === "future" ? 0.9 : 1;
      for (const face of [-1, 1]) {
        for (let rib = 0; rib <= ribCount; rib++) {
          const localX = -width * 0.46 + (width * 0.92 * rib / ribCount);
          windowDummy.position.set(bx + localX, baseY + height * 0.5, bz + face * (depth * 0.505));
          windowDummy.rotation.set(0, 0, 0);
          windowDummy.scale.set(0.72, height * 0.96, 0.62);
          windowDummy.updateMatrix();
          facadeRibMatrices.push(windowDummy.matrix.clone());
        }
        const sideRibCount = Math.max(2, Math.floor(depth / 9));
        for (let rib = 0; rib <= sideRibCount; rib++) {
          const localZ = -depth * 0.46 + (depth * 0.92 * rib / sideRibCount);
          windowDummy.position.set(bx + face * (width * 0.505), baseY + height * 0.5, bz + localZ);
          windowDummy.rotation.set(0, Math.PI / 2, 0);
          windowDummy.scale.set(0.72, height * 0.96, 0.62);
          windowDummy.updateMatrix();
          facadeRibMatrices.push(windowDummy.matrix.clone());
        }
      }
      const floorSpacing = style === "future" ? 8 : 11;
      for (let level = floorSpacing; level < height - 3; level += floorSpacing) {
        for (const face of [-1, 1]) {
          windowDummy.position.set(bx, baseY + level, bz + face * (depth * 0.51));
          windowDummy.rotation.set(0, 0, 0);
          windowDummy.scale.set(width * 1.025, 0.42, 0.9);
          windowDummy.updateMatrix();
          facadeBandMatrices.push(windowDummy.matrix.clone());
          windowDummy.position.set(bx + face * (width * 0.51), baseY + level, bz);
          windowDummy.rotation.set(0, Math.PI / 2, 0);
          windowDummy.scale.set(depth * 1.025, 0.42, 0.9);
          windowDummy.updateMatrix();
          facadeBandMatrices.push(windowDummy.matrix.clone());
        }
      }
      if (random() > 0.48) {
        const balconyLevels = Math.max(2, Math.floor(height / 34));
        for (let level = 1; level <= balconyLevels; level++) {
          const balconyY = baseY + Math.min(height - 8, level * height / (balconyLevels + 1));
          const balconyWidth = Math.min(7.5, width * 0.32);
          windowDummy.position.set(bx + (random() - 0.5) * width * 0.24, balconyY, bz - depth * 0.53);
          windowDummy.rotation.set(0, 0, 0);
          windowDummy.scale.set(balconyWidth, 0.72, 2.4);
          windowDummy.updateMatrix();
          facadeBalconyMatrices.push(windowDummy.matrix.clone());
        }
      }

      if (style === "future" || random() > 0.68) {
        addBox(island, bx, baseY + height, bz, width * 0.55, 2.2, depth * 0.55, materials.cyan);
      }
      if (random() > 0.45) {
        const roof = addBox(island, bx, baseY + height, bz, width * 0.7, 1.2, depth * 0.7, materials.dark);
        roof.castShadow = false;
      }

      // Apply a small number of weathered identity decals to the building skin.
      // They sit just off the wall to avoid z-fighting and are not collision geometry.
      const decalMaterial = decalMaterials[style === "future" ? 2 : style === "harbor" ? 1 : Math.floor(random() * 2)];
      const decalWidth = Math.min(15, Math.max(8, width * 0.48));
      const decalHeight = decalWidth * 0.34;
      const decalY = baseY + Math.min(height - 8, Math.max(9, height * (0.28 + random() * 0.34)));
      const frontDecal = new THREE.Mesh(new THREE.PlaneGeometry(decalWidth, decalHeight), decalMaterial);
      frontDecal.position.set(bx + (random() - 0.5) * width * 0.18, decalY, bz - depth / 2 - 0.16);
      frontDecal.renderOrder = 2;
      island.add(frontDecal);
      if (random() > 0.62) {
        const sideDecal = new THREE.Mesh(new THREE.PlaneGeometry(decalWidth * 0.78, decalHeight * 0.78), decalMaterial);
        sideDecal.position.set(bx + width / 2 + 0.16, baseY + Math.min(height - 7, height * 0.58), bz + (random() - 0.5) * depth * 0.2);
        sideDecal.rotation.y = Math.PI / 2;
        sideDecal.renderOrder = 2;
        island.add(sideDecal);
      }

    }
  }

  // Batch reusable facade structure; illuminated window panels are intentionally omitted.
  const windowGeometry = new THREE.BoxGeometry(1, 1, 1);
  if (facadeRibMatrices.length) {
    const facadeRibs = new THREE.InstancedMesh(windowGeometry, materials.dark, facadeRibMatrices.length);
    facadeRibMatrices.forEach((matrix, index) => facadeRibs.setMatrixAt(index, matrix));
    facadeRibs.castShadow = true; facadeRibs.receiveShadow = true; island.add(facadeRibs);
  }
  if (facadeBandMatrices.length) {
    const facadeBands = new THREE.InstancedMesh(windowGeometry, style === "future" ? materials.cyan : materials.gold, facadeBandMatrices.length);
    facadeBandMatrices.forEach((matrix, index) => facadeBands.setMatrixAt(index, matrix));
    facadeBands.castShadow = false; facadeBands.receiveShadow = true; island.add(facadeBands);
  }
  if (facadeBalconyMatrices.length) {
    const balconies = new THREE.InstancedMesh(windowGeometry, materials.concrete, facadeBalconyMatrices.length);
    facadeBalconyMatrices.forEach((matrix, index) => balconies.setMatrixAt(index, matrix));
    balconies.castShadow = true; balconies.receiveShadow = true; island.add(balconies);
  }

  // Residential blocks are now selected by the WFC grid above.

  // Realistic layered tree silhouettes: tapered trunks, visible branches and clustered crowns.
  const treeCount = 36;
  const trunkGeo = new THREE.CylinderGeometry(0.48, 0.9, 8, 9);
  const branchGeo = new THREE.CylinderGeometry(0.16, 0.28, 5.5, 7);
  const leafGeo = new THREE.SphereGeometry(4.3, 12, 9);
  const trunkBatch = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x59402c, roughness: 0.96 }), treeCount);
  const branchBatch = new THREE.InstancedMesh(branchGeo, new THREE.MeshStandardMaterial({ color: 0x684a31, roughness: 1 }), treeCount * 4);
  const leafBatch = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ color: 0x416b42, roughness: 0.94 }), treeCount * 5);
  const treeDummy = new THREE.Object3D();
  const branchStart = new THREE.Vector3(), branchEnd = new THREE.Vector3(), branchDirection = new THREE.Vector3();
  const branchUp = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2 + random() * 0.18;
    const radius = 220 + random() * 100;
    const tx = Math.cos(angle) * radius, tz = Math.sin(angle) * radius;
    const scale = 0.82 + random() * 0.58;
    treeDummy.position.set(tx, baseY + 4 * scale, tz);
    treeDummy.scale.set(scale, scale, scale); treeDummy.rotation.set(0, random() * Math.PI, 0);
    treeDummy.updateMatrix(); trunkBatch.setMatrixAt(i, treeDummy.matrix);
    for (let b = 0; b < 4; b++) {
      const a = b * Math.PI / 2 + random() * 0.35;
      branchStart.set(tx, baseY + (3.2 + random() * 1.8) * scale, tz);
      branchEnd.set(tx + Math.cos(a) * 3.1 * scale, baseY + (7 + random() * 2) * scale, tz + Math.sin(a) * 3.1 * scale);
      branchDirection.subVectors(branchEnd, branchStart);
      treeDummy.position.copy(branchStart).add(branchEnd).multiplyScalar(0.5);
      treeDummy.quaternion.setFromUnitVectors(branchUp, branchDirection.clone().normalize());
      treeDummy.scale.set(scale, branchDirection.length() / 5.5, scale);
      treeDummy.updateMatrix(); branchBatch.setMatrixAt(i * 4 + b, treeDummy.matrix);
    }
    for (let c = 0; c < 5; c++) {
      const a = c * Math.PI * 2 / 5;
      treeDummy.position.set(tx + Math.cos(a) * 2.2 * scale, baseY + (8.1 + (c % 2) * 1.3) * scale, tz + Math.sin(a) * 2.2 * scale);
      treeDummy.rotation.set(random() * 0.4, random() * Math.PI, random() * 0.4);
      treeDummy.scale.set((0.82 + random() * 0.3) * scale, (0.95 + random() * 0.35) * scale, (0.82 + random() * 0.3) * scale);
      treeDummy.updateMatrix(); leafBatch.setMatrixAt(i * 5 + c, treeDummy.matrix);
      const foliageColor = new THREE.Color().setHSL(0.29 + random() * 0.055, 0.34 + random() * 0.16, 0.25 + random() * 0.12);
      leafBatch.setColorAt(i * 5 + c, foliageColor);
    }
  }
  trunkBatch.castShadow = true; branchBatch.castShadow = true; leafBatch.castShadow = true;
  trunkBatch.receiveShadow = true; leafBatch.receiveShadow = true;
  island.add(trunkBatch, branchBatch, leafBatch);

  // The main clipped street grid also serves the outer residential districts.

  // Small green spaces and waterfront details.
  for (let i = 0; i < 9; i++) {
    const angle = random() * Math.PI * 2;
    const distance = 85 + random() * 245;
    const px = Math.cos(angle) * distance;
    const pz = Math.sin(angle) * distance;
    if (Math.hypot(px, pz) < 32) continue;
    const park = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 0.35, 16), materials.green);
    park.position.set(px, baseY + 0.12, pz);
    island.add(park);
  }

  // Streetlights around the central avenues.
  for (let i = -4; i <= 4; i++) {
    for (const side of [-1, 1]) {
      const lampX = i * blockSize + side * 15;
      const lampZ = 15 * side;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 7, 8), materials.dark);
      pole.position.set(lampX, baseY + 3.5, lampZ);
      island.add(pole);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 8), materials.warmWindow);
      glow.position.set(lampX, baseY + 7.2, lampZ);
      island.add(glow);
    }
  }

  if (style === "dense") {
    // AEGIS Tower: a sculpted, shield-like silhouette that contrasts with
    // the rectangular Manhattan skyline.
    const tower = new THREE.Group();
    tower.position.set(0, 0, -8);
    island.add(tower);

    // Wide, grounded headquarters podium.
    addBox(tower, 0, baseY, 0, 88, 22, 82, materials.dark);
    addBox(tower, 0, baseY + 22, 0, 72, 3, 66, materials.gold);
    addBox(tower, 0, baseY + 25, 0, 58, 9, 54, materials.glass);

    // Central glass spine and two outward-sweeping structural fins.
    addBox(tower, 0, baseY + 34, 0, 34, 190, 34, materials.glass);
    const leftFin = addBox(tower, -27, baseY + 34, 0, 13, 194, 20, materials.dark);
    leftFin.rotation.z = 0.15;
    const rightFin = addBox(tower, 27, baseY + 34, 0, 13, 194, 20, materials.dark);
    rightFin.rotation.z = -0.15;

    // Two illuminated skybridges visually lock the three structures together.
    for (const level of [82, 148]) {
      addBox(tower, 0, baseY + level, 0, 78, 5, 27, materials.cyan);
      addBox(tower, 0, baseY + level + 5, 0, 62, 1.4, 19, materials.gold);
    }

    // A luminous horizontal halo marks the upper observation level.
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(39, 1.8, 10, 96),
      materials.cyan
    );
    halo.position.set(0, baseY + 178, 0);
    halo.rotation.x = Math.PI / 2;
    tower.add(halo);

    // Crown: three distinct spires around a bright central beacon.
    addBox(tower, 0, baseY + 224, 0, 38, 20, 38, materials.dark);
    addBox(tower, 0, baseY + 244, 0, 25, 5, 25, materials.cyan);
    addBox(tower, 0, baseY + 249, 0, 3, 32, 3, materials.gold);
    for (const side of [-1, 1]) {
      const spire = addBox(tower, side * 19, baseY + 224, 0, 4, 34, 4, materials.gold);
      spire.rotation.z = side * -0.18;
    }

    // Vertical illuminated accents make the tower readable at long range.
    for (const side of [-1, 1]) {
      addBox(tower, side * 17.8, baseY + 92, -17.3, 1.4, 112, 0.8, materials.cyan);
    }

    addLabel("AEGIS TOWER", x, 330, z - 8);
    // Public recharge point at the base plaza of AEGIS Tower.
    addBox(island, 43, baseY, 36, 12, 0.55, 12, materials.dark);
    addBox(island, 43, baseY + 0.3, 36, 9, 0.2, 9, materials.cyan);
    addBox(island, 43, baseY + 0.45, 30.5, 2.4, 3.8, 1.4, materials.glass);
    addBox(island, 43, baseY + 2.5, 30.5, 3, 0.35, 1.7, materials.cyan);
    addLabel("SUIT RECHARGE", x + 43, 24, z + 36);
  }

  if (style === "harbor") {
    // Harbor-side landmark towers.
    for (let i = 0; i < 3; i++) {
      const h = 190 + i * 42;
      addBox(island, -58 + i * 56, baseY, -48, 27, h, 27, materials.glass);
      addBox(island, -58 + i * 56, baseY + h, -48, 27, 4, 27, materials.cyan);
    }
    addLabel("VICTORIA HARBOR", x, 330, z - 50);
  }

  if (style === "hills") {
    for (let i = 0; i < 5; i++) {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(25 + i * 3, 28 + i * 4, 5), materials.green);
      hill.position.set(-75 + i * 37, 15 + i * 2, 72);
      island.add(hill);
    }
    // The full Golden Gate-style harbor crossing is built separately at world scale.
  }

  if (style === "future") {
    addBox(island, 0, baseY, 0, 58, 260, 58, materials.dark);
    addBox(island, 0, baseY + 260, 0, 38, 22, 38, materials.cyan);
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(34 + i * 7, 1.1, 8, 64),
        materials.cyan
      );
      ring.position.set(0, 42 + i * 24, 0);
      ring.rotation.x = Math.PI / 2;
      island.add(ring);
    }
    addLabel("NEO CITY", x, 360, z);
  }
  return island;
}

// Lightweight rigged pedestrians with a simple walking cycle and waypoint-based crowd motion.
type CrowdAgent = { root: THREE.Group; leftArm: THREE.Group; rightArm: THREE.Group; leftLeg: THREE.Group; rightLeg: THREE.Group; phase: number; speed: number; route: THREE.Vector3[]; target: number; turn: number };
const crowdAgents: CrowdAgent[] = [];
const crowdPalette = [0x34495e, 0x6b5140, 0x3d5960, 0x5a465f, 0x53634a, 0x77716a];
function createPedestrian(seed: number): CrowdAgent {
  const root = new THREE.Group();
  const outfitColors = [0x283746, 0x625044, 0x394b50, 0x514052, 0x46543f, 0x77716a, 0x263c5a, 0x8a5a42];
  const outfit = new THREE.MeshStandardMaterial({ color: outfitColors[seed % outfitColors.length], roughness: 0.9 });
  const trousers = new THREE.MeshStandardMaterial({ color: [0x252b32, 0x39404a, 0x514b42, 0x303d36][seed % 4], roughness: 0.96 });
  const skin = new THREE.MeshStandardMaterial({ color: [0xb98260, 0xd0a17e, 0x8f6048, 0xe0b995][seed % 4], roughness: 0.94 });
  const hair = new THREE.MeshStandardMaterial({ color: [0x28221e, 0x4a3429, 0x8a7257, 0x302c2a][seed % 4], roughness: 0.98 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x202329, roughness: 0.95 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.29, 0.58, 5, 10), outfit);
  torso.position.y = 1.30; torso.castShadow = true; root.add(torso);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 0.18, 8), skin);
  neck.position.y = 1.78; root.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.205, 14, 12), skin);
  head.position.y = 1.98; head.scale.set(0.92, 1.12, 0.95); root.add(head);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.211, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.48), hair);
  hairCap.position.set(0, 2.045, -0.005); root.add(hairCap);
  // Nose and ears give the small head silhouette more human proportions at street distance.
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 6), skin);
  nose.position.set(0, 1.97, 0.19); nose.scale.set(0.65, 0.7, 1); root.add(nose);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 6), skin);
    ear.position.set(side * 0.195, 1.98, 0); root.add(ear);
  }
  const makeLimb = (length: number, radius: number, material: THREE.Material) => {
    const pivot = new THREE.Group();
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length * 0.62, 4, 8), material);
    limb.position.y = -length * 0.43; limb.castShadow = true; pivot.add(limb);
    const joint = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.03, 8, 7), material);
    joint.position.y = -length * 0.84; pivot.add(joint);
    return pivot;
  };
  const leftArm = makeLimb(0.62, 0.105, outfit), rightArm = makeLimb(0.62, 0.105, outfit);
  leftArm.position.set(-0.36, 1.58, 0); rightArm.position.set(0.36, 1.58, 0);
  const leftLeg = makeLimb(0.78, 0.125, trousers), rightLeg = makeLimb(0.78, 0.125, trousers);
  leftLeg.position.set(-0.16, 0.94, 0); rightLeg.position.set(0.16, 0.94, 0);
  root.add(leftArm, rightArm, leftLeg, rightLeg);
  for (const side of [-1, 1]) {
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 7), skin);
    hand.position.set(side * 0.37, 0.83, 0.01); root.add(hand);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.13, 0.38), shoeMat);
    shoe.position.set(side * 0.16, 0.10, 0.055); root.add(shoe);
  }
  // Subtle jacket seam/zipper and belt details break up the single-color torso.
  const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.48, 0.012), new THREE.MeshStandardMaterial({ color: 0xb2b4ad, roughness: 0.7 }));
  zipper.position.set(0, 1.32, 0.292); root.add(zipper);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.32), trousers);
  belt.position.y = 0.98; root.add(belt);
  root.traverse(o => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { root, leftArm, rightArm, leftLeg, rightLeg, phase: seed * 1.73, speed: 1.05 + (seed % 5) * 0.18, route: [], target: 1, turn: 0 };
}

function addCityCrowd(island: THREE.Group, seed: number) {
  // Sidewalk loop routes stay outside the dense building parcels and road lanes.
  const loop = [
    new THREE.Vector3(-272.2, 6.2, -272.2), new THREE.Vector3(272.2, 6.2, -272.2),
    new THREE.Vector3(272.2, 6.2, 272.2), new THREE.Vector3(-272.2, 6.2, 272.2)
  ];
  for (let i = 0; i < 10; i++) {
    const agent = createPedestrian(seed + i);
    const t = (i / 10) * 4;
    const edge = Math.floor(t), blend = t - edge;
    agent.root.position.copy(loop[edge]).lerp(loop[(edge + 1) % 4], blend);
    agent.route = loop.map(v => v.clone());
    agent.target = (edge + 1) % 4;
    agent.root.scale.setScalar(0.88 + (i % 4) * 0.07);
    island.add(agent.root);
    crowdAgents.push(agent);
  }
}

// The AEGIS estate sits on its own central island.
const estate = makeIsland("AEGIS ESTATE", 0, -900, 210);
addBox(estate, 0, 5.75, -42, 62, 22, 34, materials.concrete);
addBox(estate, 0, 27.75, -42, 66, 2, 38, materials.dark);
addBox(estate, -9, 10, -24, 20, 13, 2, materials.glass);
addBox(estate, 0, 5.75, 16, 58, 0.5, 44, materials.road);
addBox(estate, 0, 6.1, 16, 44, 0.25, 30, materials.cyan);
addLabel("PRIVATE LANDING PAD", 0, 38, -900 + 16);
// Estate suit-recharge station beside the private landing pad.
addBox(estate, 25, 5.78, 16, 10, 0.45, 10, materials.dark);
addBox(estate, 25, 6.02, 16, 7.5, 0.18, 7.5, materials.cyan);
addBox(estate, 25, 6.2, 11, 2.2, 3.2, 1.2, materials.glass);
addBox(estate, 25, 8.0, 11, 2.8, 0.35, 1.5, materials.cyan);
addLabel("SUIT RECHARGE", 25, 15, -900 + 16);
// Estate glazing and a clearly marked hangar entrance.
for (const x of [-20, -7, 7, 20]) {
  addBox(estate, x, 11, -59.2, 7, 9, 0.35, materials.window);
}
addBox(estate, 0, 5.8, -60, 20, 0.35, 2, materials.gold);
addBox(estate, 0, 5.8, -23, 14, 0.3, 1.2, materials.warmWindow);

// Underground-inspired build lab entrance and visible workshop block.
addBox(estate, 47, 5.75, -37, 25, 12, 24, materials.dark);
addBox(estate, 47, 18, -37, 18, 1.2, 17, materials.cyan);
addLabel("BUILD LAB", 47, 37, -900 - 37);

makeCity("MANHATTAN", -265, -205, "dense");
makeCity("HONG KONG", 265, -205, "harbor");
makeCity("SAN FRANCISCO", -265, 225, "hills");
makeCity("NEO CITY", 265, 225, "future");
addCityCrowd(world.children.find(o => o instanceof THREE.Group && o.position.x === -265 && o.position.z === -205) as THREE.Group, 11);
addCityCrowd(world.children.find(o => o instanceof THREE.Group && o.position.x === 265 && o.position.z === -205) as THREE.Group, 37);
addCityCrowd(world.children.find(o => o instanceof THREE.Group && o.position.x === -265 && o.position.z === 225) as THREE.Group, 63);
addCityCrowd(world.children.find(o => o instanceof THREE.Group && o.position.x === 265 && o.position.z === 225) as THREE.Group, 89);

// A dedicated harbor island sits southeast of San Francisco, with a sheltered
// marina, working piers, waterfront warehouses, and a road loop.
const harborIsland = makeIsland("AEGIS HARBOR", 50, 590, 165);
harborIsland.rotation.y = -Math.PI / 2;
const harborY = 5.75;

// A broad waterfront promenade and a loop road leave clear space between blocks.
addBox(harborIsland, 12, harborY, 4, 12, 0.16, 220, materials.road);
addBox(harborIsland, -12, harborY, 4, 12, 0.16, 220, materials.road);
addBox(harborIsland, 0, harborY, -92, 210, 0.16, 10, materials.road);
addBox(harborIsland, 0, harborY, 98, 210, 0.16, 10, materials.road);
addBox(harborIsland, 82, harborY, 0, 10, 0.16, 190, materials.road);

// Quayside retaining walls and a long public waterfront deck.
addBox(harborIsland, 104, 2.8, 0, 5, 5.2, 188, materials.concrete);
addBox(harborIsland, 111, 5.35, 0, 24, 0.7, 188, materials.concrete);
addBox(harborIsland, 112, 5.72, 0, 2, 0.18, 184, materials.gold);

// Three long piers begin beyond the eastern shoreline and extend fully over water.
for (const z of [-62, 0, 62]) {
  addBox(harborIsland, 194, 5.12, z, 176, 0.8, 18, materials.concrete);
  addBox(harborIsland, 194, 5.58, z - 8, 176, 0.12, 0.5, materials.gold);
  addBox(harborIsland, 194, 5.58, z + 8, 176, 0.12, 0.5, materials.gold);
  for (const x of [122, 194, 266]) {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 2.2, 8), materials.dark);
    bollard.position.set(x, 6.2, z - 5.8);
    harborIsland.add(bollard);
    const bollard2 = bollard.clone();
    bollard2.position.z = z + 5.8;
    harborIsland.add(bollard2);
  }
}

// Warehouse district: varied footprints and rooflines, set back from the road.
for (const [x, z, w, d, h] of [
  [-65, -58, 42, 34, 18],
  [-65, 8, 48, 38, 22],
  [-58, 68, 38, 30, 15],
  [12, -55, 34, 30, 16],
  [12, 58, 36, 34, 19]
] as const) {
  addBox(harborIsland, x, harborY, z, w, h, d, materials.concrete);
  addBox(harborIsland, x, harborY + h, z, w * 0.78, 3, d * 0.78, materials.dark);
  addBox(harborIsland, x, harborY + 2, z + d / 2 + 0.3, w * 0.38, 5, 0.7, materials.cyan);
  for (let door = -1; door <= 1; door++) {
    addBox(harborIsland, x + door * w * 0.24, harborY + 1.2, z + d / 2 + 0.72, w * 0.13, 2.8, 0.18, materials.dark);
  }
}

// Harbor office and control tower overlook the marina entrance.
addBox(harborIsland, 42, harborY, -112, 30, 28, 24, materials.dark);
addBox(harborIsland, 42, harborY + 28, -112, 24, 18, 20, materials.glass);
addBox(harborIsland, 42, harborY + 46, -112, 28, 1.4, 24, materials.cyan);
addLabel("HARBOR CONTROL", 92, 74, 478);
addLabel("MARINA // PIER DISTRICT", 166, 32, 590);

// Small service boats give the marina scale without blocking the pier paths.
for (const [x, z] of [[178, -62], [178, 0], [178, 62]] as const) {
  const boat = new THREE.Group();
  boat.position.set(x, 4.8, z);
  harborIsland.add(boat);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(25, 3.2, 7), materials.dark);
  hull.position.y = 1.2;
  boat.add(hull);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(8, 4.2, 5), materials.concrete);
  cabin.position.set(-2, 4.4, 0);
  boat.add(cabin);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 7, 6), materials.gold);
  mast.position.set(7, 8, 0);
  boat.add(mast);
}

// Intercity bridges and elevated expressways are intentionally removed.

// Massive AEGIS command carrier: broad flight deck, tapered hull, island bridge and engine pods.
const carrier = new THREE.Group();
carrier.position.set(0, 210, -390);
world.add(carrier);
const hullShape = new THREE.Shape();
hullShape.moveTo(-150, -18);
hullShape.lineTo(-118, -58);
hullShape.lineTo(112, -58);
hullShape.lineTo(155, -20);
hullShape.lineTo(130, 46);
hullShape.lineTo(-125, 46);
hullShape.lineTo(-150, -18);
const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(hullShape, { depth: 24, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 5, bevelThickness: 5 }), materials.dark);
hull.rotation.x = -Math.PI / 2;
hull.position.y = -22;
hull.castShadow = true;
hull.receiveShadow = true;
carrier.add(hull);
addBox(carrier, 0, 0, 0, 330, 9, 112, materials.concrete);
addBox(carrier, 0, 8, 0, 310, 2, 100, materials.dark);
addBox(carrier, 0, 10, 0, 300, 1.2, 94, materials.road);
// Suit-recharge station on the command carrier's starboard flight-deck apron.
addBox(carrier, -78, 11.25, 34, 12, 0.45, 12, materials.dark);
addBox(carrier, -78, 11.52, 34, 9, 0.18, 9, materials.cyan);
addBox(carrier, -78, 11.7, 29, 2.4, 3.4, 1.4, materials.glass);
addBox(carrier, -78, 13.6, 29, 3, 0.35, 1.7, materials.cyan);
addLabel("SUIT RECHARGE", -78, 235, -390 + 34);
addBox(carrier, 0, 11.2, -2, 260, 0.35, 2, materials.roadLine);
// Forward flight-deck runway and landing circle.
addBox(carrier, 0, 11.5, -26, 220, 0.25, 2, materials.roadLine);
const landingRing = new THREE.Mesh(new THREE.TorusGeometry(25, 1.2, 8, 64), materials.roadLine);
landingRing.rotation.x = Math.PI / 2;
landingRing.position.set(0, 12, 23);
carrier.add(landingRing);
for (const x of [-145, 145]) {
  for (const z of [-42, 42]) {
    const light = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), materials.cyan);
    light.position.set(x, 12.5, z);
    carrier.add(light);
  }
}
// Offset command island with bridge windows, radar mast and antenna.
addBox(carrier, 72, 12, -10, 62, 23, 48, materials.dark);
addBox(carrier, 72, 35, -10, 52, 17, 40, materials.glass);
addBox(carrier, 72, 52, -10, 44, 4, 34, materials.concrete);
addBox(carrier, 72, 56, -10, 4, 22, 4, materials.gold);
const radar = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 1.8, 32), materials.cyan);
radar.position.set(72, 66, -10);
carrier.add(radar);
// Four large enclosed engine nacelles with glowing exhaust rings.
for (const x of [-125, -65, 65, 125]) {
  const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(13, 17, 54, 20), materials.dark);
  nacelle.rotation.x = Math.PI / 2;
  nacelle.position.set(x, -16, 0);
  nacelle.castShadow = true;
  carrier.add(nacelle);
  const exhaust = new THREE.Mesh(new THREE.TorusGeometry(12, 2.2, 10, 32), materials.cyan);
  exhaust.position.set(x, -16, 28);
  carrier.add(exhaust);
}
// Deck edge catwalks, lights and parked service structures.
for (let x = -135; x <= 135; x += 18) {
  for (const z of [-48, 48]) {
    const deckLight = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), materials.cyan);
    deckLight.position.set(x, 12, z);
    carrier.add(deckLight);
  }
}
for (const x of [-105, -55, 0, 50]) {
  addBox(carrier, x, 12, 35, 14, 4, 9, materials.dark);
}
addLabel("AEGIS COMMAND CARRIER", 72, 300, -390);

// Atmospheric sunlight shafts: lightweight volumetric-style beams from the sun.
const shaftMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { uTint: { value: new THREE.Color(0xffe8bd) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec3 uTint; varying vec2 vUv; void main(){ float edge = smoothstep(0.0, 0.22, vUv.x) * (1.0 - smoothstep(0.78, 1.0, vUv.x)); float fade = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y)); float bands = 0.72 + 0.28 * sin(vUv.x * 42.0 + vUv.y * 11.0); gl_FragColor = vec4(uTint, edge * fade * bands * 0.075); }`
});
const shaftTargets = [new THREE.Vector3(-520, 0, -240), new THREE.Vector3(0, 0, 80), new THREE.Vector3(520, 0, 220)];
for (const target of shaftTargets) {
  const top = new THREE.Vector3(-1080, 765, 990);
  const axis = target.clone().sub(top);
  const length = axis.length();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0, 150, length, 32, 1, true), shaftMaterial);
  shaft.position.copy(top).add(target).multiplyScalar(0.5);
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  shaft.renderOrder = 1;
  scene.add(shaft);
}

// Volumetric-style cloud banks: layered 3D puffs with soft translucent edges
// and a brighter sun-facing surface. This is a lightweight real-time approximation.
const cloudMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  uniforms: {
    cloudColor: { value: new THREE.Color(0xc4d2dc) },
    sunDirection: { value: new THREE.Vector3(-0.55, 0.72, 0.42).normalize() }
  },
  vertexShader: `
    varying vec3 vNormal;
    varying vec3 vViewPosition;
    void main() {
      vNormal = normalize(normalMatrix * normal);
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      vViewPosition = -mvPosition.xyz;
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: `
    uniform vec3 cloudColor;
    uniform vec3 sunDirection;
    varying vec3 vNormal;
    varying vec3 vViewPosition;
    void main() {
      vec3 normal = normalize(vNormal);
      vec3 viewDir = normalize(vViewPosition);
      float facing = max(dot(normal, viewDir), 0.0);
      float softEdge = smoothstep(0.015, 0.58, facing);
      float sunlight = max(dot(normal, normalize(sunDirection)), 0.0);
      float underside = 0.46 + sunlight * 0.16;
      vec3 color = cloudColor * underside;
      gl_FragColor = vec4(color, softEdge * 0.24);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
});
const cloudGeometry = new THREE.SphereGeometry(1, 24, 16);
const cloudBanks: THREE.Group[] = [];
let cloudSeed = 80421;
const cloudRandom = () => {
  cloudSeed = (cloudSeed * 1664525 + 1013904223) >>> 0;
  return cloudSeed / 4294967296;
};
for (let i = 0; i < 12; i++) {
  const bank = new THREE.Group();
  bank.position.set((cloudRandom() - 0.5) * 3750, 555 + cloudRandom() * 300, (cloudRandom() - 0.5) * 3750);
  const puffCount = 6 + Math.floor(cloudRandom() * 4);
  for (let p = 0; p < puffCount; p++) {
    const puff = new THREE.Mesh(cloudGeometry, cloudMaterial);
    const size = 22 + cloudRandom() * 34;
    puff.scale.set(size * (1.25 + cloudRandom() * 0.35), size * (0.48 + cloudRandom() * 0.16), size * (0.82 + cloudRandom() * 0.42));
    puff.position.set((cloudRandom() - 0.5) * 40, cloudRandom() * 7, (cloudRandom() - 0.5) * 26);
    puff.castShadow = false;
    puff.receiveShadow = false;
    bank.add(puff);
  }
  // A broad, low layer gives each bank a connected cloud body.
  const body = new THREE.Mesh(cloudGeometry, cloudMaterial);
  body.scale.set(68, 18, 46);
  body.position.y = -1.5;
  bank.add(body);
  bank.userData.drift = 3.0 + cloudRandom() * 4.8;
  cloudBanks.push(bank);
  scene.add(bank);
}

// Expand the complete world while keeping the player and flight suit at human scale.
// This makes the city blocks, towers, bridges and distances feel like a real metropolis.
world.scale.setScalar(3);

// A distant ring of navigation beacons gives scale and direction.
for (const [x, z] of [[-520, -360], [520, -360], [-520, 360], [520, 360]] as const) {
  const beacon = new THREE.Group();
  beacon.position.set(x, 8, z);
  world.add(beacon);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 28, 12), materials.dark);
  pole.position.y = 14;
  beacon.add(pole);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 12), materials.cyan);
  lamp.position.y = 30;
  beacon.add(lamp);
}

function createForearm(side: -1 | 1): THREE.Group {
  const group = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x263747, metalness: 0.85, roughness: 0.24 });
  const edge = new THREE.MeshStandardMaterial({ color: 0x91b7c8, metalness: 0.8, roughness: 0.22 });
  const palm = new THREE.MeshStandardMaterial({ color: 0x40596b, metalness: 0.75, roughness: 0.3 });
  const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.78), dark);
  forearm.position.set(side * 0.42, -0.34, -0.72);
  group.add(forearm);
  const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.28, 0.18), edge);
  cuff.position.set(side * 0.42, -0.34, -0.37);
  group.add(cuff);
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.28), palm);
  hand.position.set(side * 0.42, -0.43, -1.18);
  group.add(hand);
  const emitter = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshBasicMaterial({ color: 0x42dfff }));
  emitter.position.set(side * 0.42, -0.27, -1.02);
  group.add(emitter);
  group.traverse((object) => {
    if (object instanceof THREE.Mesh) object.renderOrder = 2;
  });
  return group;
}

const suitView = new THREE.Group();
suitView.add(createForearm(-1), createForearm(1));
camera.add(suitView);
scene.add(camera);

const keys = new Set<string>();
type MovementMode = "WALK" | "FLIGHT" | "FALL";
let movementMode: MovementMode = "WALK";
let grounded = false;
let yaw = 0;
let pitch = 0;
let previousYaw = yaw;
let bankRoll = 0;
const flightLookRotation = new THREE.Euler(0, 0, 0, "YXZ");
const attitudeSceneEl = document.querySelector<HTMLElement>("#attitude-scene");
const attitudeStateEl = document.querySelector<HTMLElement>("#attitude-state");
const pitchValueEl = document.querySelector<HTMLElement>("#pitch-value");
const bankValueEl = document.querySelector<HTMLElement>("#bank-value");
let pointerLocked = false;


window.addEventListener("keydown", (event) => {
  keys.add(event.code);
  if (event.repeat) return;
  if (event.code === "KeyQ") {
    rechargeAtNearbyStation();
    return;
  }
  if (event.code === "KeyH" && flightPowerState !== "OFF") {
    movementMode = "FLIGHT";
  }
  if (event.code === "KeyG" && movementMode !== "FALL") {
    movementMode = "WALK";
  }
});
window.addEventListener("keyup", (event) => keys.delete(event.code));
renderer.domElement.addEventListener("click", () => renderer.domElement.requestPointerLock());
document.addEventListener("pointerlockchange", () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
  document.body.classList.toggle("locked", pointerLocked);
});
document.addEventListener("mousemove", (event) => {
  if (!pointerLocked) return;
  yaw -= event.movementX * 0.0022;
  pitch -= event.movementY * 0.0022;
  pitch = THREE.MathUtils.clamp(pitch, -1.35, 1.35);
});

// Cache world-space bounds after the full world has been assembled.
scene.updateMatrixWorld(true);
const solidBounds = collisionMeshes.map((mesh) => new THREE.Box3().setFromObject(mesh));
const PLAYER_RADIUS = 1.15;
const PLAYER_HEIGHT = 2.2;
const WORLD_SCALE = 3;
const TERRAIN_FLOOR_CLEARANCE = 1.8;

type SpawnId = "estate" | "manhattan" | "hongkong" | "sanfrancisco" | "neocity" | "harbor" | "carrier";
const spawnLocations: Record<SpawnId, { position: [number, number, number]; heading: number; mode: MovementMode }> = {
  estate: { position: [0, 5.12 * WORLD_SCALE + PLAYER_HEIGHT * 0.72 + TERRAIN_FLOOR_CLEARANCE, (-900 + 58) * WORLD_SCALE], heading: 0, mode: "WALK" },
  manhattan: { position: [(-265) * WORLD_SCALE, 5.12 * WORLD_SCALE + PLAYER_HEIGHT * 0.72 + TERRAIN_FLOOR_CLEARANCE, (-205 + 315) * WORLD_SCALE], heading: 0, mode: "WALK" },
  hongkong: { position: [265 * WORLD_SCALE, 5.12 * WORLD_SCALE + PLAYER_HEIGHT * 0.72 + TERRAIN_FLOOR_CLEARANCE, (-205 + 315) * WORLD_SCALE], heading: 0, mode: "WALK" },
  sanfrancisco: { position: [-265 * WORLD_SCALE, 5.12 * WORLD_SCALE + PLAYER_HEIGHT * 0.72 + TERRAIN_FLOOR_CLEARANCE, (225 - 315) * WORLD_SCALE], heading: Math.PI, mode: "WALK" },
  neocity: { position: [265 * WORLD_SCALE, 5.12 * WORLD_SCALE + PLAYER_HEIGHT * 0.72 + TERRAIN_FLOOR_CLEARANCE, (225 - 315) * WORLD_SCALE], heading: Math.PI, mode: "WALK" },
  harbor: { position: [50 * WORLD_SCALE, 5.12 * WORLD_SCALE + PLAYER_HEIGHT * 0.72 + TERRAIN_FLOOR_CLEARANCE, 590 * WORLD_SCALE], heading: Math.PI / 2, mode: "WALK" },
  carrier: { position: [-80 * WORLD_SCALE, (210 + 11.2) * WORLD_SCALE + PLAYER_HEIGHT * 0.72 + TERRAIN_FLOOR_CLEARANCE, (-390 - 15) * WORLD_SCALE], heading: 0, mode: "WALK" }
};
const spawnScreen = document.querySelector<HTMLElement>("#spawn-screen");
document.querySelectorAll<HTMLButtonElement>("[data-spawn]").forEach(button => {
  button.addEventListener("click", () => {
    const id = button.dataset.spawn as SpawnId;
    const spawn = spawnLocations[id];
    if (!spawn) return;
    camera.position.set(...spawn.position);
    yaw = spawn.heading;
    pitch = 0;
    previousYaw = yaw;
    bankRoll = 0;
    velocity.set(0, 0, 0);
    movementMode = spawn.mode;
    grounded = true;
    keys.clear();
    if (spawnScreen) spawnScreen.classList.add("hidden");
  });
});

function getElevatedRoadFloor(_position: THREE.Vector3): number | null {
  return null;
}

function getCarrierDeckFloor(position: THREE.Vector3): number | null {
  // Convert scaled world coordinates into the carrier's local layout.
  const localX = position.x / WORLD_SCALE - carrier.position.x;
  const localZ = position.z / WORLD_SCALE - carrier.position.z;

  const standingOffset = PLAYER_HEIGHT * 0.72 + TERRAIN_FLOOR_CLEARANCE;

  // Upper black flight deck: the runway and surrounding dark deck slab.
  if (Math.abs(localX) <= 155 && Math.abs(localZ) <= 50) {
    const upperSurface = (carrier.position.y + 10.6) * WORLD_SCALE;
    return upperSurface + standingOffset;
  }

  // Lower grey maintenance deck: exposed concrete around the upper runway.
  // This is a separate walkable level, not a recovery snap back to the runway.
  if (Math.abs(localX) <= 165 && Math.abs(localZ) <= 56) {
    const lowerSurface = (carrier.position.y + 4.5) * WORLD_SCALE;
    return lowerSurface + standingOffset;
  }

  return null;
}

function isOverLand(position: THREE.Vector3): boolean {
  // Convert the player position back into the unscaled world-group coordinates.
  const localX = position.x / WORLD_SCALE;
  const localZ = position.z / WORLD_SCALE;
  for (const region of islandGroundRegions) {
    const dx = localX - region.x;
    const dz = localZ - region.z;
    const angle = Math.atan2(dz, dx);
    const wrapped = (angle < 0 ? angle + Math.PI * 2 : angle) / (Math.PI * 2);
    const index = Math.round(wrapped * region.coastline.length) % region.coastline.length;
    const coastRadius = region.radius * 0.87 * region.coastline[index];
    if (dx * dx + dz * dz <= coastRadius * coastRadius) return true;
  }
  return false;
}

function collidesAt(position: THREE.Vector3): boolean {
  const playerMinY = position.y - PLAYER_HEIGHT * 0.72;
  const playerMaxY = position.y + PLAYER_HEIGHT * 0.28;
  for (const bounds of solidBounds) {
    if (playerMaxY < bounds.min.y || playerMinY > bounds.max.y) continue;
    const closestX = THREE.MathUtils.clamp(position.x, bounds.min.x, bounds.max.x);
    const closestZ = THREE.MathUtils.clamp(position.z, bounds.min.z, bounds.max.z);
    const dx = position.x - closestX;
    const dz = position.z - closestZ;
    if (dx * dx + dz * dz < PLAYER_RADIUS * PLAYER_RADIUS) return true;
  }
  return false;
}

const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();
const candidate = new THREE.Vector3();
const clock = new THREE.Clock();
const suitPanel = document.querySelector<HTMLElement>("#suit-panel");
const suitStateEl = document.querySelector<HTMLElement>("#suit-state");
const suitConditionEl = document.querySelector<HTMLElement>("#suit-condition");
const suitDiagnosticEl = document.querySelector<HTMLElement>("#suit-diagnostic");
const powerValueEl = document.querySelector<HTMLElement>("#power-value");
const powerBarEl = document.querySelector<HTMLElement>("#power-bar");
const auxPowerValueEl = document.querySelector<HTMLElement>("#aux-power-value");
const auxPowerBarEl = document.querySelector<HTMLElement>("#aux-power-bar");
const powerModeEl = document.querySelector<HTMLElement>("#power-mode");
const powerDiagnosticEl = document.querySelector<HTMLElement>("#power-diagnostic");
let suitIntegrity = 100;
let suitPower = 100;
let auxiliaryPower = 35;
let flightPowerState: "PRIMARY" | "AUXILIARY" | "OFF" = "PRIMARY";

const rechargeStations = [
  { name: "AEGIS ESTATE", x: 25 * WORLD_SCALE, z: (-900 + 16) * WORLD_SCALE },
  { name: "AEGIS TOWER", x: (-265 + 43) * WORLD_SCALE, z: (-205 + 36) * WORLD_SCALE },
  { name: "COMMAND CARRIER", x: -78 * WORLD_SCALE, z: (-390 + 34) * WORLD_SCALE }
];
const interactionPrompt = document.querySelector<HTMLElement>("#interaction-prompt");
let nearbyRechargeStation: string | null = null;

function rechargeAtNearbyStation() {
  if (!nearbyRechargeStation) return;
  suitPower = 100;
  auxiliaryPower = 35;
  flightPowerState = "PRIMARY";
  if (interactionPrompt) interactionPrompt.textContent = `${nearbyRechargeStation} // SUIT POWER RESTORED`;
}
  const altitudeEl = document.querySelector<HTMLElement>("#altitude-value");
  const speedEl = document.querySelector<HTMLElement>("#speed-value");
  const headingEl = document.querySelector<HTMLElement>("#heading-value");
  const vectorEl = document.querySelector<HTMLElement>("#vector-value");
  const thrustEl = document.querySelector<HTMLElement>("#thrust-value");
  const speedBar = document.querySelector<HTMLElement>("#speed-bar");
  const positionEl = document.querySelector<HTMLElement>("#position-value");
  const linkEl = document.querySelector<HTMLElement>("#camera-link");

function updateCrowds(dt: number) {
  for (let i = 0; i < crowdAgents.length; i++) {
    const agent = crowdAgents[i];
    const target = agent.route[agent.target];
    const delta = target.clone().sub(agent.root.position);
    delta.y = 0;
    if (delta.length() < 3.2) agent.target = (agent.target + 1) % agent.route.length;
    else {
      delta.normalize();
      // Personal-space steering gently separates walkers travelling close together.
      const separation = new THREE.Vector3();
      for (let j = 0; j < crowdAgents.length; j++) {
        if (i === j) continue;
        const away = agent.root.position.clone().sub(crowdAgents[j].root.position);
        away.y = 0;
        const distance = away.length();
        if (distance > 0.001 && distance < 2.1) separation.add(away.normalize().multiplyScalar((2.1 - distance) / 2.1));
      }
      if (separation.lengthSq() > 0.001) delta.add(separation.multiplyScalar(1.35)).normalize();
      agent.root.position.addScaledVector(delta, agent.speed * dt);
      const desiredYaw = Math.atan2(delta.x, delta.z);
      const yawDiff = Math.atan2(Math.sin(desiredYaw - agent.root.rotation.y), Math.cos(desiredYaw - agent.root.rotation.y));
      agent.root.rotation.y += THREE.MathUtils.clamp(yawDiff, -2.8 * dt, 2.8 * dt);
      agent.phase += dt * agent.speed * 5.8;
      const swing = Math.sin(agent.phase) * 0.34;
      agent.leftArm.rotation.x = swing;
      agent.rightArm.rotation.x = -swing;
      agent.leftLeg.rotation.x = -swing;
      agent.rightLeg.rotation.x = swing;
    }
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.04);
  waveMaterial.uniforms.uTime.value += dt;
  updateCrowds(dt);
  for (const bank of cloudBanks) {
    bank.position.x += bank.userData.drift * dt;
    if (bank.position.x > 2040) bank.position.x = -2040;
  }
  camera.rotation.order = "YXZ";
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;
  const yawDelta = Math.atan2(Math.sin(yaw - previousYaw), Math.cos(yaw - previousYaw));
  previousYaw = yaw;
  const turnRate = dt > 0 ? yawDelta / dt : 0;
  const bankAllowed = movementMode === "FLIGHT";
  // Roll into the direction of the turn, like an aircraft coordinating a turn.
  const targetBank = bankAllowed ? THREE.MathUtils.clamp(turnRate * 0.20, -0.42, 0.42) : 0;
  bankRoll = THREE.MathUtils.damp(bankRoll, targetBank, 3.8, dt);
  camera.rotation.z = bankRoll;
  if (attitudeSceneEl) {
    attitudeSceneEl.style.transform = `translateY(${pitch * 92}px) rotate(${-bankRoll * 180 / Math.PI}deg)`;
  }
  if (attitudeStateEl) attitudeStateEl.textContent = Math.abs(bankRoll) > 0.035 ? (bankRoll < 0 ? "BANK RIGHT" : "BANK LEFT") : "LEVEL";
  if (pitchValueEl) pitchValueEl.textContent = `PITCH ${Math.round(pitch * 180 / Math.PI)}°`;
  if (bankValueEl) bankValueEl.textContent = `BANK ${Math.round(Math.abs(bankRoll) * 180 / Math.PI)}°`;

  // Power is consumed only while flight mode is engaged.
  const hasFlightMovementInput =
    keys.has("KeyW") || keys.has("KeyA") || keys.has("KeyS") || keys.has("KeyD") ||
    keys.has("Space") || keys.has("ShiftLeft") || keys.has("ShiftRight");
  // Boost only consumes extra power while the player is actually commanding movement.
  const boostActive = movementMode === "FLIGHT" && keys.has("KeyE") && hasFlightMovementInput;
  if (movementMode === "FLIGHT") {
    if (suitPower > 0) {
      suitPower = THREE.MathUtils.clamp(suitPower - (boostActive ? 2.8 : 0.18) * dt, 0, 100);
    } else if (auxiliaryPower > 0) {
      auxiliaryPower = THREE.MathUtils.clamp(auxiliaryPower - (boostActive ? 4.2 : 0.35) * dt, 0, 35);
    }
  } else if (movementMode === "WALK" && suitPower < 100) {
    suitPower = THREE.MathUtils.clamp(suitPower + 1.15 * dt, 0, 100);
  }
  flightPowerState = suitPower > 0 ? "PRIMARY" : auxiliaryPower > 0 ? "AUXILIARY" : "OFF";
  if (movementMode === "FLIGHT" && flightPowerState === "OFF") {
    movementMode = "FALL";
  }

  direction.set(0, 0, 0);
  if (movementMode !== "FALL") {
    if (keys.has("KeyW")) direction.z -= 1;
    if (keys.has("KeyS")) direction.z += 1;
    if (keys.has("KeyA")) direction.x -= 1;
    if (keys.has("KeyD")) direction.x += 1;
    if (movementMode === "FLIGHT") {
      if (keys.has("Space")) direction.y += 1;
      if (keys.has("ShiftLeft") || keys.has("ShiftRight")) direction.y -= 1;
    }
  }
  if (direction.lengthSq() > 0) direction.normalize();
  // Flight steering follows the camera's full look direction, including pitch.
  // Walking remains level and follows yaw only.
  flightLookRotation.set(pitch, yaw, 0, "YXZ");
  const move = movementMode === "FLIGHT"
    ? direction.clone().applyEuler(flightLookRotation)
    : direction.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);

  if (movementMode === "FLIGHT") {
    const flightSpeed = keys.has("ControlLeft") ? 18 : boostActive ? 135 : 52;
    velocity.lerp(move.multiplyScalar(flightSpeed), 1 - Math.exp(-5 * dt));
  } else if (movementMode === "WALK") {
    const walkSpeed = 22;
    const canWalk = grounded;
    const targetX = canWalk ? move.x * walkSpeed : 0;
    const targetZ = canWalk ? move.z * walkSpeed : 0;
    velocity.x = THREE.MathUtils.damp(velocity.x, targetX, 7, dt);
    velocity.z = THREE.MathUtils.damp(velocity.z, targetZ, 7, dt);
    if (!grounded) velocity.y -= 42 * dt;
    else velocity.y = 0;
  } else {
    // Complete propulsion failure: no steering, no walking, gravity only.
    velocity.x = THREE.MathUtils.damp(velocity.x, 0, 0.45, dt);
    velocity.z = THREE.MathUtils.damp(velocity.z, 0, 0.45, dt);
    velocity.y -= 42 * dt;
  }

  // Resolve horizontal movement separately so walls remain solid.
  candidate.copy(camera.position);
  candidate.x += velocity.x * dt;
  if (!collidesAt(candidate)) camera.position.x = candidate.x;
  else velocity.x = 0;

  candidate.copy(camera.position);
  candidate.z += velocity.z * dt;
  if (!collidesAt(candidate)) camera.position.z = candidate.z;
  else velocity.z = 0;

  candidate.copy(camera.position);
  candidate.y += velocity.y * dt;
  const landFloor = 5.12 * WORLD_SCALE + PLAYER_HEIGHT * 0.72 + TERRAIN_FLOOR_CLEARANCE;
  // Carrier has two genuinely walkable levels: the upper runway and lower grey deck.
  const carrierFloor = getCarrierDeckFloor(candidate);
  const terrainFloor = carrierFloor !== null
    ? carrierFloor
    : isOverLand(candidate) ? landFloor : 17.5;
  const reachedGround = candidate.y <= terrainFloor;
  if (reachedGround) {
    candidate.y = terrainFloor;
    velocity.y = 0;
  }
  if (!collidesAt(candidate)) camera.position.y = candidate.y;
  else velocity.y = 0;
  grounded = reachedGround || camera.position.y <= terrainFloor + 0.25;

  // A fall ends only when the player reaches the ground.
  if (movementMode === "FALL" && grounded) {
    movementMode = "WALK";
    velocity.set(0, 0, 0);
  }

  const speedNow = velocity.length();
  nearbyRechargeStation = null;
  for (const station of rechargeStations) {
    const dx = camera.position.x - station.x;
    const dz = camera.position.z - station.z;
    if (Math.hypot(dx, dz) <= 34 * WORLD_SCALE) {
      nearbyRechargeStation = station.name;
      break;
    }
  }
  if (interactionPrompt) {
    interactionPrompt.classList.toggle("visible", nearbyRechargeStation !== null);
    if (nearbyRechargeStation) interactionPrompt.textContent = `PRESS Q TO RECHARGE // ${nearbyRechargeStation}`;
  }
  if (suitPanel) {
    suitPanel.classList.toggle("critical", suitIntegrity <= 35);
    suitPanel.classList.toggle("low-power", suitPower <= 20 && flightPowerState === "PRIMARY");
    suitPanel.classList.toggle("aux-active", flightPowerState === "AUXILIARY");
    suitPanel.classList.toggle("power-off", flightPowerState === "OFF");
  }
  if (powerValueEl) powerValueEl.textContent = `${Math.round(suitPower)}%`;
  if (powerBarEl) powerBarEl.style.width = `${suitPower}%`;
  if (auxPowerValueEl) auxPowerValueEl.textContent = `${Math.round(auxiliaryPower)}%`;
  if (auxPowerBarEl) auxPowerBarEl.style.width = `${auxiliaryPower / 35 * 100}%`;
  if (powerModeEl) powerModeEl.textContent = flightPowerState === "PRIMARY" ? "PRIMARY // FUSION CORE" : flightPowerState === "AUXILIARY" ? "AUXILIARY // CAPACITOR" : "POWER FAILURE // NO THRUST";
  if (powerDiagnosticEl) powerDiagnosticEl.textContent = movementMode === "FALL" ? "PROPULSION LOST // FREE FALL" : flightPowerState === "AUXILIARY" ? "PRIMARY OFFLINE // AUXILIARY ACTIVE" : flightPowerState === "OFF" ? "POWER DEPLETED // WALK MODE" : "AUXILIARY CAPACITOR ARMED";
  const movementModeEl = document.querySelector<HTMLElement>("#movement-mode");
  if (movementModeEl) movementModeEl.textContent = movementMode === "WALK" ? "MODE // WALK" : movementMode === "FLIGHT" ? "MODE // FLIGHT" : "MODE // POWER FAILURE";
  const suitCritical = suitIntegrity <= 35;
  if (suitPanel) {
    suitPanel.classList.toggle("critical", suitCritical);
    suitPanel.classList.toggle("low-power", suitPower <= 20);
  }
  if (suitStateEl) suitStateEl.textContent = suitCritical ? "CRITICAL" : suitIntegrity <= 70 ? "DAMAGED" : "NOMINAL";
  if (suitConditionEl) suitConditionEl.innerHTML = `${Math.round(suitIntegrity)}% <small>INTEGRITY</small>`;
  if (suitDiagnosticEl) suitDiagnosticEl.textContent = suitCritical ? "ARMOR FAILURE WARNING" : suitIntegrity <= 70 ? "REPAIR REQUIRED" : "ALL SYSTEMS NOMINAL";
  if (powerValueEl) powerValueEl.textContent = `${Math.round(suitPower)}%`;
  if (powerBarEl) powerBarEl.style.width = `${suitPower}%`;
  const heading = ((THREE.MathUtils.radToDeg(yaw) % 360) + 360) % 360;
  if (altitudeEl) altitudeEl.textContent = Math.max(0, Math.round(camera.position.y)).toLocaleString();
  if (speedEl) speedEl.textContent = Math.round(speedNow).toString();
  if (headingEl) headingEl.textContent = `${Math.round(heading).toString().padStart(3, "0")}°`;
  if (vectorEl) vectorEl.textContent = Math.abs(velocity.y) < 2 ? "LEVEL" : velocity.y > 0 ? "CLIMB" : "DESCENT";
  if (thrustEl) thrustEl.textContent = movementMode === "FALL" ? "FREE FALL" : movementMode === "WALK" ? "WALKING" : flightPowerState === "AUXILIARY" ? "AUX FLIGHT" : boostActive ? "BOOST" : keys.has("ControlLeft") ? "PRECISION" : speedNow > 3 ? "CRUISE" : "FLIGHT IDLE";
  if (speedBar) speedBar.style.width = `${Math.min(100, speedNow / 135 * 100)}%`;
  if (positionEl) positionEl.textContent = `POSITION // ${Math.round(camera.position.x).toString().padStart(4,"0")} · ${Math.round(camera.position.z).toString().padStart(4,"0")}`;
  if (linkEl) linkEl.textContent = pointerLocked ? "CONNECTED" : "STANDBY";
  composer.render();
}
animate();

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  bloomPass.setSize(window.innerWidth, window.innerHeight);
});

const status = document.querySelector<HTMLElement>("#system-status");
if (status) status.textContent = "AEGIS SYSTEMS ACTIVE";
