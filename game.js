import * as THREE from "three";

const canvas = document.querySelector("#game");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bc8e6);
scene.fog = new THREE.Fog(0x9bc8e6, 105, 255);

const camera = new THREE.PerspectiveCamera(67, innerWidth / innerHeight, 0.1, 400);
scene.add(new THREE.HemisphereLight(0xd9edff, 0x77715b, 2.1));

const sun = new THREE.DirectionalLight(0xffe4b5, 3.1);
sun.position.set(-45, 75, 35);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -105;
sun.shadow.camera.right = 105;
sun.shadow.camera.top = 90;
sun.shadow.camera.bottom = -90;
sun.shadow.bias = -0.0002;
scene.add(sun);

const geometryCache = new Map();
const materialCache = new Map();

function standardMaterial(color, options = {}) {
  const key = [
    color,
    options.roughness ?? 0.82,
    options.metalness ?? 0,
    options.transparent ?? false,
    options.opacity ?? 1,
    options.emissive ?? 0,
  ].join(":");
  if (!materialCache.has(key)) {
    materialCache.set(key, new THREE.MeshStandardMaterial({
      color,
      roughness: options.roughness ?? 0.82,
      metalness: options.metalness ?? 0,
      transparent: options.transparent ?? false,
      opacity: options.opacity ?? 1,
      emissive: options.emissive ?? 0,
      emissiveIntensity: options.emissiveIntensity ?? 1,
    }));
  }
  return materialCache.get(key);
}

function box(width, height, depth, color, x, y, z, parent = scene, options = {}) {
  const key = `${width}:${height}:${depth}`;
  if (!geometryCache.has(key)) {
    geometryCache.set(key, new THREE.BoxGeometry(width, height, depth));
  }
  const mesh = new THREE.Mesh(geometryCache.get(key), standardMaterial(color, options));
  mesh.position.set(x, y, z);
  mesh.castShadow = options.castShadow ?? false;
  mesh.receiveShadow = options.receiveShadow ?? false;
  parent.add(mesh);
  return mesh;
}

function cylinder(radiusTop, radiusBottom, height, color, x, y, z, parent = scene, segments = 16, options = {}) {
  const key = `c:${radiusTop}:${radiusBottom}:${height}:${segments}`;
  if (!geometryCache.has(key)) {
    geometryCache.set(key, new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments));
  }
  const mesh = new THREE.Mesh(geometryCache.get(key), standardMaterial(color, options));
  mesh.position.set(x, y, z);
  mesh.castShadow = options.castShadow ?? false;
  mesh.receiveShadow = options.receiveShadow ?? false;
  parent.add(mesh);
  return mesh;
}

function sphere(radius, color, x, y, z, parent = scene, options = {}) {
  const key = `s:${radius}`;
  if (!geometryCache.has(key)) geometryCache.set(key, new THREE.SphereGeometry(radius, 16, 12));
  const mesh = new THREE.Mesh(geometryCache.get(key), standardMaterial(color, options));
  mesh.position.set(x, y, z);
  mesh.castShadow = options.castShadow ?? false;
  mesh.receiveShadow = options.receiveShadow ?? false;
  parent.add(mesh);
  return mesh;
}

function makeSignTexture(title, subtitle) {
  const signCanvas = document.createElement("canvas");
  signCanvas.width = 768;
  signCanvas.height = 192;
  const context = signCanvas.getContext("2d");
  context.fillStyle = "#173f5d";
  context.fillRect(0, 0, signCanvas.width, signCanvas.height);
  context.fillStyle = "#f4e7c8";
  context.fillRect(12, 12, signCanvas.width - 24, signCanvas.height - 24);
  context.fillStyle = "#173f5d";
  context.fillRect(19, 19, signCanvas.width - 38, signCanvas.height - 38);
  context.fillStyle = "#fff7e7";
  context.textAlign = "center";
  context.font = "700 54px system-ui, sans-serif";
  context.fillText(title, signCanvas.width / 2, 91);
  context.font = "26px system-ui, sans-serif";
  context.fillText(subtitle, signCanvas.width / 2, 139);
  const texture = new THREE.CanvasTexture(signCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function streetSign(title, subtitle, x, z, faceSouth = false) {
  const texture = makeSignTexture(title, subtitle);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 2.5),
    new THREE.MeshBasicMaterial({ map: texture })
  );
  sign.position.set(x, 12.3, z);
  if (faceSouth) sign.rotation.y = Math.PI;
  scene.add(sign);
}

const terrain = new THREE.Mesh(
  new THREE.PlaneGeometry(260, 150),
  standardMaterial(0x75845e, { roughness: 1 })
);
terrain.rotation.x = -Math.PI / 2;
terrain.position.y = -0.09;
terrain.receiveShadow = true;
scene.add(terrain);

// Khreshchatyk is represented as a broad, tree-lined central avenue.
box(210, 0.16, 19, 0x393d40, 0, 0.02, 0, scene, { receiveShadow: true });
box(210, 0.08, 0.28, 0xe4d4a7, 0, 0.13, 0, scene);
for (const side of [-1, 1]) {
  box(210, 0.22, 0.55, 0x8d8b80, 0, 0.08, side * 9.65, scene);
  box(210, 0.12, 5.8, 0xc3bca9, 0, 0.12, side * 12.8, scene, { receiveShadow: true });
  box(210, 0.06, 0.18, 0xe3dfd1, 0, 0.2, side * 15.65, scene);
}

for (let x = -98; x <= 98; x += 9) {
  box(4.2, 0.025, 0.13, 0xd8d8d1, x, 0.115, 0, scene);
}
for (let stripe = -4; stripe <= 4; stripe++) {
  box(0.62, 0.035, 1.32, 0xf3eee0, 30, 0.17, stripe * 1.55, scene);
}

function addTree(x, z, scale = 1) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  tree.scale.setScalar(scale);
  cylinder(0.2, 0.34, 3.2, 0x69513c, 0, 1.6, 0, tree, 10, { castShadow: true });
  const crown = sphere(1.3, 0x41694b, 0, 4.15, 0, tree, { castShadow: true });
  crown.scale.set(1.05, 0.9, 0.95);
  const leftCrown = sphere(1.02, 0x547c51, -0.82, 3.85, 0.08, tree);
  leftCrown.scale.set(1.1, 0.88, 0.95);
  const rightCrown = sphere(1.08, 0x365c43, 0.78, 3.9, -0.12, tree);
  rightCrown.scale.set(1.05, 0.9, 0.95);
  sphere(0.82, 0x658553, 0.06, 4.92, 0.05, tree);
  scene.add(tree);
}

function addStreetLamp(x, z) {
  const lamp = new THREE.Group();
  lamp.position.set(x, 0, z);
  cylinder(0.07, 0.13, 4.9, 0x303c3e, 0, 2.45, 0, lamp);
  box(0.11, 0.11, 1.35, 0x303c3e, 0, 4.65, -0.56, lamp);
  sphere(0.28, 0xffe4a4, 0, 4.55, -1.13, lamp, {
    emissive: 0xffc75e,
    emissiveIntensity: 0.35,
  });
  scene.add(lamp);
}

function addBench(x, z, side) {
  const bench = new THREE.Group();
  bench.position.set(x, 0, z);
  box(1.8, 0.16, 0.58, 0x775436, 0, 0.7, 0, bench);
  box(1.8, 0.85, 0.14, 0x775436, 0, 1.16, -side * 0.2, bench);
  for (const dx of [-0.66, 0.66]) {
    box(0.1, 0.68, 0.12, 0x343a39, dx, 0.35, 0, bench);
  }
  scene.add(bench);
}

for (let x = -88; x <= 88; x += 14) {
  for (const side of [-1, 1]) {
    addTree(x, side * 14.6, 0.9 + (Math.abs(x / 14) % 3) * 0.07);
    addStreetLamp(x + 5.5, side * 14);
  }
}
for (const x of [-48, 16, 40, 81]) {
  addBench(x, -14.1, -1);
  addBench(x + 6, 14.1, 1);
}

const facadeColors = [0xd0bda1, 0xcbb59a, 0xd8c9ae, 0xbfa88d, 0xd1c8b6, 0xb8a58f];
const trimColors = [0xe4d4b8, 0xe9dcc3, 0xd9c5a6];
function addBuilding(x, side, index) {
  const width = index % 3 === 0 ? 15 : 13;
  const depth = 12;
  const floors = 4 + (index % 2);
  const height = floors * 3.15 + 2.1;
  const z = side * 26;
  const frontZ = z - side * (depth / 2 + 0.08);
  const facade = facadeColors[index % facadeColors.length];
  const trim = trimColors[index % trimColors.length];

  box(width, height, depth, facade, x, height / 2, z, scene, { castShadow: true });
  box(width + 0.6, 0.62, depth + 0.5, trim, x, 0.31, z);
  box(width + 0.8, 0.42, depth + 0.5, trim, x, height - 0.4, z);
  box(width + 0.25, 0.3, depth + 0.25, 0x9d8d75, x, height + 0.05, z);

  for (const edge of [-1, 1]) {
    box(0.42, height - 0.9, 0.35, trim, x + edge * (width / 2 - 0.38), height / 2, frontZ, scene);
  }

  const windowColumns = width > 14 ? 5 : 4;
  const spacing = (width - 2.7) / windowColumns;
  for (let floor = 1; floor < floors; floor++) {
    const y = floor * 3.15 + 1.15;
    for (let column = 0; column < windowColumns; column++) {
      const wx = x - ((windowColumns - 1) * spacing) / 2 + column * spacing;
      box(1.28, 1.72, 0.12, 0x536978, wx, y, frontZ - side * 0.1, scene, {
        roughness: 0.35,
        metalness: 0.12,
      });
      box(1.48, 0.13, 0.22, trim, wx, y - 0.96, frontZ - side * 0.14, scene);
      box(1.5, 0.13, 0.22, trim, wx, y + 0.96, frontZ - side * 0.14, scene);
      box(0.09, 1.9, 0.2, trim, wx, y, frontZ - side * 0.14, scene);
      box(1.28, 0.07, 0.06, 0xa8b1ae, wx, y, frontZ - side * 0.23, scene);
      if (floor > 1 && (column + index) % 3 === 0) {
        box(1.72, 0.13, 0.76, 0x817b6e, wx, y - 1.1, frontZ - side * 0.48, scene);
        box(1.62, 0.08, 0.08, 0x343d3c, wx, y - 0.58, frontZ - side * 0.86, scene);
        for (const railX of [-0.78, 0, 0.78]) {
          box(0.055, 0.52, 0.055, 0x343d3c, wx + railX, y - 0.82, frontZ - side * 0.86, scene);
        }
      }
    }
  }

  const shopColor = [0x6a392e, 0x455b61, 0x795b3f][index % 3];
  box(width - 0.7, 2.25, 0.18, shopColor, x, 1.52, frontZ - side * 0.12, scene, {
    roughness: 0.48,
  });
  for (const pane of [-1, 1]) {
    box(2.5, 1.62, 0.08, 0x405b64, x + pane * 2.15, 1.52, frontZ - side * 0.24, scene, {
      roughness: 0.3,
      metalness: 0.12,
    });
    box(2.62, 0.1, 0.13, trim, x + pane * 2.15, 0.65, frontZ - side * 0.28, scene);
  }
  box(1.4, 2.02, 0.1, 0x34464b, x, 1.36, frontZ - side * 0.28, scene);
  box(1.54, 0.1, 0.14, trim, x, 2.42, frontZ - side * 0.32, scene);
  box(4.8, 0.22, 1.08, [0x9b4437, 0x3d6471, 0x84652e][index % 3],
    x, 2.78, frontZ - side * 0.62, scene);
  const shopLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 0.88),
    new THREE.MeshBasicMaterial({
      map: makeSignTexture(["КАВА", "КНИГИ", "МАГАЗИН"][index % 3], "ХРЕЩАТИК · КИЇВ"),
    })
  );
  shopLabel.position.set(x, 3.45, frontZ - side * 0.45);
  if (side > 0) shopLabel.rotation.y = Math.PI;
  scene.add(shopLabel);
  for (const edge of [-1, 1]) {
    const columnX = x + edge * (width / 2 - 0.8);
    cylinder(0.19, 0.22, 2.8, 0xe1d2b8, columnX, 1.62, frontZ - side * 0.33, scene, 12);
    box(0.62, 0.18, 0.42, trim, columnX, 3.08, frontZ - side * 0.34, scene);
    box(0.62, 0.17, 0.42, trim, columnX, 0.21, frontZ - side * 0.34, scene);
  }
  for (let dx = -1; dx <= 1; dx++) {
    const archX = x + dx * (width / 4);
    box(2.3, 0.13, 0.28, trim, archX, 2.85, frontZ - side * 0.4, scene);
  }
}

let buildingIndex = 0;
for (let x = -87; x <= 87; x += 18) {
  if (x > 31 && x < 70) continue;
  for (const side of [-1, 1]) addBuilding(x, side, buildingIndex++);
}

streetSign("ХРЕЩАТИК", "ЦЕНТР · КИЇВ", -33, -19.95);
streetSign("ХРЕЩАТИК", "ЦЕНТР · КИЇВ", -33, 19.95, true);
streetSign("МАЙДАН НЕЗАЛЕЖНОСТІ", "КИЇВ", 62, -19.95);

// An open, tiled square and the Independence Monument mark the real-world centre.
box(40, 0.11, 51, 0xb3aa97, 52, 0.19, 0, scene, { receiveShadow: true });
for (let x = 33; x <= 71; x += 4) {
  box(0.055, 0.025, 49, 0x918b7e, x, 0.26, 0, scene);
}
for (let z = -23; z <= 23; z += 4) {
  box(39, 0.025, 0.055, 0x918b7e, 52, 0.26, z, scene);
}

function makeMonument() {
  const monument = new THREE.Group();
  monument.position.set(56, 0.29, 0);
  box(9, 0.75, 9, 0x9c9587, 0, 0.38, 0, monument);
  box(6.8, 1.25, 6.8, 0xe1d5bc, 0, 1.35, 0, monument);
  box(5.2, 0.55, 5.2, 0xb5a88e, 0, 2.2, 0, monument);
  cylinder(1.35, 1.8, 1.3, 0xe0d4bc, 0, 2.95, 0, monument, 24);
  cylinder(0.68, 0.95, 12.4, 0xf0e7d2, 0, 9.65, 0, monument, 24);
  for (let y = 4.1; y < 15.7; y += 2.8) {
    cylinder(0.78, 0.78, 0.15, 0xd1c2a6, 0, y, 0, monument, 24);
  }
  cylinder(0.92, 0.68, 0.7, 0xe0d4bc, 0, 16.2, 0, monument, 20);
  sphere(0.62, 0xd9b45e, 0, 17.55, 0, monument, { castShadow: true });
  const figure = cylinder(0.22, 0.34, 1.45, 0xc89d4c, 0, 18.55, 0, monument, 12);
  figure.rotation.z = -0.08;
  cylinder(0.08, 0.2, 0.8, 0xc89d4c, 0.2, 19.55, 0, monument, 10);
  sphere(0.2, 0xc89d4c, 0, 19.4, 0, monument);
  scene.add(monument);
}
makeMonument();

function makeFountain(x, z) {
  cylinder(3.7, 3.7, 0.42, 0x827d70, x, 0.48, z, scene, 32);
  cylinder(3.15, 3.15, 0.16, 0x397b96, x, 0.77, z, scene, 32, {
    roughness: 0.22,
    metalness: 0.2,
  });
  cylinder(0.44, 0.62, 1.25, 0xc3b69e, x, 1.35, z, scene, 20);
  cylinder(1.05, 0.55, 0.24, 0xe1d5bc, x, 2.05, z, scene, 24);
  cylinder(0.18, 0.18, 1.05, 0x9bc8d3, x, 2.62, z, scene, 16);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    cylinder(0.06, 0.11, 0.72, 0x9bc8d3,
      x + Math.cos(angle) * 1.45, 1.44, z + Math.sin(angle) * 1.45, scene, 8);
  }
}
makeFountain(46, 13);

function makeMetroEntrance(x, z) {
  box(6.2, 0.72, 5.2, 0x9c9587, x, 0.58, z, scene);
  box(5.1, 2.6, 4.1, 0x607b83, x, 2.17, z, scene, {
    roughness: 0.24,
    metalness: 0.1,
    transparent: true,
    opacity: 0.72,
  });
  box(5.6, 0.34, 4.8, 0x263f4b, x, 3.62, z, scene, { metalness: 0.28 });
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 0.92),
    new THREE.MeshBasicMaterial({ map: makeSignTexture("МЕТРО", "МАЙДАН НЕЗАЛЕЖНОСТІ") })
  );
  label.position.set(x, 4.35, z + 2.42);
  scene.add(label);
  for (let step = 0; step < 4; step++) {
    box(3.2, 0.15, 0.58, 0xaaa394, x, 0.36 - step * 0.13, z - 3.1 - step * 0.55, scene);
  }
}
makeMetroEntrance(67, -13);

function addFlowerbed(x, z, color) {
  box(4.2, 0.55, 2.2, 0x52624c, x, 0.54, z, scene);
  box(3.65, 0.22, 1.68, 0x526b42, x, 0.91, z, scene);
  for (let i = 0; i < 7; i++) {
    const flowerX = x - 1.35 + (i % 4) * 0.9;
    const flowerZ = z + (i < 4 ? -0.42 : 0.42);
    sphere(0.16, color, flowerX, 1.09, flowerZ, scene);
  }
}
addFlowerbed(38, -15, 0xc56d63);
addFlowerbed(39, 18, 0xe7c268);

function makePerson(x, z, shirt, name) {
  const person = new THREE.Group();
  const legMaterial = 0x33373b;
  box(0.28, 0.85, 0.34, legMaterial, -0.19, 0.44, 0, person);
  box(0.28, 0.85, 0.34, legMaterial, 0.19, 0.44, 0, person);
  const torso = cylinder(0.25, 0.38, 0.95, shirt, 0, 1.31, 0, person, 12);
  torso.scale.x = 1.2;
  sphere(0.3, 0xb87955, 0, 2.03, 0, person);
  box(0.72, 0.12, 0.42, shirt, 0, 1.65, 0, person);
  person.position.set(x, 0, z);
  person.userData.name = name;
  person.userData.baseX = x;
  person.userData.baseZ = z;
  scene.add(person);
  return person;
}

const player = makePerson(-5, -8.2, 0x355f82, "Ви");
const npcs = [
  makePerson(-14, 11, 0xa94f3d, "Марія"),
  makePerson(15, -12, 0x3d7954, "Олексій"),
  makePerson(28, 10, 0xc09f38, "Ігор"),
  makePerson(72, -13, 0x664b85, "Софія"),
];

function makeCar(x, z, color, rotation = 0) {
  const car = new THREE.Group();
  const paint = color;
  const glass = standardMaterial(0x52717d, {
    roughness: 0.24,
    metalness: 0.1,
    transparent: true,
    opacity: 0.78,
  });

  box(4.05, 0.72, 1.9, paint, 0, 0.83, 0, car, {
    roughness: 0.35,
    metalness: 0.16,
    castShadow: true,
  });
  box(2.08, 0.83, 1.63, 0x17252e, -0.08, 1.55, 0, car, {
    roughness: 0.3,
    metalness: 0.12,
  });
  box(1.75, 0.14, 1.52, paint, -0.1, 2.03, 0, car, { roughness: 0.38 });
  box(0.08, 0.57, 1.42, glass, 0.98, 1.61, 0, car);
  box(0.08, 0.51, 1.37, glass, -1.13, 1.57, 0, car);
  for (const side of [-1, 1]) {
    box(1.05, 0.48, 0.055, glass, -0.08, 1.58, side * 0.82, car);
    box(0.09, 0.2, 0.2, paint, 0.92, 1.26, side * 1.04, car);
    box(0.2, 0.09, 0.05, 0x252b2d, 0.58, 1.25, side * 0.98, car);
  }
  box(0.18, 0.22, 0.055, 0xf4e8c5, 2.04, 0.94, -0.62, car, {
    emissive: 0xffe6a6,
    emissiveIntensity: 0.28,
  });
  box(0.18, 0.22, 0.055, 0xf4e8c5, 2.04, 0.94, 0.62, car, {
    emissive: 0xffe6a6,
    emissiveIntensity: 0.28,
  });
  box(0.12, 0.18, 0.055, 0xa12c27, -2.04, 0.92, -0.62, car);
  box(0.12, 0.18, 0.055, 0xa12c27, -2.04, 0.92, 0.62, car);
  box(0.12, 0.12, 0.08, 0x30383a, 0, 1.08, -0.98, car);
  box(0.12, 0.12, 0.08, 0x30383a, 0, 1.08, 0.98, car);

  const wheels = [];
  const tireGeometry = new THREE.CylinderGeometry(0.43, 0.43, 0.28, 16);
  for (const wheelX of [-1.27, 1.27]) {
    for (const wheelZ of [-0.98, 0.98]) {
      const wheel = new THREE.Mesh(tireGeometry, standardMaterial(0x202326, { roughness: 0.95 }));
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wheelX, 0.47, wheelZ);
      wheel.castShadow = true;
      car.add(wheel);
      const hub = cylinder(0.2, 0.2, 0.3, 0xb7b9b7, wheelX, 0.47, wheelZ, car, 12, {
        metalness: 0.65,
        roughness: 0.3,
      });
      hub.rotation.x = Math.PI / 2;
      wheels.push(wheel);
    }
  }

  const driver = new THREE.Group();
  sphere(0.19, 0xb87a56, 0.45, 1.57, 0, driver);
  box(0.42, 0.52, 0.42, 0x263f54, 0.43, 1.17, 0, driver);
  driver.visible = false;
  car.add(driver);
  car.position.set(x, 0, z);
  car.rotation.y = rotation;
  car.userData.speed = 0;
  car.userData.wheels = wheels;
  car.userData.driver = driver;
  scene.add(car);
  return car;
}

const cars = [
  makeCar(-2, -5.4, 0x2c6390),
  makeCar(12, 3.4, 0xc8c9c5, Math.PI),
  makeCar(25, -3.5, 0x8c3732),
  makeCar(75, 3.5, 0xd5aa38, Math.PI),
];
let activeCar = null;

const district = document.querySelector("#district");
const status = document.querySelector("#status");
const speedometer = document.querySelector("#speedometer");
const prompt = document.querySelector("#prompt");
const dialog = document.querySelector("#dialog");
const dialogName = document.querySelector("#dialog-name");
const dialogText = document.querySelector("#dialog-text");
const actionButton = document.querySelector("#interact-button");
document.querySelector("#dialog-close").addEventListener("click", () => {
  dialog.hidden = true;
});

let yaw = -Math.PI / 2;
let pitch = 0.12;
let pointerLocked = false;
const keys = {};

canvas.addEventListener("click", () => {
  if (!activeCar && typeof canvas.requestPointerLock === "function") {
    canvas.requestPointerLock();
  }
});
document.addEventListener("pointerlockchange", () => {
  pointerLocked = document.pointerLockElement === canvas;
});
document.addEventListener("mousemove", (event) => {
  if (!pointerLocked) return;
  yaw -= event.movementX * 0.002;
  pitch = THREE.MathUtils.clamp(pitch - event.movementY * 0.0015, -0.35, 0.6);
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
  pitch = THREE.MathUtils.clamp(pitch - (touch.clientY - touchLook.y) * 0.004, -0.35, 0.6);
  touchLook = { x: touch.clientX, y: touch.clientY };
}, { passive: false });
canvas.addEventListener("touchend", () => {
  touchLook = null;
}, { passive: true });

function nearestTo(position, objects, maxDistance) {
  let nearest = null;
  let nearestDistance = maxDistance;
  for (const object of objects) {
    const distance = Math.hypot(position.x - object.position.x, position.z - object.position.z);
    if (distance < nearestDistance) {
      nearest = object;
      nearestDistance = distance;
    }
  }
  return { object: nearest, distance: nearestDistance };
}

function enterCar(car) {
  activeCar = car;
  player.visible = false;
  car.userData.driver.visible = true;
  yaw = car.rotation.y - Math.PI / 2;
  status.textContent = "WASD — ехать и поворачивать · E — выйти";
  speedometer.hidden = false;
  actionButton.textContent = "Выйти";
}

function exitCar() {
  const car = activeCar;
  const rightX = Math.sin(car.rotation.y);
  const rightZ = Math.cos(car.rotation.y);
  player.position.set(car.position.x + rightX * 2.7, 0, car.position.z + rightZ * 2.7);
  player.visible = true;
  car.userData.driver.visible = false;
  activeCar = null;
  status.textContent = "WASD — ходить · E — действие";
  speedometer.hidden = true;
  actionButton.textContent = "E";
}

function interact() {
  if (!dialog.hidden) return;
  if (activeCar) {
    exitCar();
    return;
  }

  const nearbyCar = nearestTo(player.position, cars, 4.2).object;
  if (nearbyCar) {
    enterCar(nearbyCar);
    return;
  }

  const nearbyPerson = nearestTo(player.position, npcs, 2.7).object;
  if (!nearbyPerson) return;
  dialogName.textContent = nearbyPerson.userData.name;
  dialogText.textContent = nearbyPerson.userData.name === "Марія"
    ? "Ви на Хрещатику. Пройдіть до Майдану Незалежності — там починається головна площа Києва."
    : "Це центр Києва — Хрещатик веде прямо до Майдану Незалежності.";
  dialog.hidden = false;
}

document.addEventListener("keydown", (event) => {
  if (event.code === "KeyE") {
    if (!event.repeat) interact();
    return;
  }
  keys[event.code] = true;
});
document.addEventListener("keyup", (event) => {
  keys[event.code] = false;
});
document.querySelectorAll("#mobile-controls [data-key]").forEach((button) => {
  const code = button.dataset.key;
  const release = (event) => {
    event.preventDefault();
    keys[code] = false;
  };
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    keys[code] = true;
  });
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("pointerleave", release);
});
actionButton.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  interact();
});

const clock = new THREE.Clock();
const movement = new THREE.Vector3();
const desiredCamera = new THREE.Vector3();
const cameraTarget = new THREE.Vector3();

function updateCars(delta) {
  for (const car of cars) {
    if (car === activeCar) continue;
    for (const wheel of car.userData.wheels) wheel.rotation.y = 0;
  }
  if (!activeCar) return;

  let speed = activeCar.userData.speed;
  if (keys.KeyW) speed += 13 * delta;
  if (keys.KeyS) speed -= 10 * delta;
  if (keys.ShiftLeft || keys.ShiftRight) speed += Math.sign(speed || 1) * 3.5 * delta;
  speed = THREE.MathUtils.clamp(speed, -8, 24);
  speed *= Math.exp(-0.42 * delta);

  const steering = (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);
  if (Math.abs(speed) > 0.35) {
    activeCar.rotation.y += steering * delta * 0.85 * Math.sign(speed) * Math.min(1, Math.abs(speed) / 3);
  }
  activeCar.position.x += Math.cos(activeCar.rotation.y) * speed * delta;
  activeCar.position.z -= Math.sin(activeCar.rotation.y) * speed * delta;
  activeCar.position.x = THREE.MathUtils.clamp(activeCar.position.x, -101, 101);
  activeCar.position.z = THREE.MathUtils.clamp(activeCar.position.z, -48, 48);
  activeCar.userData.speed = speed;
  for (const wheel of activeCar.userData.wheels) wheel.rotation.y += speed * delta * 1.8;
  yaw = activeCar.rotation.y - Math.PI / 2;
  speedometer.textContent = `${Math.round(Math.abs(speed) * 3.6)} км/ч`;
}

function updatePlayer(delta) {
  if (activeCar || !dialog.hidden) return;
  const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  movement.set(0, 0, 0);
  if (keys.KeyW) movement.add(forward);
  if (keys.KeyS) movement.sub(forward);
  if (keys.KeyD) movement.add(right);
  if (keys.KeyA) movement.sub(right);

  if (movement.lengthSq() > 0) {
    movement.normalize();
    const speed = keys.ShiftLeft || keys.ShiftRight ? 7 : 3.8;
    player.position.addScaledVector(movement, speed * delta);
    player.rotation.y = Math.atan2(-movement.z, movement.x);
  }
  player.position.x = THREE.MathUtils.clamp(player.position.x, -101, 101);
  player.position.z = THREE.MathUtils.clamp(player.position.z, -48, 48);
}

function updateNpcs(time) {
  npcs.forEach((npc, index) => {
    const step = time * 0.38 + index * 1.8;
    npc.position.x = npc.userData.baseX + Math.sin(step) * 1.6;
    npc.position.y = Math.max(0, Math.sin(step * 2) * 0.045);
  });
}

function updateHud() {
  const position = activeCar ? activeCar.position : player.position;
  district.textContent = position.x > 39
    ? "Майдан Незалежності · Київ"
    : "Хрещатик · Київ";

  if (activeCar) {
    prompt.textContent = "E — выйти из автомобиля";
    prompt.classList.add("visible");
    return;
  }
  const nearbyCar = nearestTo(player.position, cars, 4.2).object;
  if (nearbyCar) {
    prompt.textContent = "E — сесть в автомобиль";
    prompt.classList.add("visible");
    return;
  }
  const nearbyPerson = nearestTo(player.position, npcs, 2.7).object;
  prompt.textContent = nearbyPerson ? `E — поговорить с ${nearbyPerson.userData.name}` : "";
  prompt.classList.toggle("visible", Boolean(nearbyPerson));
}

function updateCamera(delta) {
  const focus = activeCar || player;
  const targetHeight = activeCar ? 1.55 : 1.45;
  cameraTarget.set(focus.position.x, focus.position.y + targetHeight, focus.position.z);
  const distance = activeCar ? 10.5 : 8.2;
  const height = activeCar ? 3.6 : 2.8;
  desiredCamera.copy(cameraTarget).add(new THREE.Vector3(
    Math.sin(yaw) * distance,
    height + pitch * 4,
    Math.cos(yaw) * distance,
  ));
  camera.position.lerp(desiredCamera, 1 - Math.exp(-5.5 * delta));
  camera.lookAt(cameraTarget);
}

const initialYaw = yaw;
camera.position.set(
  player.position.x + Math.sin(initialYaw) * 8.2,
  4.25,
  player.position.z + Math.cos(initialYaw) * 8.2,
);
camera.lookAt(player.position.x, 1.45, player.position.z);

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  updatePlayer(delta);
  updateCars(delta);
  updateNpcs(clock.elapsedTime);
  updateHud();
  updateCamera(delta);
  renderer.render(scene, camera);
}
animate();

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setSize(innerWidth, innerHeight);
});
