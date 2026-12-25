import * as THREE from "three";

const canvas = document.querySelector("#game");
const lowPowerDevice = navigator.hardwareConcurrency <= 4
  || (navigator.deviceMemory && navigator.deviceMemory <= 2);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, lowPowerDevice ? 0.7 : 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !lowPowerDevice;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bc8e6);
scene.fog = new THREE.Fog(0x9bc8e6, 185, 460);

const camera = new THREE.PerspectiveCamera(67, innerWidth / innerHeight, 0.1, 700);
scene.add(new THREE.HemisphereLight(0xd9edff, 0x77715b, 2.1));

const sun = new THREE.DirectionalLight(0xffe4b5, 3.1);
sun.position.set(-45, 75, 35);
sun.castShadow = !lowPowerDevice;
sun.shadow.mapSize.set(lowPowerDevice ? 512 : 1024, lowPowerDevice ? 512 : 1024);
sun.shadow.camera.left = -230;
sun.shadow.camera.right = 230;
sun.shadow.camera.top = 150;
sun.shadow.camera.bottom = -150;
sun.shadow.bias = -0.0002;
scene.add(sun);

const geometryCache = new Map();
const materialCache = new Map();
const staticInstanceBatches = new Map();
const solidBuildings = [];
const solidTrees = [];

function standardMaterial(color, options = {}) {
  const key = [
    color,
    options.roughness ?? 0.82,
    options.metalness ?? 0,
    options.transparent ?? false,
    options.opacity ?? 1,
    options.emissive ?? 0,
    options.map?.uuid ?? "",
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
      map: options.map ?? null,
    }));
  }
  return materialCache.get(key);
}

function makeSurfaceTexture(base, roughness = 18) {
  const textureCanvas = document.createElement("canvas");
  textureCanvas.width = 128;
  textureCanvas.height = 128;
  const context = textureCanvas.getContext("2d");
  const image = context.createImageData(128, 128);
  for (let i = 0; i < image.data.length; i += 4) {
    const noise = (Math.random() - 0.5) * roughness;
    image.data[i] = THREE.MathUtils.clamp(base[0] + noise, 0, 255);
    image.data[i + 1] = THREE.MathUtils.clamp(base[1] + noise, 0, 255);
    image.data[i + 2] = THREE.MathUtils.clamp(base[2] + noise, 0, 255);
    image.data[i + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return textureCanvas;
}

function makeSurfaceMap(base, roughness = 18) {
  const texture = new THREE.CanvasTexture(makeSurfaceTexture(base, roughness));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  return texture;
}

const asphaltMap = makeSurfaceMap([218, 216, 207], 36);
const plasterMap = makeSurfaceMap([239, 231, 212], 25);
const pavingMap = makeSurfaceMap([235, 231, 218], 22);

function box(width, height, depth, color, x, y, z, parent = scene, options = {}) {
  const key = `${width}:${height}:${depth}`;
  if (!geometryCache.has(key)) {
    geometryCache.set(key, new THREE.BoxGeometry(width, height, depth));
  }
  const material = standardMaterial(color, options);
  if (parent === scene) {
    const geometry = geometryCache.get(key);
    const batchKey = `${geometry.uuid}:${material.uuid}`;
    if (!staticInstanceBatches.has(batchKey)) {
      staticInstanceBatches.set(batchKey, {
        geometry,
        material,
        positions: [],
        castShadow: false,
        receiveShadow: false,
      });
    }
    const batch = staticInstanceBatches.get(batchKey);
    batch.positions.push([x, y, z]);
    batch.castShadow ||= options.castShadow ?? false;
    batch.receiveShadow ||= options.receiveShadow ?? false;
    return null;
  }
  const mesh = new THREE.Mesh(geometryCache.get(key), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = options.castShadow ?? false;
  mesh.receiveShadow = options.receiveShadow ?? false;
  parent.add(mesh);
  return mesh;
}

function flushStaticInstances() {
  const transform = new THREE.Object3D();
  const batches = new Map();
  const addToBatch = (geometry, material, matrix, castShadow, receiveShadow) => {
    const key = `${geometry.uuid}:${material.uuid}`;
    if (!batches.has(key)) {
      batches.set(key, {
        geometry,
        material,
        matrices: [],
        castShadow: false,
        receiveShadow: false,
      });
    }
    const batch = batches.get(key);
    batch.matrices.push(matrix.clone());
    batch.castShadow ||= castShadow;
    batch.receiveShadow ||= receiveShadow;
  };

  for (const batch of staticInstanceBatches.values()) {
    batch.positions.forEach(([x, y, z]) => {
      transform.position.set(x, y, z);
      transform.updateMatrix();
      addToBatch(batch.geometry, batch.material, transform.matrix, batch.castShadow, batch.receiveShadow);
    });
  }
  staticInstanceBatches.clear();

  scene.updateMatrixWorld(true);
  const collectStaticMeshes = (parent) => {
    for (const child of [...parent.children]) {
      if (child.isMesh && !child.isInstancedMesh) {
        child.updateMatrixWorld(true);
        addToBatch(
          child.geometry,
          child.material,
          child.matrixWorld,
          child.castShadow,
          child.receiveShadow,
        );
        child.parent.remove(child);
      } else {
        collectStaticMeshes(child);
      }
    }
  };
  collectStaticMeshes(scene);

  for (const batch of batches.values()) {
    const mesh = new THREE.InstancedMesh(batch.geometry, batch.material, batch.matrices.length);
    batch.matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = batch.castShadow;
    mesh.receiveShadow = batch.receiveShadow;
    scene.add(mesh);
  }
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
  new THREE.PlaneGeometry(560, 300),
  standardMaterial(0x75845e, { roughness: 1 })
);
terrain.rotation.x = -Math.PI / 2;
terrain.position.y = -0.09;
terrain.receiveShadow = true;
scene.add(terrain);

// Khreshchatyk is represented as a broad, tree-lined central avenue.
box(480, 0.16, 19, 0x393d40, 0, 0.02, 0, scene, {
  receiveShadow: true,
  map: asphaltMap,
});
box(480, 0.08, 0.28, 0xe4d4a7, 0, 0.13, 0, scene);
for (const side of [-1, 1]) {
  box(480, 0.22, 0.55, 0x8d8b80, 0, 0.08, side * 9.65, scene);
  box(480, 0.12, 5.8, 0xc3bca9, 0, 0.12, side * 12.8, scene, {
    receiveShadow: true,
    map: pavingMap,
  });
  box(480, 0.06, 0.18, 0xe3dfd1, 0, 0.2, side * 15.65, scene);
}

for (let x = -232; x <= 232; x += 9) {
  box(4.2, 0.025, 0.13, 0xd8d8d1, x, 0.115, 0, scene, { instanced: true });
}
for (let stripe = -4; stripe <= 4; stripe++) {
  box(0.62, 0.035, 1.32, 0xf3eee0, 30, 0.17, stripe * 1.55, scene, { instanced: true });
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
  solidTrees.push({ x, z, radius: scale * 0.86 });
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

for (let x = -220; x <= 220; x += 14) {
  for (const side of [-1, 1]) {
    addTree(x, side * 14.6, 0.9 + (Math.abs(x / 14) % 3) * 0.07);
    addStreetLamp(x + 5.5, side * 14);
  }
}
for (const x of [-190, -120, -48, 16, 40, 81, 145, 198]) {
  addBench(x, -14.1, -1);
  addBench(x + 6, 14.1, 1);
}

const facadeColors = [0xd0bda1, 0xcbb59a, 0xd8c9ae, 0xbfa88d, 0xd1c8b6, 0xb8a58f];
const trimColors = [0xe4d4b8, 0xe9dcc3, 0xd9c5a6];
function addBuilding(x, side, index, lane = 26, scale = 1) {
  const width = index % 3 === 0 ? 15 : 13;
  const depth = 12;
  const floors = 4 + (index % 2);
  const height = (floors * 3.15 + 2.1) * scale;
  const z = side * lane;
  const frontZ = z - side * (depth / 2 + 0.08);
  const facade = facadeColors[index % facadeColors.length];
  const trim = trimColors[index % trimColors.length];

  box(width, height, depth, facade, x, height / 2, z, scene, {
    castShadow: true,
    receiveShadow: true,
    map: plasterMap,
  });
  box(width + 0.6, 0.62, depth + 0.5, trim, x, 0.31, z);
  box(width + 0.8, 0.42, depth + 0.5, trim, x, height - 0.4, z);
  box(width + 0.25, 0.3, depth + 0.25, 0x9d8d75, x, height + 0.05, z);
  solidBuildings.push({ x, z, halfWidth: width / 2, halfDepth: depth / 2 });

  for (const edge of [-1, 1]) {
    box(0.42, height - 0.9, 0.35, trim, x + edge * (width / 2 - 0.38), height / 2, frontZ, scene);
  }

  const windowColumns = width > 14 ? 5 : 4;
  const spacing = (width - 2.7) / windowColumns;
  for (let floor = 1; floor < floors; floor++) {
    const y = (floor * 3.15 + 1.15) * scale;
    for (let column = 0; column < windowColumns; column++) {
      const wx = x - ((windowColumns - 1) * spacing) / 2 + column * spacing;
      box(1.28, 1.72, 0.12, 0x536978, wx, y, frontZ - side * 0.1, scene, {
        roughness: 0.35,
        metalness: 0.12,
        instanced: true,
      });
      box(1.48, 0.13, 0.22, trim, wx, y - 0.96, frontZ - side * 0.14, scene, { instanced: true });
      box(1.5, 0.13, 0.22, trim, wx, y + 0.96, frontZ - side * 0.14, scene, { instanced: true });
      box(0.09, 1.9, 0.2, trim, wx, y, frontZ - side * 0.14, scene, { instanced: true });
      box(1.28, 0.07, 0.06, 0xa8b1ae, wx, y, frontZ - side * 0.23, scene, { instanced: true });
      if (floor > 1 && (column + index) % 3 === 0) {
        box(1.72, 0.13, 0.76, 0x817b6e, wx, y - 1.1, frontZ - side * 0.48, scene, { instanced: true });
        box(1.62, 0.08, 0.08, 0x343d3c, wx, y - 0.58, frontZ - side * 0.86, scene, { instanced: true });
        for (const railX of [-0.78, 0, 0.78]) {
          box(0.055, 0.52, 0.055, 0x343d3c, wx + railX, y - 0.82, frontZ - side * 0.86, scene, { instanced: true });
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
      instanced: true,
    });
    box(2.62, 0.1, 0.13, trim, x + pane * 2.15, 0.65, frontZ - side * 0.28, scene, { instanced: true });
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
const crossStreetX = [-180, -110, -15, 100, 180];
for (let x = -216; x <= 216; x += 18) {
  if (x > 31 && x < 70) continue;
  if (crossStreetX.some((streetX) => Math.abs(x - streetX) < 10)) continue;
  for (const side of [-1, 1]) addBuilding(x, side, buildingIndex++);
}

for (const streetX of crossStreetX) {
  box(11, 0.15, 284, 0x3b3d3d, streetX, 0.025, 0, scene, {
    receiveShadow: true,
    map: asphaltMap,
  });
  for (const side of [-1, 1]) {
    box(0.45, 0.2, 284, 0x8d8b80, streetX + side * 5.7, 0.08, 0, scene);
    box(3.7, 0.12, 284, 0xbdb6a5, streetX + side * 8.2, 0.12, 0, scene, {
      receiveShadow: true,
    });
    for (let z = -130; z <= 130; z += 24) {
      box(0.14, 0.03, 2.2, 0xd8d8d1, streetX, 0.12, z, scene, { instanced: true });
    }
  }
  for (const lane of [-1, 1]) {
    addStreetLamp(streetX + lane * 7.2, -61);
    addStreetLamp(streetX + lane * 7.2, 61);
  }
}

for (const z of [-45, -85, 45, 85]) {
  box(474, 0.14, 9, 0x424342, 0, 0.02, z, scene, {
    receiveShadow: true,
    map: asphaltMap,
  });
  for (let x = -224; x <= 224; x += 18) {
    box(2.5, 0.025, 0.12, 0xe0dfd6, x, 0.11, z, scene, { instanced: true });
  }
}

for (const side of [-1, 1]) {
  for (const lane of [66, 106]) {
    for (let x = -208; x <= 208; x += 42) {
      const index = buildingIndex++;
      const width = 18 + (index % 3) * 2;
      const depth = 14 + (index % 2) * 3;
      const z = side * lane;
      const floors = 3 + (index % 3);
      const height = floors * 3.4 + 2;
      const facade = facadeColors[index % facadeColors.length];
      box(width, height, depth, facade, x, height / 2, z, scene, {
        castShadow: true,
        receiveShadow: true,
        map: plasterMap,
      });
      box(width + 0.6, 0.38, depth + 0.35, trimColors[index % trimColors.length],
        x, height - 0.3, z, scene);
      solidBuildings.push({ x, z, halfWidth: width / 2, halfDepth: depth / 2 });
      for (let floor = 1; floor < floors; floor++) {
        for (const column of [-1, 0, 1]) {
          box(1.7, 1.9, 0.13, 0x526a75, x + column * 5.1,
            floor * 3.4 + 1.3, z - side * (depth / 2 + 0.08), scene, {
              roughness: 0.34,
              metalness: 0.1,
              instanced: true,
            });
          box(0.12, 2.05, 0.18, trimColors[index % trimColors.length],
            x + column * 5.1 - 0.95, floor * 3.4 + 1.3,
            z - side * (depth / 2 + 0.12), scene, { instanced: true });
        }
      }
    }
  }
}

function makeGoldenGate(x, z) {
  const gate = new THREE.Group();
  gate.position.set(x, 0, z);
  const stone = 0xc3ad87;
  box(5.1, 12, 4.1, stone, -4.8, 6, 0, gate, { castShadow: true });
  box(5.1, 12, 4.1, stone, 4.8, 6, 0, gate, { castShadow: true });
  box(5.3, 4.4, 3.5, stone, 0, 9.8, 0, gate);
  box(4.8, 7.2, 3.6, 0x363a38, 0, 3.3, 0.15, gate);
  box(16.2, 0.8, 5.2, 0xd1bd95, 0, 12.4, 0, gate);
  for (const side of [-1, 1]) {
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(3.7, 4.5, 4),
      standardMaterial(0x52736a, { roughness: 0.72 })
    );
    roof.position.set(side * 4.8, 16.1, 0);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    gate.add(roof);
    box(1.5, 0.55, 0.18, 0xe4d0a3, side * 4.8, 8.4, 2.12, gate);
  }
  scene.add(gate);
  solidBuildings.push({ x, z, halfWidth: 8.5, halfDepth: 3.2 });
}

function makeSaintSophia(x, z) {
  const cathedral = new THREE.Group();
  cathedral.position.set(x, 0, z);
  box(16, 9.8, 13, 0xd1c19e, 0, 4.9, 0, cathedral, { castShadow: true });
  box(18, 0.62, 14.5, 0xe1d2b4, 0, 9.7, 0, cathedral);
  for (const side of [-1, 1]) {
    box(4.4, 7, 4.4, 0xc9b790, side * 6.2, 3.5, 0, cathedral, { castShadow: true });
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(2.7, 4.2, 16),
      standardMaterial(0x66806b)
    );
    roof.position.set(side * 6.2, 9, 0);
    roof.castShadow = true;
    cathedral.add(roof);
    sphere(0.37, 0xd1ad60, side * 6.2, 11.3, 0, cathedral);
    box(1.5, 2.7, 0.16, 0x41616a, side * 6.2, 4.2, 2.24, cathedral);
  }
  cylinder(1.2, 1.55, 1.1, 0xe0d2b4, 0, 10.2, 0, cathedral, 20);
  cylinder(1.4, 1.05, 0.8, 0xcdbb96, 0, 11.1, 0, cathedral, 20);
  const centralDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.65, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    standardMaterial(0x64836d)
  );
  centralDome.position.set(0, 11.5, 0);
  cathedral.add(centralDome);
  sphere(0.3, 0xd1ad60, 0, 13.15, 0, cathedral);
  scene.add(cathedral);
  solidBuildings.push({ x, z, halfWidth: 9, halfDepth: 7.5 });
}

makeGoldenGate(-145, -66);
makeSaintSophia(145, -66);
streetSign("ЗОЛОТІ ВОРОТА", "ІСТОРИЧНИЙ ЦЕНТР", -145, -71);
streetSign("СОФІЯ КИЇВСЬКА", "ІСТОРИЧНИЙ ЦЕНТР", 145, -71);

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

flushStaticInstances();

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

  const chassis = box(4.05, 0.72, 1.9, paint, 0, 0.83, 0, car, {
    roughness: 0.35,
    metalness: 0.16,
    castShadow: true,
  });
  const hood = box(1.18, 0.12, 1.65, paint, 1.28, 1.22, 0, car, {
    roughness: 0.38,
    castShadow: true,
  });
  const frontBumper = box(0.2, 0.22, 2.05, 0x363a3a, 2.12, 0.57, 0, car);
  const rearBumper = box(0.2, 0.22, 2.05, 0x363a3a, -2.12, 0.57, 0, car);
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
  const headlights = [
    box(0.18, 0.22, 0.055, 0xf4e8c5, 2.04, 0.94, -0.62, car, {
    emissive: 0xffe6a6,
    emissiveIntensity: 0.28,
    }),
    box(0.18, 0.22, 0.055, 0xf4e8c5, 2.04, 0.94, 0.62, car, {
    emissive: 0xffe6a6,
    emissiveIntensity: 0.28,
    }),
  ];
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

  const crackGeometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(1.035, 1.88, 0),
    new THREE.Vector3(1.04, 1.54, -0.2),
    new THREE.Vector3(1.04, 1.36, -0.48),
    new THREE.Vector3(1.04, 1.54, -0.2),
    new THREE.Vector3(1.04, 1.4, 0.08),
    new THREE.Vector3(1.04, 1.54, -0.2),
    new THREE.Vector3(1.04, 1.68, 0.38),
    new THREE.Vector3(1.04, 1.4, 0.08),
    new THREE.Vector3(1.04, 1.29, 0.42),
  ]);
  const crackedGlass = new THREE.LineSegments(
    crackGeometry,
    new THREE.LineBasicMaterial({ color: 0xdce5df, transparent: true, opacity: 0.8 })
  );
  crackedGlass.visible = false;
  car.add(crackedGlass);

  const smokeCanvas = document.createElement("canvas");
  smokeCanvas.width = 64;
  smokeCanvas.height = 64;
  const smokeContext = smokeCanvas.getContext("2d");
  const smokeGradient = smokeContext.createRadialGradient(32, 32, 2, 32, 32, 30);
  smokeGradient.addColorStop(0, "rgba(60, 58, 55, 0.55)");
  smokeGradient.addColorStop(1, "rgba(60, 58, 55, 0)");
  smokeContext.fillStyle = smokeGradient;
  smokeContext.fillRect(0, 0, 64, 64);
  const smokeTexture = new THREE.CanvasTexture(smokeCanvas);
  const smoke = new THREE.Sprite(new THREE.SpriteMaterial({
    map: smokeTexture,
    transparent: true,
    depthWrite: false,
  }));
  smoke.position.set(1.05, 2.35, 0);
  smoke.scale.set(0, 0, 1);
  car.add(smoke);

  car.position.set(x, 0, z);
  car.rotation.y = rotation;
  car.userData.velocity = new THREE.Vector3();
  car.userData.wheels = wheels;
  car.userData.driver = driver;
  car.userData.chassis = chassis;
  car.userData.hood = hood;
  car.userData.frontBumper = frontBumper;
  car.userData.rearBumper = rearBumper;
  car.userData.headlights = headlights;
  car.userData.crackedGlass = crackedGlass;
  car.userData.smoke = smoke;
  car.userData.damage = 0;
  car.userData.collisionCooldown = 0;
  scene.add(car);
  return car;
}

const cars = [
  makeCar(-2, -5.4, 0x2c6390),
  makeCar(12, 3.4, 0xc8c9c5, Math.PI),
  makeCar(25, -5.4, 0x8c3732),
  makeCar(75, 3.5, 0xd5aa38, Math.PI),
];
let activeCar = null;

const district = document.querySelector("#district");
const status = document.querySelector("#status");
const speedometer = document.querySelector("#speedometer");
const damageMeter = document.querySelector("#damage-meter");
const damageValue = document.querySelector("#damage-value");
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
  damageMeter.hidden = false;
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
  damageMeter.hidden = true;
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
const forwardVector = new THREE.Vector3();
const lateralVector = new THREE.Vector3();
const collisionNormal = new THREE.Vector3();

function applyImpact(car, normal, impactSpeed) {
  if (impactSpeed < 2.8 || car.userData.collisionCooldown > 0) return;
  const forward = new THREE.Vector3(Math.cos(car.rotation.y), 0, -Math.sin(car.rotation.y));
  const hitSide = normal.dot(forward);
  const damage = THREE.MathUtils.clamp((impactSpeed - 2.3) * 2.3, 4, 35);
  car.userData.damage = Math.min(100, car.userData.damage + damage);
  car.userData.collisionCooldown = 0.42;

  if (hitSide < -0.35) {
    car.userData.frontBumper.position.x = Math.max(1.55, car.userData.frontBumper.position.x - damage * 0.013);
    car.userData.hood.position.y = Math.min(1.42, car.userData.hood.position.y + damage * 0.003);
    car.userData.hood.rotation.z -= damage * 0.0018;
  } else if (hitSide > 0.35) {
    car.userData.rearBumper.position.x = Math.min(-1.55, car.userData.rearBumper.position.x + damage * 0.013);
  } else {
    car.userData.chassis.rotation.y += (Math.random() - 0.5) * damage * 0.001;
  }

  car.userData.chassis.scale.x = 1 - car.userData.damage * 0.00125;
  car.userData.crackedGlass.visible = car.userData.damage >= 24;
  car.userData.smoke.scale.setScalar(car.userData.damage >= 58 ? 2.2 : 0);
}

function resolveCollisions(car, previousPosition) {
  const velocity = car.userData.velocity;
  const forwardExtent = Math.abs(Math.cos(car.rotation.y)) * 2.15
    + Math.abs(Math.sin(car.rotation.y)) * 1.15;
  const sideExtent = Math.abs(Math.sin(car.rotation.y)) * 2.15
    + Math.abs(Math.cos(car.rotation.y)) * 1.15;
  let collided = false;

  for (const building of solidBuildings) {
    const penetrationX = building.halfWidth + forwardExtent
      - Math.abs(car.position.x - building.x);
    const penetrationZ = building.halfDepth + sideExtent
      - Math.abs(car.position.z - building.z);
    if (penetrationX <= 0 || penetrationZ <= 0) continue;
    collided = true;
    if (penetrationX < penetrationZ) {
      const direction = Math.sign(car.position.x - building.x) || Math.sign(previousPosition.x - building.x) || 1;
      car.position.x = building.x + direction * (building.halfWidth + forwardExtent);
      collisionNormal.set(direction, 0, 0);
    } else {
      const direction = Math.sign(car.position.z - building.z) || Math.sign(previousPosition.z - building.z) || 1;
      car.position.z = building.z + direction * (building.halfDepth + sideExtent);
      collisionNormal.set(0, 0, direction);
    }
    const impactSpeed = Math.max(0, -velocity.dot(collisionNormal));
    applyImpact(car, collisionNormal, impactSpeed);
    const intoSurface = velocity.dot(collisionNormal);
    if (intoSurface < 0) velocity.addScaledVector(collisionNormal, -intoSurface * 1.3);
    velocity.multiplyScalar(0.48);
  }

  for (const tree of solidTrees) {
    collisionNormal.set(car.position.x - tree.x, 0, car.position.z - tree.z);
    const distance = Math.hypot(collisionNormal.x, collisionNormal.z);
    const minimumDistance = tree.radius + 1.55;
    if (distance >= minimumDistance) continue;
    collided = true;
    if (distance < 0.001) collisionNormal.set(1, 0, 0);
    else collisionNormal.multiplyScalar(1 / distance);
    car.position.x = tree.x + collisionNormal.x * minimumDistance;
    car.position.z = tree.z + collisionNormal.z * minimumDistance;
    const impactSpeed = Math.max(0, -velocity.dot(collisionNormal));
    applyImpact(car, collisionNormal, impactSpeed);
    const intoTree = velocity.dot(collisionNormal);
    if (intoTree < 0) velocity.addScaledVector(collisionNormal, -intoTree * 1.3);
    velocity.multiplyScalar(0.55);
  }

  for (const other of cars) {
    if (other === car) continue;
    collisionNormal.set(car.position.x - other.position.x, 0, car.position.z - other.position.z);
    const distance = Math.hypot(collisionNormal.x, collisionNormal.z);
    const minimumDistance = 3.15;
    if (distance >= minimumDistance) continue;
    collided = true;
    if (distance < 0.001) collisionNormal.set(1, 0, 0);
    else collisionNormal.multiplyScalar(1 / distance);
    car.position.x = other.position.x + collisionNormal.x * minimumDistance;
    car.position.z = other.position.z + collisionNormal.z * minimumDistance;
    const impactSpeed = Math.max(0, -velocity.dot(collisionNormal));
    applyImpact(car, collisionNormal, impactSpeed);
    const intoCar = velocity.dot(collisionNormal);
    if (intoCar < 0) velocity.addScaledVector(collisionNormal, -intoCar * 1.45);
    velocity.multiplyScalar(0.35);
  }

  const boundX = 228;
  const boundZ = 138;
  if (Math.abs(car.position.x) > boundX || Math.abs(car.position.z) > boundZ) {
    collided = true;
    collisionNormal.set(
      Math.abs(car.position.x) > boundX ? -Math.sign(car.position.x) : 0,
      0,
      Math.abs(car.position.z) > boundZ ? -Math.sign(car.position.z) : 0,
    ).normalize();
    car.position.x = THREE.MathUtils.clamp(car.position.x, -boundX, boundX);
    car.position.z = THREE.MathUtils.clamp(car.position.z, -boundZ, boundZ);
    const impactSpeed = Math.max(0, -velocity.dot(collisionNormal));
    applyImpact(car, collisionNormal, impactSpeed);
    velocity.multiplyScalar(0.3);
  }
  return collided;
}

function updateCars(delta) {
  for (const car of cars) {
    car.userData.collisionCooldown = Math.max(0, car.userData.collisionCooldown - delta);
    const damage = car.userData.damage;
    car.userData.crackedGlass.visible = damage >= 24;
    car.userData.smoke.scale.setScalar(damage >= 58 ? 1.4 + Math.sin(clock.elapsedTime * 5) * 0.22 : 0);
    car.userData.smoke.position.y = 2.35 + Math.sin(clock.elapsedTime * 3 + car.position.x) * 0.18;
    if (car !== activeCar) continue;
  }
  if (!activeCar) return;

  const car = activeCar;
  const velocity = car.userData.velocity;
  forwardVector.set(Math.cos(car.rotation.y), 0, -Math.sin(car.rotation.y));
  lateralVector.set(Math.sin(car.rotation.y), 0, Math.cos(car.rotation.y));
  let forwardSpeed = velocity.dot(forwardVector);
  const throttle = keys.KeyW ? 1 : 0;
  const reverse = keys.KeyS ? 1 : 0;
  const handbrake = keys.Space;
  const acceleration = 14.5 * (1 - car.userData.damage * 0.0035);

  if (throttle) {
    velocity.addScaledVector(forwardVector, (forwardSpeed < -0.6 ? 23 : acceleration) * delta);
  }
  if (reverse) {
    velocity.addScaledVector(forwardVector, (forwardSpeed > 0.8 ? -26 : -9.5) * delta);
  }
  if ((keys.ShiftLeft || keys.ShiftRight) && (throttle || reverse)) {
    velocity.addScaledVector(forwardVector, Math.sign(throttle - reverse) * 5 * delta);
  }

  const drag = Math.exp(-(handbrake ? 0.72 : 0.16) * delta);
  velocity.multiplyScalar(drag);
  forwardSpeed = velocity.dot(forwardVector);
  const steering = (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);
  if (Math.abs(forwardSpeed) > 0.45) {
    const speedFactor = THREE.MathUtils.clamp(Math.abs(forwardSpeed) / 7, 0.12, 1);
    car.rotation.y += steering * delta * (handbrake ? 1.65 : 1.12)
      * speedFactor * Math.sign(forwardSpeed);
  }
  forwardVector.set(Math.cos(car.rotation.y), 0, -Math.sin(car.rotation.y));
  lateralVector.set(Math.sin(car.rotation.y), 0, Math.cos(car.rotation.y));
  const lateral = velocity.dot(lateralVector);
  const grip = handbrake ? 0.9 : 5.8;
  velocity.addScaledVector(lateralVector, -lateral * (1 - Math.exp(-grip * delta)));
  const maximumSpeed = keys.ShiftLeft || keys.ShiftRight ? 34 : 29;
  const updatedLongitudinal = velocity.dot(forwardVector);
  if (updatedLongitudinal > maximumSpeed) velocity.addScaledVector(forwardVector, maximumSpeed - updatedLongitudinal);
  if (updatedLongitudinal < -9) velocity.addScaledVector(forwardVector, -9 - updatedLongitudinal);

  const previousPosition = car.position.clone();
  car.position.addScaledVector(velocity, delta);
  const collided = resolveCollisions(car, previousPosition);
  if (collided && handbrake) car.rotation.y += steering * delta * 0.7;

  forwardSpeed = velocity.dot(forwardVector);
  for (const wheel of car.userData.wheels) wheel.rotation.y += forwardSpeed * delta * 1.7;
  yaw = car.rotation.y - Math.PI / 2;
  speedometer.textContent = `${Math.round(velocity.length() * 3.6)} км/ч`;
  const condition = Math.max(0, 100 - car.userData.damage);
  damageValue.textContent = `${Math.round(condition)}%`;
  damageValue.style.color = condition > 65 ? "#9de0a1" : condition > 30 ? "#f2c46e" : "#ff7770";
  if (car.userData.damage >= 100) {
    car.userData.velocity.multiplyScalar(0.92);
  }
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
  player.position.x = THREE.MathUtils.clamp(player.position.x, -228, 228);
  player.position.z = THREE.MathUtils.clamp(player.position.z, -138, 138);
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
  if (position.z < -58 && position.x < -112) {
    district.textContent = "Золоті ворота · Київ";
  } else if (position.z < -58 && position.x > 110) {
    district.textContent = "Софія Київська · Київ";
  } else if (position.z < -42) {
    district.textContent = "Поділ · Київ";
  } else if (position.z > 88) {
    district.textContent = "Печерськ · Київ";
  } else if (position.x > 39) {
    district.textContent = "Майдан Незалежності · Київ";
  } else if (position.x < -68) {
    district.textContent = "Бессарабка · Київ";
  } else {
    district.textContent = "Хрещатик · Київ";
  }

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
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowPowerDevice ? 0.7 : 1.75));
  renderer.setSize(innerWidth, innerHeight);
});
