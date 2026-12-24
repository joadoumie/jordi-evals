import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import world from '../dist/world.glb';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0x222244, 3));
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
let angle = 0;
addEventListener('keydown', (e) => (angle = Number(e.key) || angle));
new GLTFLoader().parse(world.buffer.slice(world.byteOffset, world.byteOffset + world.byteLength), '', (g) => scene.add(g.scene));
renderer.setAnimationLoop(() => {
  camera.position.set(Math.sin(angle) * 18, 7, Math.cos(angle) * 18);
  camera.lookAt(0, 5, 0);
  renderer.render(scene, camera);
});
