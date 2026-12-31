import * as THREE from "three";
import "./style.css";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Application root #app was not found.");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080d16);
scene.fog = new THREE.Fog(0x080d16, 18, 70);

const camera = new THREE.PerspectiveCamera(76, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 1.7, 7);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
app.appendChild(renderer.domElement);

const hemi = new THREE.HemisphereLight(0x9bbcff, 0x17202c, 2.0);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xd7e7ff, 3.0);
keyLight.position.set(7, 12, 5);
keyLight.castShadow = true;
scene.add(keyLight);

const cyanLight = new THREE.PointLight(0x28cfff, 18, 22);
cyanLight.position.set(-5, 3, -5);
scene.add(cyanLight);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(100, 100),
  new THREE.MeshStandardMaterial({ color: 0x182332, metalness: 0.55, roughness: 0.7 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.05;
floor.receiveShadow = true;
scene.add(floor);

const grid = new THREE.GridHelper(100, 100, 0x28617a, 0x1a3445);
grid.position.y = 0.005;
scene.add(grid);

const roomMaterial = new THREE.MeshStandardMaterial({ color: 0x263648, metalness: 0.7, roughness: 0.38 });
const wallGeometry = new THREE.BoxGeometry(24, 8, 0.5);
for (const [x, z, ry] of [[0, -12, 0], [0, 12, Math.PI], [-12, 0, Math.PI / 2], [12, 0, -Math.PI / 2]] as const) {
  const wall = new THREE.Mesh(wallGeometry, roomMaterial);
  wall.position.set(x, 4, z);
  wall.rotation.y = ry;
  wall.castShadow = true;
  wall.receiveShadow = true;
  scene.add(wall);
}

const pillarMaterial = new THREE.MeshStandardMaterial({ color: 0x34485d, metalness: 0.8, roughness: 0.3 });
for (const x of [-10, 10]) {
  for (const z of [-10, 10]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 8, 0.7), pillarMaterial);
    pillar.position.set(x, 4, z);
    pillar.castShadow = true;
    scene.add(pillar);
  }
}

const glowMaterial = new THREE.MeshBasicMaterial({ color: 0x20cfff });
for (let i = -4; i <= 4; i += 2) {
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 18), glowMaterial);
  strip.position.set(i, 0.04, 0);
  scene.add(strip);
}

// Simple first-person forearm assemblies: temporary geometry until original suit models are ready.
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

  const emitter = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x42dfff })
  );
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
let yaw = 0;
let pitch = 0;
let pointerLocked = false;

window.addEventListener("keydown", (event) => keys.add(event.code));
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

const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.04);

  camera.rotation.order = "YXZ";
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;

  direction.set(0, 0, 0);
  if (keys.has("KeyW")) direction.z -= 1;
  if (keys.has("KeyS")) direction.z += 1;
  if (keys.has("KeyA")) direction.x -= 1;
  if (keys.has("KeyD")) direction.x += 1;
  if (keys.has("Space")) direction.y += 1;
  if (keys.has("ShiftLeft") || keys.has("ShiftRight")) direction.y -= 1;
  if (direction.lengthSq() > 0) direction.normalize();

  const move = direction.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const speed = keys.has("ControlLeft") ? 3 : 7;
  velocity.lerp(move.multiplyScalar(speed), 1 - Math.exp(-8 * dt));
  camera.position.addScaledVector(velocity, dt);
  camera.position.y = Math.max(0.5, Math.min(7, camera.position.y));

  renderer.render(scene, camera);
}
animate();

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const status = document.querySelector<HTMLElement>("#system-status");
if (status) status.textContent = "SYSTEM ONLINE · PROTOTYPE 0.1";
