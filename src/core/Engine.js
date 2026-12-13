import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export function enableShadows(root) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

export function upgradeVehicleMaterials(root) {
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const upgraded = mats.map((m) => {
      if (!m || !m.isMeshStandardMaterial) return m;
      const c = m.color ? m.color.clone() : new THREE.Color('#ffffff');
      const hsl = { h: 0, s: 0, l: 0 };
      c.getHSL(hsl);

      const isDark = hsl.l < 0.14;
      const isWindow = hsl.s < 0.22 && hsl.l >= 0.14 && hsl.l < 0.42;
      const isWheel = obj.name.toLowerCase().includes('wheel') || obj.name.toLowerCase().includes('tire');

      return new THREE.MeshPhysicalMaterial({
        color: c,
        map: m.map || null,
        roughness: isWheel ? 0.72 : isWindow ? 0.08 : isDark ? 0.55 : 0.26,
        metalness: isWheel ? 0.12 : isWindow ? 0.85 : isDark ? 0.15 : 0.28,
        clearcoat: isWheel ? 0.0 : isDark ? 0.15 : 0.94,
        clearcoatRoughness: isWindow ? 0.05 : 0.14,
        envMapIntensity: isWindow ? 1.85 : isWheel ? 0.75 : 1.38,
      });
    });
    obj.material = Array.isArray(obj.material) ? upgraded : upgraded[0];
  });
}

export function upgradeBuildingMaterials(root) {
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (m && m.isMeshStandardMaterial) {
        m.roughness = Math.max(0.58, Math.min(0.92, m.roughness ?? 0.78));
        m.metalness = Math.min(0.18, m.metalness ?? 0.04);
        m.envMapIntensity = 0.85;
      }
    }
  });
}

let _contactShadowTex = null;
export function createContactShadowMesh(width = 2.4, length = 4.9) {
  if (!_contactShadowTex) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
    g.addColorStop(0, 'rgba(3, 6, 14, 0.78)');
    g.addColorStop(0.55, 'rgba(3, 6, 14, 0.42)');
    g.addColorStop(1, 'rgba(3, 6, 14, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    _contactShadowTex = new THREE.CanvasTexture(c);
  }
  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: _contactShadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  return new THREE.Mesh(geo, mat);
}

const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSpeedFx: { value: 0.0 },
    uTime: { value: 0.0 },
    uVignette: { value: 0.34 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uSpeedFx;
    uniform float uTime;
    uniform float uVignette;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      float ca = uSpeedFx * 0.0048 * smoothstep(0.18, 0.75, dist);
      vec2 dir = dist > 0.0001 ? centered / dist : vec2(0.0);
      float r = texture2D(tDiffuse, vUv + dir * ca).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * ca).b;
      vec3 col = vec3(r, g, b);

      col = mix(col, col * col * (3.0 - 2.0 * col), 0.14);
      col = mix(col, col * vec3(1.03, 1.01, 0.98), smoothstep(0.45, 1.0, dot(col, vec3(0.333))));

      float vig = smoothstep(0.86, 0.28, dist * (1.0 + uSpeedFx * 0.16));
      col *= mix(1.0 - uVignette, 1.0, vig);

      float grain = (hash(vUv * 512.0 + fract(uTime)) - 0.5) * 0.018;
      col += grain;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

const TIME_PRESETS = [
  {
    name: 'Sunset',
    hdr: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/venice_sunset_1k.hdr',
    skyTop: '#1d2d58',
    skyHorizon: '#f59e56',
    skyBottom: '#593b34',
    sunGlow: '#ffd180',
    fog: '#d88e64',
    fogDensity: 0.0040,
    hemiSky: '#ffd3ad',
    hemiGround: '#322926',
    hemiInt: 0.60,
    sunColor: '#ffaa55',
    sunInt: 3.35,
    sunOffset: [64, 24, 42],
    envInt: 0.78,
    exposure: 1.06,
    bloom: 0.42,
    isNight: false,
  },
  {
    name: 'Night',
    hdr: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/moonless_golf_1k.hdr',
    skyTop: '#040712',
    skyHorizon: '#132242',
    skyBottom: '#050810',
    sunGlow: '#7aa6ff',
    fog: '#0b1426',
    fogDensity: 0.0056,
    hemiSky: '#4463a3',
    hemiGround: '#0a0e1a',
    hemiInt: 0.34,
    sunColor: '#8ab4f8',
    sunInt: 0.98,
    sunOffset: [-34, 48, -28],
    envInt: 0.42,
    exposure: 1.16,
    bloom: 0.62,
    isNight: true,
  },
  {
    name: 'Day',
    hdr: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr',
    skyTop: '#266cc0',
    skyHorizon: '#d4ebff',
    skyBottom: '#6a8268',
    sunGlow: '#fff7e0',
    fog: '#c4def4',
    fogDensity: 0.0030,
    hemiSky: '#dff0ff',
    hemiGround: '#4a6048',
    hemiInt: 0.78,
    sunColor: '#fff4dc',
    sunInt: 2.95,
    sunOffset: [42, 64, 30],
    envInt: 0.88,
    exposure: 1.02,
    bloom: 0.26,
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
    this.renderer.toneMappingExposure = 1.06;
    document.body.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.35, 360);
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
      0.42, 0.46, 1.06
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.gradePass = new ShaderPass(CinematicGradeShader);
    this.composer.addPass(this.gradePass);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.rgbeLoader = new RGBELoader();
    this.hdrCache = new Map();

    this.camMode = 0;
    this.timeIdx = 0;
    this.shakeAmp = 0;
    this.camLag = 0;
    this.camBank = 0;
    this.camLeadX = 0;
    this.speedFx = 0;
    this.elapsed = 0;
    this.shadowFrustumHalf = 52;
    this.shadowMapSize = 2048;

    this._camTarget = new THREE.Vector3();
    this._camGoal = new THREE.Vector3();
    this._projVec = new THREE.Vector3();
    this._q = new THREE.Quaternion();

    this._setupSkyDome();
    this._setupBaseLights();
    this._setupAmbientMotes();
    this.applyTimeOfDay(0);
    window.addEventListener('resize', () => this.onResize());
  }

  _setupSkyDome() {
    this.skyUniforms = {
      uTop:     { value: new THREE.Color('#1d2d58') },
      uHorizon: { value: new THREE.Color('#f59e56') },
      uBottom:  { value: new THREE.Color('#593b34') },
      uSunGlow: { value: new THREE.Color('#ffd180') },
      uSunDir:  { value: new THREE.Vector3(0.7, 0.25, 0.5).normalize() },
      uTime:    { value: 0 },
      uNight:   { value: 0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uBottom;
        uniform vec3 uSunGlow;
        uniform vec3 uSunDir;
        uniform float uTime;
        uniform float uNight;
        varying vec3 vDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          vec3 dir = normalize(vDir);
          float h = dir.y;
          vec3 col = h >= 0.0
            ? mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.52))
            : mix(uHorizon, uBottom, clamp(-h * 3.2, 0.0, 1.0));

          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunGlow * pow(sunDot, 12.0) * (uNight > 0.5 ? 0.25 : 0.65);
          col += uSunGlow * smoothstep(0.9965, 0.9992, sunDot) * (uNight > 0.5 ? 0.8 : 2.2);

          if (h > 0.04) {
            vec2 cuv = dir.xz / (h + 0.18) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
            float n = noise(cuv) * 0.6 + noise(cuv * 2.3 + 4.1) * 0.4;
            float cloud = smoothstep(0.54, 0.82, n) * smoothstep(0.04, 0.22, h) * (1.0 - smoothstep(0.65, 0.95, h));
            vec3 cloudCol = mix(uHorizon * 1.15, uSunGlow, pow(sunDot, 3.0) * 0.6);
            col = mix(col, cloudCol, cloud * (uNight > 0.5 ? 0.16 : 0.44));
          }

          if (uNight > 0.5 && h > 0.12) {
            float st = hash(floor(dir.xz * 260.0));
            if (st > 0.994) col += vec3(0.75, 0.85, 1.0) * (h * 0.9);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(310, 28, 18), skyMat);
    this.scene.add(this.skyDome);
  }

  _setupAmbientMotes() {
    const count = 160;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3]     = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = 0.6 + Math.random() * 9.5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.moteMat = new THREE.PointsMaterial({
      color: '#ffd28a',
      size: 0.22,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.motes = new THREE.Points(geo, this.moteMat);
    this.scene.add(this.motes);
  }

  _setupBaseLights() {
    this.hemi = new THREE.HemisphereLight('#ffd3ad', '#322926', 0.60);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight('#ffaa55', 3.35);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.shadowMapSize, this.shadowMapSize);
    this.sun.shadow.camera.near = 5;
    this.sun.shadow.camera.far = 205;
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
    this.skyUniforms.uSunGlow.value.set(p.sunGlow);
    this.skyUniforms.uSunDir.value.set(...p.sunOffset).normalize();
    this.skyUniforms.uNight.value = p.isNight ? 1.0 : 0.0;

    if (this.moteMat) {
      this.moteMat.color.set(p.isNight ? '#38bdf8' : '#ffd28a');
      this.moteMat.opacity = p.isNight ? 0.34 : 0.42;
    }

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
    this.elapsed += dt;
    this.skyUniforms.uTime.value = this.elapsed;
    this.gradePass.uniforms.uTime.value = this.elapsed;

    const targetSpeedFx = turboActive ? 1.0 : Math.max(0, (speedKmh - 75) / 70);
    this.speedFx = THREE.MathUtils.damp(this.speedFx, targetSpeedFx, 6.5, dt);
    this.gradePass.uniforms.uSpeedFx.value = this.speedFx;

    this._q.copy(chassisVisual.quaternion);

    const targetLag = turboActive ? 1.45 : Math.min(0.75, speedKmh * 0.0085);
    this.camLag = THREE.MathUtils.damp(this.camLag, targetLag, 5.5, dt);

    const targetLead = steerInput * (isDrifting ? 1.55 : 0.90);
    this.camLeadX = THREE.MathUtils.damp(this.camLeadX, targetLead, 6.0, dt);
    const targetBank = -steerInput * (isDrifting ? 0.056 : 0.025);
    this.camBank = THREE.MathUtils.damp(this.camBank, targetBank, 7.0, dt);

    if (this.camMode === 0) {
      this._camGoal.set(-this.camLeadX * 0.45, 3.65, -7.85 - this.camLag).applyQuaternion(this._q).add(chassisVisual.position);
      this._camTarget.set(this.camLeadX, 1.05, 3.4).applyQuaternion(this._q).add(chassisVisual.position);
    } else if (this.camMode === 1) {
      this._camGoal.set(0, 3.0, -4.5).applyQuaternion(this._q).add(chassisVisual.position);
      this._camTarget.set(0, 0.52, -1.1).applyQuaternion(this._q).add(chassisVisual.position);
    } else {
      this._camGoal.set(0, 1.55, 0.65).applyQuaternion(this._q).add(chassisVisual.position);
      this._camTarget.set(this.camLeadX * 0.5, 1.18, 12.0).applyQuaternion(this._q).add(chassisVisual.position);
    }

    const followLambda = this.camMode === 2 ? 22 : 9.4;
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
    const targetFov = baseFov + Math.min(8.5, speedKmh * 0.08) + (turboActive ? 9.5 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7.0, dt);
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this._camTarget);
    if (this.camMode === 0 && Math.abs(this.camBank) > 0.001) {
      this.camera.rotateZ(this.camBank);
    }

    this.skyDome.position.copy(this.camera.position);
    if (this.motes) {
      this.motes.position.set(chassisVisual.position.x, Math.sin(this.elapsed * 0.7) * 0.35, chassisVisual.position.z);
    }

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
