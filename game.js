import * as THREE from "three";

const canvas = document.querySelector("#game");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x77aee5);
scene.fog = new THREE.Fog(0x77aee5, 35, 150);

const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 300);

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5a6148, 2.2);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff1c7, 2.5);
sun.position.set(-25, 40, 15);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -80;
sun.shadow.camera.right = 80;
sun.shadow.camera.top = 80;
sun.shadow.camera.bottom = -80;
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(180, 180),
  new THREE.MeshStandardMaterial({ color: 0x6c784f, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function box(w, h, d, color, x, y, z) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.82 })
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// Main boulevard inspired by a central European/Old Kyiv streetscape.
box(160, 0.12, 16, 0x55585b, 0, 0.06, 0);
box(160, 0.05, 3, 0xb5b4aa, 0, 0.12, 9);
box(160, 0.05, 3, 0xb5b4aa, 0, 0.12, -9);

for (let x = -70; x <= 70; x += 14) {
  box(0.22, 1.2, 0.22, 0x3b4143, x, 0.7, 7);
  box(0.22, 1.2, 0.22, 0x3b4143, x, 0.7, -7);
  box(2.6, 0.7, 0.15, 0x4e78a0, x, 1.18, 7);
  box(2.6, 0.7, 0.15, 0x4e78a0, x, 1.18, -7);

  const side = x % 28 === 0 ? 1 : -1;
  box(9, 5 + (Math.abs(x) % 3), 8, 0xa8a19a, x, 2.5 + (Math.abs(x) % 3) / 2, 17 + side * 3);
  box(9, 4 + (Math.abs(x) % 4), 8, 0xb8a58f, x, 2 + (Math.abs(x) % 4) / 2, -17 - side * 3);
}

// Stylised landmark towers, not a detailed reconstruction.
function tower(x, z, height, color) {
  box(7, height, 7, color, x, height / 2, z);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x5075a6, roughness: 0.6 })
  );
  dome.position.set(x, height, z);
  dome.castShadow = true;
  scene.add(dome);
  box(0.35, 3.5, 0.35, 0xe4c66a, x, height + 4.8, z);
}
tower(-44, -30, 11, 0xc3ad92);
tower(44, -30, 14, 0xc6bca9);

// Cars.
const cars = [];
function makeCar(x, z, color) {
  const car = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.8, 1.8),
    new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.15 })
  );
  body.position.y = 0.7;
  body.castShadow = true;
  car.add(body);
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.7, 1.65),
    new THREE.MeshStandardMaterial({ color: 0x1d2b35, roughness: 0.25, metalness: 0.2 })
  );
  cabin.position.set(-0.25, 1.45, 0);
  cabin.castShadow = true;
  car.add(cabin);
  car.position.set(x, 0, z);
  scene.add(car);
  cars.push(car);
  return car;
}
makeCar(-15, 2.6, 0x1d63a8);
makeCar(25, -2.7, 0xd2d5d7);
makeCar(58, 2.6, 0xb53b38);

// Simple low-poly characters.
function makePerson(x, z, shirt, name) {
  const person = new THREE.Group();
  const legs = box(0.28, 0.9, 0.28, 0x30343a, x - 0.18, 0.45, z);
  const leg2 = box(0.28, 0.9, 0.28, 0x30343a, x + 0.18, 0.45, z);
  person.add(legs, leg2);

  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.38, 0.75, 4, 8),
    new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.8 })
  );
  torso.position.set(x, 1.35, z);
  torso.castShadow = true;
  person.add(torso);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xb87955, roughness: 1 })
  );
  head.position.set(x, 2.15, z);
  head.castShadow = true;
  person.add(head);
  person.userData.name = name;
  person.userData.baseX = x;
  person.userData.baseZ = z;
  scene.add(person);
  return person;
}

const player = makePerson(0, -3, 0x4b75a3, "Вы");
player.remove(player.children[0], player.children[1]);

const npcs = [
  makePerson(-8, 5, 0x9a4f3d, "Марія"),
  makePerson(12, -5, 0x3c7a52, "Олексій"),
  makePerson(33, 5, 0xb4a238, "Ігор"),
];

// Remove head/body objects from the NPC groups because helper boxes are in the scene.
npcs.forEach((npc) => {
  npc.children.forEach((child) => {
    child.position.x -= npc.userData.baseX;
    child.position.z -= npc.userData.baseZ;
  });
});

const keys = {};
let yaw = 0;
let pitch = 0.12;
let pointerLocked = false;

canvas.addEventListener("click", () => canvas.requestPointerLock());
document.addEventListener("pointerlockchange", () => {
  pointerLocked = document.pointerLockElement === canvas;
});
document.addEventListener("mousemove", (event) => {
  if (!pointerLocked) return;
  yaw -= event.movementX * 0.002;
  pitch -= event.movementY * 0.0015;
  pitch = THREE.MathUtils.clamp(pitch, -0.5, 0.65);
});
document.addEventListener("keydown", (event) => {
  keys[event.code] = true;
  if (event.code === "KeyE") tryInteract();
});
document.addEventListener("keyup", (event) => keys[event.code] = false);

document.querySelectorAll("#mobile-controls [data-key]").forEach((button) => {
  const code = button.dataset.key;
  const press = (event) => {
    event.preventEvent?.();
    event.preventDefault();
    keys[code] = true;
  };
  const release = (event) => {
    event.preventDefault();
    keys[code] = false;
  };
  button.addEventListener("pointerdown", press);
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("pointerleave", release);
});

document.querySelector("#interact-button").addEventListener("pointerdown", (event) => {
  event.preventDefault();
  tryInteract();
});

let touchLook = null;
canvas.addEventListener("touchstart", (event) => {
  if (event.touches.length !== 1) return;
  const touch = event.touches[0];
  touchLook = { x: touch.clientX, y: touch.clientY };
}, { passive: true });
canvas.addEventListener("touchmove", (event) => {
  if (!touchLook || event.touches.length !== 1) return;
  event.preventDefault();
  const touch = event.touches[0];
  yaw -= (touch.clientX - touchLook.x) * 0.006;
  pitch -= (touch.clientY - touchLook.y) * 0.004;
  pitch = THREE.MathUtils.clamp(pitch, -0.5, 0.65);
  touchLook = { x: touch.clientX, y: touch.clientY };
}, { passive: false });
canvas.addEventListener("touchend", () => {
  touchLook = null;
}, { passive: true });

const prompt = document.querySelector("#prompt");
const dialog = document.querySelector("#dialog");
const dialogName = document.querySelector("#dialog-name");
const dialogText = document.querySelector("#dialog-text");
document.querySelector("#dialog-close").addEventListener("click", () => {
  dialog.hidden = true;
});

function tryInteract() {
  if (!dialog.hidden) return;
  let nearest = null;
  let nearestDistance = 2.2;
  for (const npc of npcs) {
    const distance = player.position.distanceTo(npc.position);
    if (distance < nearestDistance) {
      nearest = npc;
      nearestDistance = distance;
    }
  }
  if (!nearest) return;
  dialogName.textContent = nearest.userData.name;
  dialogText.textContent = nearest.userData.name === "Марія"
    ? "Привіт! Центральна вулиця сьогодні особливо оживлена."
    : "Доброго дня! Тут можна бродити містом без заздалегідь заданого маршруту.";
  dialog.hidden = false;
}

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);

  const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const movement = new THREE.Vector3();
  if (keys.KeyW) movement.add(forward);
  if (keys.KeyS) movement.sub(forward);
  if (keys.KeyD) movement.add(right);
  if (keys.KeyA) movement.sub(right);

  if (movement.lengthSq() > 0) {
    movement.normalize();
    const speed = keys.ShiftLeft || keys.ShiftRight ? 8 : 4.5;
    player.position.addScaledVector(movement, speed * delta);
  }
  player.position.x = THREE.MathUtils.clamp(player.position.x, -78, 78);
  player.position.z = THREE.MathUtils.clamp(player.position.z, -35, 35);

  npcs.forEach((npc, index) => {
    const t = clock.elapsedTime * 0.35 + index * 2;
    npc.position.x = npc.userData.baseX + Math.sin(t) * 2.2;
  });

  let nearest = null;
  let nearestDistance = 2.2;
  for (const npc of npcs) {
    const distance = player.position.distanceTo(npc.position);
    if (distance < nearestDistance) {
      nearest = npc;
      nearestDistance = distance;
    }
  }
  prompt.textContent = nearest ? `E — поговорити з ${nearest.userData.name}` : "";
  prompt.classList.toggle("visible", Boolean(nearest));

  const target = player.position.clone().add(new THREE.Vector3(0, 1.45, 0));
  const distance = 5.5;
  camera.position.copy(target).add(
    new THREE.Vector3(
      Math.sin(yaw) * distance,
      2.2 + pitch * 5,
      Math.cos(yaw) * distance
    )
  );
  camera.lookAt(target);
  renderer.render(scene, camera);
}
animate();

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
