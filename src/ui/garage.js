// Pictures for the garage cards, drawn from the real models the first time they are wanted.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildCar, VEHICLES } from '../look/carModel.js';

const cache = new Map();
// each ride from its most telling side
const ANGLE = { coupe: [0.78, 0.42, 0.66], sedan: [0.8, 0.34, 0.6], pickup: [0.66, 0.3, -0.75], suv: [0.66, 0.34, -0.75], scooter: [0.95, 0.3, 0.45] };

export function vehiclePictures(paintHex) {
  if (cache.has(paintHex)) return cache.get(paintHex);
  const out = {};
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return out;   // no spare graphics context: the cards still have names
  }
  renderer.setPixelRatio(1);
  renderer.setSize(360, 270, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  const scene = new THREE.Scene();
  scene.environment = env.texture;
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-4, 7, 5);
  scene.add(sun, new THREE.HemisphereLight(0xdfe8ff, 0x3a3440, 0.7));
  const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.1, 60);
  for (const { id } of VEHICLES) {
    const car = buildCar(paintHex, { kind: id });
    car.animate({ dt: 0.016, speed: 0, steer: -0.5, roll: 0, pitch: 0, squash: 0, fins: false, braking: false });
    // lamps at full game brightness turn orange without the game's bloom
    car.mats.tail.emissiveIntensity = 0.9;
    car.mats.head.emissiveIntensity = 1;
    scene.add(car.group);
    // fitted to the ride
    const size = new THREE.Box3().setFromObject(car.body).union(new THREE.Box3().setFromObject(car.wheels[0].steer));
    const centre = size.getCenter(new THREE.Vector3()), radius = size.getSize(new THREE.Vector3()).length() / 2;
    camera.position.set(...ANGLE[id]).normalize().multiplyScalar(radius * 3.4).add(centre);
    camera.lookAt(centre);
    renderer.render(scene, camera);
    out[id] = renderer.domElement.toDataURL('image/png');
    scene.remove(car.group);
    car.dispose();
  }
  env.dispose();
  pmrem.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  cache.set(paintHex, out);
  return out;
}
