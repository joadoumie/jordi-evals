import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import glb from './test.glb';

const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });
document.body.append(renderer.domElement);
new GLTFLoader().parse(
  glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength),
  '',
  ({ scene }) => {
    let textured = false;
    scene.traverse((o) => (textured ||= !!o.material?.map?.image));
    renderer.render(scene, new THREE.PerspectiveCamera());
    window.doctor = textured ? 'ok' : 'model loaded without its texture';
  },
  (e) => (window.doctor = `model did not load: ${e.message ?? e}`),
);
