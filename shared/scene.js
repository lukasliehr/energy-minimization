// Three-dimensional view: glass sphere, draggable points, inscribed polyhedron and
// force arrows. Coordinates are those of the papers, with the z-axis pointing up.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const Y_AXIS = new THREE.Vector3(0, 1, 0);
// What has to fit into the view, in units of the radius of the sphere: the sphere with
// its arrows, and below it the floor with the shadow.
const FIT_WIDTH = 1.3;
const FIT_ABOVE = 1.2;
const FIT_BELOW = 1.66;
// The floor is fixed with respect to the viewer, who looks down on it at a flat angle.
// Turning the view turns the sphere above it, like a ball that hovers over a table.
const FLOOR_DISTANCE = 1.3;
const FLOOR_ELEVATION = (15 * Math.PI) / 180;

// The colours of the groups of points and of the background come from CSS
// variables in style.css, for example --upper, --lower and --page.
const COLORS = {
  neutral: '#7d7c76',
  edge: '#6f6e68',
  face: '#6a7f9e',
  faceOpacity: 0.085,
  arrow: '#2b2b29',
  glassTint: '#8794a8',
  glassRim: '#5b6b84',
  glassAlpha: 0.045,
  rimAlpha: 0.5,
  specular: 0.55,
  shadow: '#141a2a',
  shadowOpacity: 0.42,
};

const sphereVertexShader = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vToCamera;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vToCamera = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const sphereFragmentShader = /* glsl */ `
  precision highp float;
  uniform vec3 uTint;
  uniform vec3 uRim;
  uniform float uGlassAlpha;
  uniform float uRimAlpha;
  uniform float uSpecular;
  uniform vec3 uLight;
  varying vec3 vNormalView;
  varying vec3 vToCamera;

  void main() {
    vec3 n = normalize(vNormalView);
    vec3 v = normalize(vToCamera);
    float fresnel = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.4);
    float highlight = uSpecular * pow(max(dot(n, normalize(uLight + v)), 0.0), 120.0);
    vec3 color = mix(mix(uTint, uRim, fresnel), vec3(1.0), highlight);
    gl_FragColor = vec4(color, min(1.0, uGlassAlpha + uRimAlpha * fresnel + highlight));
  }
`;

/** A colour whose components are sent to a shader unchanged, as display values. */
const displayColor = (hex) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);

export class SphereScene {
  /**
   * count: number of points. groupColors: the CSS variable with the colour of each group.
   * interactive = false gives a view that only turns by itself, as on the overview page.
   * inside = true is for points inside the ball, as in the picture of a three-sphere: a
   * point is then dragged parallel to the screen, and lines may be curved.
   * crossWeight makes the lines between points of different groups thinner.
   * antipodal = true is for lines through the centre: point i and point i + count / 2 are
   * the two ends of one line, and holding one of them marks both.
   * room says how far the view stands back: with 1 the sphere fills the view, as in the
   * figures of the overview, and with a larger number it is smaller by that factor.
   * The stylesheet can set both this and the height of the sphere in the view for a
   * layout, with the properties --room and --lift of the canvas: --lift: 0 puts the
   * sphere in the middle of the view, and 1, the default, above it, with room for the
   * shadow below.
   */
  constructor(canvas, {
    count, handlers = {}, groupColors = ['--upper', '--lower'], pointRadius = 0.055, interactive = true,
    inside = false, crossWeight = 1, antipodal = false, room = 1,
  }) {
    this.canvas = canvas;
    this.n = count;
    this.handlers = handlers;
    this.groupColors = groupColors;
    this.pointRadius = pointRadius;
    this.inside = inside;
    this.crossWeight = crossWeight;
    this.antipodal = antipodal;
    this.room = room;
    this.lift = 1;
    this.positions = new Float64Array(3 * this.n);
    // The size of each point as a factor. A point of the size 0 is not there.
    this.sizes = new Float64Array(this.n).fill(1);
    // Colours of the points and of the lines change by blending from one colouring to the next.
    const colors = (count) => Array.from({ length: count }, () => new THREE.Color());
    this.groupsFrom = new Array(this.n).fill(-1);
    this.groupsTo = new Array(this.n).fill(-1);
    this.pointFrom = colors(this.n);
    this.pointTo = colors(this.n);
    this.pairFrom = colors((this.n * (this.n - 1)) / 2);
    this.pairTo = colors((this.n * (this.n - 1)) / 2);
    // The thickness of the line of each pair, as a factor, blends in the same way.
    this.emphasisFrom = new Float64Array((this.n * (this.n - 1)) / 2).fill(1);
    this.emphasisTo = new Float64Array((this.n * (this.n - 1)) / 2).fill(1);
    this.blend = 1;
    this.dragIndex = -1;
    this.dragFar = false;
    this.hoverIndex = -1;
    this.zoom = 1;
    this.theme = { ...COLORS, background: '#ffffff', groups: ['#2a78d6', '#149a6b'] };

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xffffff, 1, 10);

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
    this.camera.up.set(0, 0, 1);
    const azimuth = (-62 * Math.PI) / 180, elevation = (20 * Math.PI) / 180;
    this.camera.position.set(
      Math.cos(elevation) * Math.cos(azimuth),
      Math.cos(elevation) * Math.sin(azimuth),
      Math.sin(elevation),
    ).multiplyScalar(6);
    this.scene.add(this.camera);

    this.hemisphere = new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 2.3);
    this.hemisphere.position.set(0, 0, 1);
    this.scene.add(this.hemisphere);
    this.keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
    this.keyLight.position.set(-2.2, 3.2, 4);
    this.camera.add(this.keyLight);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.autoRotateSpeed = interactive ? 0.55 : 1.4;
    this.controls.addEventListener('start', () => this.handlers.onInteract?.());

    this._buildSphere();
    this._buildPoints();
    this._buildEdges();
    this._buildFaces();
    this._buildArrows();
    this._buildFloor();
    if (interactive) this._bindPointer();
    else this.controls.enabled = false;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
  }

  // ---- construction -------------------------------------------------------

  _buildSphere() {
    this.sphereUniforms = {
      uTint: { value: new THREE.Color() },
      uRim: { value: new THREE.Color() },
      uGlassAlpha: { value: 0.05 },
      uRimAlpha: { value: 0.5 },
      uSpecular: { value: 0.5 },
      uLight: { value: new THREE.Vector3(-0.3, 0.42, 0.86).normalize() },
    };
    const material = new THREE.ShaderMaterial({
      uniforms: this.sphereUniforms,
      vertexShader: sphereVertexShader,
      fragmentShader: sphereFragmentShader,
      transparent: true,
      depthWrite: false,
    });
    this.sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), material);
    this.sphere.renderOrder = 3;
    this.scene.add(this.sphere);
  }

  _buildPoints() {
    const geometry = new THREE.SphereGeometry(this.pointRadius, 40, 28);
    this.outlineMaterial = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false });
    this.points = [];
    for (let i = 0; i < this.n; i++) {
      const material = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.05 });
      const mesh = new THREE.Mesh(geometry, material);
      const outline = new THREE.Mesh(geometry, this.outlineMaterial);
      outline.scale.setScalar(1.16);
      mesh.add(outline);
      mesh.userData.scale = 1;
      this.scene.add(mesh);
      this.points.push(mesh);
    }
  }

  _buildEdges() {
    const geometry = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
    // A straight line is one cylinder. A curved line consists of 32 short ones, and of
    // more where it runs near the boundary of the ball. There is room for 64 on average.
    this.edges = new THREE.InstancedMesh(geometry, material, ((this.n * (this.n - 1)) / 2) * (this.inside ? 64 : 1));
    this.edges.count = 0;
    this.edges.frustumCulled = false;
    this.scene.add(this.edges);
  }

  _buildFaces() {
    const geometry = new THREE.BufferGeometry();
    // A polyhedron with n vertices has at most 2n - 4 triangles.
    this.facePositions = new Float32Array((2 * this.n - 4) * 9);
    geometry.setAttribute('position', new THREE.BufferAttribute(this.facePositions, 3));
    geometry.setDrawRange(0, 0);
    // An even tint without lighting. The body of the polyhedron changes continuously with
    // the points, whereas shaded faces would flicker whenever its triangulation changes.
    const material = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.faces = new THREE.Mesh(geometry, material);
    this.faces.frustumCulled = false;
    this.faces.renderOrder = 1;
    this.scene.add(this.faces);
  }

  _buildArrows() {
    const shaft = new THREE.CylinderGeometry(0.0115, 0.0115, 1, 12).translate(0, 0.5, 0);
    const head = new THREE.ConeGeometry(0.036, 0.1, 20).translate(0, 0.05, 0);
    this.arrowMaterial = new THREE.MeshStandardMaterial({ roughness: 0.5 });
    this.arrows = [];
    for (let i = 0; i < this.n; i++) {
      const group = new THREE.Group();
      const shaftMesh = new THREE.Mesh(shaft, this.arrowMaterial);
      const headMesh = new THREE.Mesh(head, this.arrowMaterial);
      group.add(shaftMesh, headMesh);
      group.visible = false;
      group.userData = { shaftMesh, headMesh };
      this.scene.add(group);
      this.arrows.push(group);
    }
  }

  /** A soft shadow on the floor below the sphere. */
  _buildFloor() {
    const size = 256, half = size / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
    [[0, 1], [0.25, 0.8], [0.5, 0.42], [0.75, 0.12], [1, 0]].forEach(([stop, alpha]) => {
      gradient.addColorStop(stop, `rgba(255, 255, 255, ${alpha})`);
    });
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, fog: false });
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.floor.renderOrder = -1;
    this.scene.add(this.floor);
  }

  /** Keep the floor below the sphere as the viewer sees it. */
  _placeFloor() {
    this.camera.updateMatrixWorld();
    const e = this.camera.matrixWorld.elements;
    const right = new THREE.Vector3(e[0], e[1], e[2]);
    const up = new THREE.Vector3(e[4], e[5], e[6]);
    const back = new THREE.Vector3(e[8], e[9], e[10]);
    const normal = up.multiplyScalar(Math.cos(FLOOR_ELEVATION)).addScaledVector(back, Math.sin(FLOOR_ELEVATION));
    const forward = new THREE.Vector3().crossVectors(normal, right);
    this.floor.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, forward, normal));
    this.floor.position.copy(normal).multiplyScalar(-FLOOR_DISTANCE);
  }

  // ---- state setters ------------------------------------------------------

  /** Read the colours from the stylesheet and apply them to the scene. */
  applyColors() {
    const css = getComputedStyle(document.documentElement);
    const read = (variable, fallback) => css.getPropertyValue(variable).trim() || fallback;
    const theme = {
      ...COLORS,
      background: read('--page', '#ffffff'),
      groups: this.groupColors.map((variable) => read(variable, '#7d7c76')),
    };
    this.theme = theme;
    this.renderer.setClearColor(new THREE.Color(theme.background), 1);
    this.scene.fog.color.set(theme.background);
    this.outlineMaterial.color.set(theme.background);
    this.faces.material.color.set(theme.face);
    this.faces.material.opacity = theme.faceOpacity;
    this.arrowMaterial.color.set(theme.arrow);
    this.floor.material.color.set(theme.shadow);
    this.floor.material.opacity = theme.shadowOpacity;
    const u = this.sphereUniforms;
    u.uTint.value = displayColor(theme.glassTint);
    u.uRim.value = displayColor(theme.glassRim);
    u.uGlassAlpha.value = theme.glassAlpha;
    u.uRimAlpha.value = theme.rimAlpha;
    u.uSpecular.value = theme.specular;
    this._fillColors(this.groupsFrom, this.pointFrom, this.pairFrom, this.emphasisFrom);
    this._fillColors(this.groupsTo, this.pointTo, this.pairTo, this.emphasisTo);
    if (this.lastEdges) this.setEdges(this.lastEdges);
  }

  /** Colours of a colouring: a point has the colour of its group, a line inside one group too. */
  _fillColors(groups, points, pairs, emphasis) {
    let index = 0;
    for (let i = 0; i < this.n; i++) {
      points[i].set(groups[i] >= 0 ? this.theme.groups[groups[i]] : this.theme.neutral);
      for (let j = i + 1; j < this.n; j++) {
        const together = groups[i] === groups[j] && groups[i] >= 0;
        pairs[index].set(together ? this.theme.groups[groups[i]] : this.theme.edge);
        emphasis[index++] = together ? 1 : this.crossWeight;
      }
    }
  }

  /** Colour the points at once. groups[i] is the group of point i, or -1 for no structure. */
  setGroups(groups) {
    this.groupsFrom = groups.slice();
    this.groupsTo = groups.slice();
    this._fillColors(groups, this.pointFrom, this.pairFrom, this.emphasisFrom);
    this._fillColors(groups, this.pointTo, this.pairTo, this.emphasisTo);
    this.blend = 1;
  }

  /** Start a gradual change from the colours shown now to those of groups. Advance it with setGroupBlend. */
  startGroupTransition(groups) {
    for (let i = 0; i < this.n; i++) this.pointFrom[i].lerp(this.pointTo[i], this.blend);
    for (let k = 0; k < this.pairFrom.length; k++) {
      this.pairFrom[k].lerp(this.pairTo[k], this.blend);
      this.emphasisFrom[k] += (this.emphasisTo[k] - this.emphasisFrom[k]) * this.blend;
    }
    if (this.blend >= 0.5) this.groupsFrom = this.groupsTo;
    this.groupsTo = groups.slice();
    this._fillColors(groups, this.pointTo, this.pairTo, this.emphasisTo);
    this.blend = 0;
  }

  /** t = 0 shows the colours from before the transition, t = 1 the new ones. */
  setGroupBlend(t) {
    this.blend = Math.max(0, Math.min(1, t));
  }

  setPositions(Y) {
    this.positions.set(Y);
    for (let i = 0; i < this.n; i++) this.points[i].position.set(Y[3 * i], Y[3 * i + 1], Y[3 * i + 2]);
  }

  /** The size of each point as a factor between 0 and 1. A point of the size 0 is not drawn and cannot be held. */
  setSizes(sizes) {
    this.sizes.set(sizes);
  }

  /**
   * edges is a list of [i, j, weight], [i, j, weight, pieces] or [i, j, weight, pieces, plain]
   * with weight in (0, 1]. A line gets thinner and paler as its weight falls, so that lines
   * appear and vanish gradually. Without pieces the line is the straight segment between
   * the two points. With pieces it is curved: each piece is a list of numbers x, y, z, x,
   * y, z, ... A plain line has the colour of a line between groups, whatever its ends.
   */
  setEdges(edges) {
    this.lastEdges = edges;
    const Y = this.positions, capacity = this.edges.instanceMatrix.count;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), direction = new THREE.Vector3();
    const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3();
    const color = new THREE.Color(), background = new THREE.Color(this.theme.background);
    let index = 0;
    const segment = (radius) => {
      if (index >= capacity) return;
      direction.subVectors(b, a);
      const length = direction.length();
      quaternion.setFromUnitVectors(Y_AXIS, direction.divideScalar(length || 1));
      scale.set(radius, length, radius);
      matrix.compose(a.add(b).multiplyScalar(0.5), quaternion, scale);
      this.edges.setMatrixAt(index, matrix);
      this.edges.setColorAt(index, color);
      index++;
    };
    for (const [i, j, weight, pieces, plain] of edges) {
      const pair = (i * (2 * this.n - i - 1)) / 2 + (j - i - 1);
      const emphasis = plain ? 1 : this.emphasisFrom[pair] + (this.emphasisTo[pair] - this.emphasisFrom[pair]) * this.blend;
      const strength = weight * emphasis;
      const radius = 0.0065 * strength;
      if (plain) color.set(this.theme.edge);
      else color.copy(this.pairFrom[pair]).lerp(this.pairTo[pair], this.blend);
      color.lerp(background, 0.45 * (1 - strength));
      if (!pieces) {
        a.set(Y[3 * i], Y[3 * i + 1], Y[3 * i + 2]);
        b.set(Y[3 * j], Y[3 * j + 1], Y[3 * j + 2]);
        segment(radius);
        continue;
      }
      for (const piece of pieces) {
        for (let k = 0; k + 5 < piece.length; k += 3) {
          a.set(piece[k], piece[k + 1], piece[k + 2]);
          b.set(piece[k + 3], piece[k + 4], piece[k + 5]);
          segment(radius);
        }
      }
    }
    this.edges.count = index;
    this.edges.instanceMatrix.needsUpdate = true;
    if (this.edges.instanceColor) this.edges.instanceColor.needsUpdate = true;
  }

  /** faces is a list of polygons given by vertex indices in cyclic order. */
  setFaces(faces) {
    const Y = this.positions, out = this.facePositions;
    let k = 0;
    for (const face of faces) {
      for (let t = 1; t + 1 < face.length && k + 9 <= out.length; t++) {
        for (const m of [face[0], face[t], face[t + 1]]) {
          out[k++] = Y[3 * m]; out[k++] = Y[3 * m + 1]; out[k++] = Y[3 * m + 2];
        }
      }
    }
    this.faces.geometry.attributes.position.needsUpdate = true;
    this.faces.geometry.setDrawRange(0, k / 3);
  }

  /** F holds the tangential forces. reference is the force that gives a medium arrow. */
  setForces(F, reference) {
    const direction = new THREE.Vector3();
    for (let i = 0; i < this.n; i++) {
      const arrow = this.arrows[i];
      direction.set(F[3 * i], F[3 * i + 1], F[3 * i + 2]);
      const magnitude = direction.length();
      const length = 0.62 * (1 - Math.exp(-magnitude / reference));
      if (length < 0.03) { arrow.visible = false; continue; }
      arrow.visible = true;
      arrow.position.copy(this.points[i].position);
      arrow.quaternion.setFromUnitVectors(Y_AXIS, direction.divideScalar(magnitude));
      const total = this.pointRadius + length;
      arrow.userData.shaftMesh.scale.set(1, Math.max(total - 0.095, 0.001), 1);
      arrow.userData.headMesh.position.set(0, total - 0.1, 0);
    }
  }

  setAutoRotate(on) {
    this.controls.autoRotate = on;
  }

  /** The direction from the centre of the sphere to the viewer, as a unit vector [x, y, z]. */
  direction() {
    return this.camera.position.clone().normalize().toArray();
  }

  /** Look at the sphere from the given direction. The distance stays as it is. */
  setDirection([x, y, z]) {
    const distance = this.camera.position.length();
    this.camera.position.set(x, y, z).setLength(distance);
    this.controls.update();
  }

  /** zoom = 1 is the distance at which everything fits. Smaller values are closer. */
  setZoom(zoom) {
    this.camera.position.setLength(this.fitDistance * zoom);
  }

  /**
   * The disc that the sphere covers in the picture when the view is not zoomed: its
   * centre (x, y) and its radius in CSS pixels, measured from the top left corner of
   * the canvas.
   */
  circle() {
    const distance = this.fitDistance;
    return {
      x: this.width / 2,
      y: this.height / 2 - this._shift(distance),
      // The outline of a unit sphere at this distance, seen in perspective.
      radius: (this._pixelsPerUnit(distance) * distance) / Math.sqrt(distance * distance - 1),
    };
  }

  /** The length in pixels of a unit of length at the centre of the sphere, seen from the given distance. */
  _pixelsPerUnit(distance) {
    return this.height / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * distance);
  }

  /** The sphere sits this many pixels above the middle of the view, which leaves room for the floor below it. */
  _shift(distance) {
    return Math.round(this.lift * ((FIT_BELOW - FIT_ABOVE) / 2) * this._pixelsPerUnit(distance));
  }

  // ---- pointer interaction ------------------------------------------------

  _bindPointer() {
    const canvas = this.canvas;
    const pointer = new THREE.Vector2();
    const raycaster = new THREE.Raycaster();
    const projected = new THREE.Vector3();
    // A point of the unit sphere is on the near side when p . camera > 1.
    const isNear = (p) => p.dot(this.camera.position) > 0.9;

    // Points on the far side are seen through the glass and can be grabbed too,
    // but a point on the near side always wins.
    const pick = (event) => {
      const rect = canvas.getBoundingClientRect();
      const threshold = event.pointerType === 'touch' ? 34 : 22;
      let best = -1, bestScore = Infinity;
      for (let i = 0; i < this.n; i++) {
        const p = this.points[i].position;
        projected.copy(p).project(this.camera);
        const px = rect.left + (0.5 + 0.5 * projected.x) * rect.width;
        const py = rect.top + (0.5 - 0.5 * projected.y) * rect.height;
        const distance = Math.hypot(px - event.clientX, py - event.clientY);
        if (distance >= threshold || this.sizes[i] < 0.5) continue;
        // Inside the ball the point in front wins: projected.z grows with the distance from the camera.
        const score = this.inside ? distance + 400 * projected.z : distance + (isNear(p) ? 0 : 1000);
        if (score < bestScore) { bestScore = score; best = i; }
      }
      return best;
    };

    // Inside the ball a point is dragged in the plane through it that is parallel to the screen.
    const plane = new THREE.Plane(), forward = new THREE.Vector3();
    const toPlane = (event, index) => {
      const rect = canvas.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, this.camera);
      this.camera.getWorldDirection(forward);
      plane.setFromNormalAndCoplanarPoint(forward, this.points[index].position);
      const hit = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
      if (!hit) return null;
      // Stay inside the ball. Its boundary is a single point of the three-sphere.
      return hit.length() > 0.97 ? hit.setLength(0.97) : hit;
    };

    const toSphere = (event, far) => {
      const rect = canvas.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, this.camera);
      const o = raycaster.ray.origin, d = raycaster.ray.direction;
      const b = o.dot(d), c = o.lengthSq() - 1;
      const disc = b * b - c;
      // Outside the silhouette, take the point of the ray closest to the centre.
      const t = disc >= 0 ? -b + (far ? 1 : -1) * Math.sqrt(disc) : -b;
      return new THREE.Vector3().copy(d).multiplyScalar(t).add(o).normalize();
    };

    const setHover = (index) => {
      if (index === this.hoverIndex) return;
      this.hoverIndex = index;
      canvas.style.cursor = index >= 0 ? 'grab' : '';
    };

    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      const index = pick(event);
      if (index < 0) return;
      // Runs in the capture phase, before OrbitControls sees the event.
      this.controls.enabled = false;
      this.dragIndex = index;
      this.dragFar = !isNear(this.points[index].position);
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
      this.handlers.onInteract?.();
      this.handlers.onDragStart?.(index);
    }, { capture: true });

    canvas.addEventListener('pointermove', (event) => {
      if (this.dragIndex >= 0) {
        const p = this.inside ? toPlane(event, this.dragIndex) : toSphere(event, this.dragFar);
        if (p) this.handlers.onDrag?.(this.dragIndex, p.x, p.y, p.z);
      } else if (event.pointerType !== 'touch' && event.buttons === 0) {
        setHover(pick(event));
      }
    });

    const release = (event) => {
      if (this.dragIndex < 0) return;
      const index = this.dragIndex;
      this.dragIndex = -1;
      this.controls.enabled = true;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      canvas.style.cursor = this.hoverIndex >= 0 ? 'grab' : '';
      this.handlers.onDragEnd?.(index);
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('pointerleave', () => { if (this.dragIndex < 0) setHover(-1); });

    // Plain scrolling moves the page. Zooming needs a pinch or a modifier key.
    canvas.parentElement.addEventListener('wheel', (event) => {
      if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
    }, { capture: true });
  }

  // ---- frame --------------------------------------------------------------

  resize() {
    const width = Math.max(this.canvas.clientWidth, 1), height = Math.max(this.canvas.clientHeight, 1);
    // Setting the size empties the canvas, also when the size stays the same, and the
    // observer of the size calls this once at the start in any case. So the size is set
    // only when it has changed, and the picture is then drawn again at once, see the end.
    // Otherwise the canvas is empty until the next frame, which shows as a flicker,
    // most of all on a phone, where the first frames take long.
    const changed = width !== this.width || height !== this.height;
    this.width = width;
    this.height = height;
    if (changed) this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    const css = getComputedStyle(this.canvas);
    const room = Number.parseFloat(css.getPropertyValue('--room')) || this.room;
    const lift = Number.parseFloat(css.getPropertyValue('--lift'));
    this.lift = Number.isFinite(lift) ? lift : 1;
    this.fitDistance = room * Math.max(FIT_WIDTH / (half * this.camera.aspect), (FIT_ABOVE + FIT_BELOW) / (2 * half));
    // Keep the zoom chosen by the user and let the limits follow the size of the view.
    this.controls.minDistance = 0.42 * this.fitDistance;
    this.controls.maxDistance = 2.4 * this.fitDistance;
    this.camera.position.setLength(this.fitDistance * this.zoom);
    this.viewShift = null;
    // The page places the box with its text beside the sphere, see style.css.
    this.canvas.closest('.page')?.style.setProperty('--sphere-radius', `${this.circle().radius}px`);
    if (changed && this.drawn) this.render();
  }

  render() {
    const distance = this.camera.position.length();
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    // Direct rotation without easing: the point of the sphere under the pointer stays under it.
    // OrbitControls turns by 2 pi * rotateSpeed / height per pixel, and the front of the unit
    // sphere, at distance - 1 from the camera, moves by height / (2 tan(fov / 2) (distance - 1))
    // pixels per radian.
    this.controls.rotateSpeed = (half * (distance - 1)) / Math.PI;
    this.controls.update();
    this.zoom = Math.max(0.42, Math.min(2.4, distance / this.fitDistance));
    const shift = this._shift(distance);
    if (shift !== this.viewShift) {
      this.viewShift = shift;
      this.camera.setViewOffset(this.width, this.height, 0, shift, this.width, this.height);
    }
    this._placeFloor();
    this.scene.fog.near = distance - 0.4;
    this.scene.fog.far = distance + 3.4;
    // With lines through the centre, the other end of a line is marked like the end that is held.
    const marks = (held, i) => held >= 0 && (i === held || (this.antipodal && i === (held + this.n / 2) % this.n));
    for (let i = 0; i < this.n; i++) {
      const mesh = this.points[i];
      mesh.material.color.copy(this.pointFrom[i]).lerp(this.pointTo[i], this.blend);
      const target = marks(this.dragIndex, i) ? 1.35 : marks(this.hoverIndex, i) ? 1.22 : 1;
      mesh.userData.scale += (target - mesh.userData.scale) * 0.25;
      mesh.visible = this.sizes[i] > 0.02;
      mesh.scale.setScalar(mesh.userData.scale * Math.max(this.sizes[i], 0.02));
    }
    this.renderer.render(this.scene, this.camera);
    this.drawn = true;
  }
}
