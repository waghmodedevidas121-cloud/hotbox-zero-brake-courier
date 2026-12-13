import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function enableShadows(root) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.material) {
        obj.material.envMapIntensity = 0.72;
      }
    }
  });
}

const TIME_PRESETS = [
  {
    name: 'Sunset',
    hdr: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/venice_sunset_1k.hdr',
    bg: '#f2b885',
    fog: '#e5a97b',
    hemiSky: '#ffd9b3',
    hemiGround: '#4a433d',
    hemiInt: 0.78,
    sunColor: '#ffb870',
    sunInt: 2.8,
    sunOffset: [58, 28, 36],
    exposure: 1.05,
    bloom: 0.34,
    isNight: false,
  },
  {
    name: 'Night',
    hdr: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/moonless_golf_1k.hdr',
    bg: '#0c1428',
    fog: '#0f1932',
    hemiSky: '#3b5998',
    hemiGround: '#111827',
    hemiInt: 0.55,
    sunColor: '#8ab4f8',
    sunInt: 0.85,
    sunOffset: [-34, 48, -28],
    exposure: 1.12,
    bloom: 0.52,
    isNight: true,
  },
  {
    name: 'Day',
    hdr: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr',
    bg: '#b9daf6',
    fog: '#c6e1f7',
    hemiSky: '#d9eeff',
    hemiGround: '#5d7358',
    hemiInt: 0.90,
    sunColor: '#fff5e0',
    sunInt: 2.5,
    sunOffset: [36, 62, 28],
    exposure: 1.02,
    bloom: 0.22,
    isNight: false,
  },
];

export class GameEngine {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.AgX;
    this.renderer.toneMappingExposure = 1.05;
    document.body.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.15, 340);
    this.camera.position.set(0, 5.5, -45);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.34, 0.45, 0.86
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.rgbeLoader = new RGBELoader();
    this.hdrCache = new Map();

    this.camMode = 0;
    this.timeIdx = 0;
    this.shakeAmp = 0;
    this._camTarget = new THREE.Vector3();
    this._camGoal = new THREE.Vector3();
    this._q = new THREE.Quaternion();

    this._setupBaseLights();
    this.applyTimeOfDay(0);
    window.addEventListener('resize', () => this.onResize());
  }

  _setupBaseLights() {
    this.hemi = new THREE.HemisphereLight('#ffd9b3', '#4a433d', 0.8);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight('#ffb870', 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 5;
    this.sun.shadow.camera.far = 190;
    const d = 54;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
  }

  _applyProceduralEnv(bgHex) {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(bgHex);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 14, 10),
      new THREE.MeshBasicMaterial({ color: bgHex, side: THREE.BackSide })
    );
    envScene.add(dome);
    const rt = this.pmrem.fromScene(envScene, 0.04);
    this.scene.environment = rt.texture;
  }

  applyTimeOfDay(idx) {
    this.timeIdx = idx % TIME_PRESETS.length;
    const p = TIME_PRESETS[this.timeIdx];
    this.currentPreset = p;

    this.scene.background = new THREE.Color(p.bg);
    this.scene.fog = new THREE.Fog(p.fog, 68, 210);
    this.hemi.color.set(p.hemiSky);
    this.hemi.groundColor.set(p.hemiGround);
    this.hemi.intensity = p.hemiInt;
    this.sun.color.set(p.sunColor);
    this.sun.intensity = p.sunInt;
    this.renderer.toneMappingExposure = p.exposure;
    this.bloomPass.strength = p.bloom;

    if (this.hdrCache.has(p.hdr)) {
      const tex = this.hdrCache.get(p.hdr);
      this.scene.environment = tex;
      this.scene.background = tex;
      this.scene.backgroundBlurriness = 0.08;
    } else {
      this._applyProceduralEnv(p.bg);
      const targetIdx = this.timeIdx;
      this.rgbeLoader.load(
        p.hdr,
        (hdrTex) => {
          hdrTex.mapping = THREE.EquirectangularReflectionMapping;
          const envRT = this.pmrem.fromEquirectangular(hdrTex);
          hdrTex.dispose();
          this.hdrCache.set(p.hdr, envRT.texture);
          if (this.timeIdx === targetIdx) {
            this.scene.environment = envRT.texture;
            this.scene.background = envRT.texture;
            this.scene.backgroundBlurriness = 0.08;
          }
        },
        undefined,
        () => {}
      );
    }
    return p;
  }

  cycleTimeOfDay() {
    return this.applyTimeOfDay((this.timeIdx + 1) % TIME_PRESETS.length);
  }

  cycleCamera() {
    this.camMode = (this.camMode + 1) % 3;
    return ['Chase', 'Cargo Bed', 'Hood'][this.camMode];
  }

  addShake(amount) {
    this.shakeAmp = Math.min(0.45, Math.max(this.shakeAmp, amount));
  }

  updateCamera(chassisVisual, dt, turboActive, speedKmh) {
    this._q.copy(chassisVisual.quaternion);
    if (this.camMode === 0) {
      this._camGoal.set(0, 4.1, -8.4).applyQuaternion(this._q).add(chassisVisual.position);
      this._camTarget.set(0, 1.0, 2.8).applyQuaternion(this._q).add(chassisVisual.position);
    } else if (this.camMode === 1) {
      this._camGoal.set(0, 3.1, -4.6).applyQuaternion(this._q).add(chassisVisual.position);
      this._camTarget.set(0, 0.5, -1.1).applyQuaternion(this._q).add(chassisVisual.position);
    } else {
      this._camGoal.set(0, 1.55, 0.65).applyQuaternion(this._q).add(chassisVisual.position);
      this._camTarget.set(0, 1.2, 12.0).applyQuaternion(this._q).add(chassisVisual.position);
    }

    const lerpAlpha = 1 - Math.exp(-9.5 * dt);
    this.camera.position.lerp(this._camGoal, lerpAlpha);

    if (this.shakeAmp > 0.004) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmp;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmp * 0.7;
      this.shakeAmp *= Math.exp(-8.5 * dt);
    } else {
      this.shakeAmp = 0;
    }

    const targetFov = 58 + Math.min(8, speedKmh * 0.08) + (turboActive ? 8.5 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 7);
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this._camTarget);

    const off = this.currentPreset.sunOffset;
    this.sun.position.set(chassisVisual.position.x + off[0], off[1], chassisVisual.position.z + off[2]);
    this.sun.target.position.copy(chassisVisual.position);
  }

  projectToScreen(worldPos) {
    const v = worldPos.clone().project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
      visible: v.z < 1,
    };
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }

  render() {
    this.composer.render();
  }
}
