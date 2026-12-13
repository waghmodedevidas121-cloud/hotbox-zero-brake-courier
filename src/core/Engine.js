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
    }
  });
}

// Radiometric ASC Contrast Ratios + Kelvin Color-Temperature Separation
const TIME_PRESETS = [
  {
    name: 'Sunset',
    hdr: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/venice_sunset_1k.hdr',
    skyTop: '#2b3a67',
    skyHorizon: '#f4a261',
    skyBottom: '#6d4c41',
    fog: '#df9e73',
    fogDensity: 0.0042,
    hemiSky: '#ffcba4',
    hemiGround: '#3d3430',
    hemiInt: 0.62,
    sunColor: '#ffad60',
    sunInt: 3.1,
    sunOffset: [58, 26, 36],
    envInt: 0.68,
    exposure: 1.08,
    bloom: 0.38,
    isNight: false,
  },
  {
    name: 'Night',
    hdr: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/moonless_golf_1k.hdr',
    skyTop: '#050914',
    skyHorizon: '#14213d',
    skyBottom: '#070b14',
    fog: '#0d1629',
    fogDensity: 0.0058,
    hemiSky: '#43619c',
    hemiGround: '#0c101c',
    hemiInt: 0.34,
    sunColor: '#8ab4f8',
    sunInt: 0.92,
    sunOffset: [-34, 48, -28],
    envInt: 0.32,
    exposure: 1.15,
    bloom: 0.56,
    isNight: true,
  },
  {
    name: 'Day',
    hdr: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr',
    skyTop: '#3b82c4',
    skyHorizon: '#cfe6fa',
    skyBottom: '#7c9678',
    fog: '#c4def4',
    fogDensity: 0.0032,
    hemiSky: '#d9eeff',
    hemiGround: '#546b50',
    hemiInt: 0.78,
    sunColor: '#fff4dc',
    sunInt: 2.75,
    sunOffset: [38, 62, 28],
    envInt: 0.82,
    exposure: 1.02,
    bloom: 0.24,
    isNight: false,
  },
];

export class GameEngine {
  constructor() {
    THREE.ColorManagement.enabled = true;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    document.body.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.35, 340);
    this.camera.filmGauge = 36;
    this.camera.position.set(0, 5.5, -45);

    const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.38, 0.42, 1.08
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.rgbeLoader = new RGBELoader();
    this.hdrCache = new Map();

    this.camMode = 0;
    this.timeIdx = 0;
    this.shakeAmp = 0;
    this.camLag = 0;
    this.camBank = 0;
    this.camLeadX = 0;
    this.shadowFrustumHalf = 52;
    this.shadowMapSize = 2048;

    this._camTarget = new THREE.Vector3();
    this._camGoal = new THREE.Vector3();
    this._projVec = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._upVec = new THREE.Vector3(0, 1, 0);

    this._setupSkyDome();
    this._setupBaseLights();
    this.applyTimeOfDay(0);
    window.addEventListener('resize', () => this.onResize());
  }

  _setupSkyDome() {
    this.skyUniforms = {
      uTop:     { value: new THREE.Color('#2b3a67') },
      uHorizon: { value: new THREE.Color('#f4a261') },
      uBottom:  { value: new THREE.Color('#6d4c41') },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uBottom;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = h >= 0.0
            ? mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.58))
            : mix(uHorizon, uBottom, clamp(-h * 3.0, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(290, 24, 16), skyMat);
    this.scene.add(this.skyDome);
  }

  _setupBaseLights() {
    this.hemi = new THREE.HemisphereLight('#ffcba4', '#3d3430', 0.62);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight('#ffad60', 3.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.shadowMapSize, this.shadowMapSize);
    this.sun.shadow.camera.near = 5;
    this.sun.shadow.camera.far = 195;
    const d = this.shadowFrustumHalf;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
  }

  _applyProceduralEnv(topHex, horizonHex) {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(horizonHex);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 14, 10),
      new THREE.MeshBasicMaterial({ color: topHex, side: THREE.BackSide })
    );
    envScene.add(dome);
    const rt = this.pmrem.fromScene(envScene, 0.04);
    this.scene.environment = rt.texture;
  }

  applyTimeOfDay(idx) {
    this.timeIdx = idx % TIME_PRESETS.length;
    const p = TIME_PRESETS[this.timeIdx];
    this.currentPreset = p;

    this.skyUniforms.uTop.value.set(p.skyTop);
    this.skyUniforms.uHorizon.value.set(p.skyHorizon);
    this.skyUniforms.uBottom.value.set(p.skyBottom);

    this.scene.fog = new THREE.FogExp2(p.fog, p.fogDensity);
    this.hemi.color.set(p.hemiSky);
    this.hemi.groundColor.set(p.hemiGround);
    this.hemi.intensity = p.hemiInt;
    this.sun.color.set(p.sunColor);
    this.sun.intensity = p.sunInt;
    this.scene.environmentIntensity = p.envInt;
    this.renderer.toneMappingExposure = p.exposure;
    this.bloomPass.strength = p.bloom;

    if (this.hdrCache.has(p.hdr)) {
      this.scene.environment = this.hdrCache.get(p.hdr);
    } else {
      this._applyProceduralEnv(p.skyTop, p.skyHorizon);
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

  updateCamera(chassisVisual, dt, turboActive, speedKmh, steerInput = 0, isDrifting = false) {
    this._q.copy(chassisVisual.quaternion);

    const targetLag = turboActive ? 1.35 : Math.min(0.7, speedKmh * 0.008);
    this.camLag = THREE.MathUtils.damp(this.camLag, targetLag, 5.5, dt);

    const targetLead = steerInput * (isDrifting ? 1.45 : 0.85);
    this.camLeadX = THREE.MathUtils.damp(this.camLeadX, targetLead, 6.0, dt);
    const targetBank = -steerInput * (isDrifting ? 0.052 : 0.024);
    this.camBank = THREE.MathUtils.damp(this.camBank, targetBank, 7.0, dt);

    if (this.camMode === 0) {
      this._camGoal.set(-this.camLeadX * 0.45, 3.85, -8.1 - this.camLag).applyQuaternion(this._q).add(chassisVisual.position);
      this._camTarget.set(this.camLeadX, 1.05, 3.2).applyQuaternion(this._q).add(chassisVisual.position);
    } else if (this.camMode === 1) {
      this._camGoal.set(0, 3.0, -4.5).applyQuaternion(this._q).add(chassisVisual.position);
      this._camTarget.set(0, 0.52, -1.1).applyQuaternion(this._q).add(chassisVisual.position);
    } else {
      this._camGoal.set(0, 1.55, 0.65).applyQuaternion(this._q).add(chassisVisual.position);
      this._camTarget.set(this.camLeadX * 0.5, 1.18, 12.0).applyQuaternion(this._q).add(chassisVisual.position);
    }

    const followLambda = this.camMode === 2 ? 22 : 9.2;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this._camGoal.x, followLambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this._camGoal.y, followLambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this._camGoal.z, followLambda, dt);

    if (this.shakeAmp > 0.004) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmp;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmp * 0.72;
      this.shakeAmp *= Math.exp(-8.5 * dt);
    } else {
      this.shakeAmp = 0;
    }

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const baseFov = aspect < 1.1 ? 66 : 56;
    const targetFov = baseFov + Math.min(7.5, speedKmh * 0.075) + (turboActive ? 8.5 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7.0, dt);
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this._camTarget);
    if (this.camMode === 0 && Math.abs(this.camBank) > 0.001) {
      this.camera.rotateZ(this.camBank);
    }

    this.skyDome.position.copy(this.camera.position);

    const texelSize = (this.shadowFrustumHalf * 2) / this.shadowMapSize;
    const snapX = Math.round(chassisVisual.position.x / texelSize) * texelSize;
    const snapZ = Math.round(chassisVisual.position.z / texelSize) * texelSize;
    const off = this.currentPreset.sunOffset;
    this.sun.target.position.set(snapX, 0, snapZ);
    this.sun.position.set(snapX + off[0], off[1], snapZ + off[2]);
  }

  projectToScreen(worldPos) {
    this._projVec.copy(worldPos).project(this.camera);
    return {
      x: (this._projVec.x * 0.5 + 0.5) * window.innerWidth,
      y: (-this._projVec.y * 0.5 + 0.5) * window.innerHeight,
      visible: this._projVec.z < 1,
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
