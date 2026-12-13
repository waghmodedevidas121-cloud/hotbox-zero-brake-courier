import * as THREE from 'three';

export function enableShadows(root) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.material) {
        obj.material.envMapIntensity = 0.65;
      }
    }
  });
}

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
    this.scene.background = new THREE.Color('#c8dff5');
    this.scene.fog = new THREE.Fog('#c8dff5', 75, 220);

    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.15, 320);
    this.camera.position.set(0, 5.5, -45);

    this.camMode = 0;
    this._camTarget = new THREE.Vector3();
    this._camGoal = new THREE.Vector3();
    this._q = new THREE.Quaternion();

    this._setupLighting();
    window.addEventListener('resize', () => this.onResize());
  }

  _setupLighting() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#b9d7f5');
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 16, 12),
      new THREE.MeshBasicMaterial({ color: '#eef6ff', side: THREE.BackSide })
    );
    envScene.add(dome);
    this.scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight('#d9eeff', '#5d7358', 0.85);
    this.scene.add(hemi);

    this.sun = new THREE.DirectionalLight('#fff5e0', 2.4);
    this.sun.position.set(36, 62, 28);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 5;
    this.sun.shadow.camera.far = 170;
    const d = 48;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
  }

  cycleCamera() {
    this.camMode = (this.camMode + 1) % 3;
    return ['Chase', 'Cargo Bed', 'Hood'][this.camMode];
  }

  updateCamera(chassisVisual, dt) {
    this._q.copy(chassisVisual.quaternion);
    if (this.camMode === 0) {
      this._camGoal.set(0, 4.1, -8.2).applyQuaternion(this._q).add(chassisVisual.position);
      this._camTarget.set(0, 1.0, 2.5).applyQuaternion(this._q).add(chassisVisual.position);
    } else if (this.camMode === 1) {
      this._camGoal.set(0, 3.1, -4.6).applyQuaternion(this._q).add(chassisVisual.position);
      this._camTarget.set(0, 0.5, -1.1).applyQuaternion(this._q).add(chassisVisual.position);
    } else {
      this._camGoal.set(0, 1.55, 0.65).applyQuaternion(this._q).add(chassisVisual.position);
      this._camTarget.set(0, 1.2, 12.0).applyQuaternion(this._q).add(chassisVisual.position);
    }
    const lerpAlpha = 1 - Math.exp(-9.5 * dt);
    this.camera.position.lerp(this._camGoal, lerpAlpha);
    this.camera.lookAt(this._camTarget);

    this.sun.position.set(chassisVisual.position.x + 32, 58, chassisVisual.position.z + 24);
    this.sun.target.position.copy(chassisVisual.position);
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
