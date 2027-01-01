// A real-looking phone and laptop in a plain studio. The screens are normal web pages, fitted exactly onto the 3D glass.
import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
const W = 1080, H = 1920; let R, scene, cam, phone, lap, glow;
const rr = (w, h, r) => { const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, 1.5 * Math.PI); return s; };
const noise = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d")); const t = new T.CanvasTexture(c); t.anisotropy = 8; return t; };
function makePhone() {
  const g = new T.Group(), metal = new T.MeshPhysicalMaterial({ color: "#8f8a84", metalness: 1, roughness: .33, envMapIntensity: 1.25 });
  const body = new T.Mesh(new T.ExtrudeGeometry(rr(7.0, 14.8, 1.12), { depth: .62, bevelEnabled: true, bevelSize: .09, bevelThickness: .1, bevelSegments: 6, curveSegments: 28 }), metal); body.position.z = -.72; g.add(body);
  const glass = new T.Mesh(new T.ExtrudeGeometry(rr(7.0, 14.8, 1.12), { depth: .012, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 4, curveSegments: 28 }), new T.MeshPhysicalMaterial({ color: "#020203", roughness: .06, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: .9 })); glass.position.z = .0; g.add(glass);
  for (const [s, y, h] of [[-1, 4.1, .85], [-1, 2.5, 1.15], [-1, 1.05, 1.15], [1, 2.1, 1.9]]) { const b = new T.Mesh(new RoundedBoxGeometry(.12, h, .3, 3, .05), metal); b.position.set(s * 3.62, y, -.36); g.add(b); }
  for (const y of [5.9, -5.9]) for (const s of [-1, 1]) { const b = new T.Mesh(new T.BoxGeometry(.02, .1, .8), new T.MeshStandardMaterial({ color: "#57534f", roughness: .7 })); b.position.set(s * 3.596, y, -.34); g.add(b); }
  g.traverse(o => { o.castShadow = true; }); g.userData = { w: 6.72, h: 14.52, z: .045 }; return g;
}
function makeLaptop() {
  const g = new T.Group(), alu = new T.MeshPhysicalMaterial({ color: "#a9acb1", metalness: 1, roughness: .42, envMapIntensity: 1.0 }), lid = new T.Group();
  const shell = new T.Mesh(new T.ExtrudeGeometry(rr(30.4, 20.6, .9), { depth: .25, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 4, curveSegments: 20 }), alu); shell.position.z = -.38; lid.add(shell);
  const bez = new T.Mesh(new T.ExtrudeGeometry(rr(30.2, 20.4, .85), { depth: .02, bevelEnabled: false, curveSegments: 20 }), new T.MeshPhysicalMaterial({ color: "#040405", roughness: .12, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: .6 })); bez.position.z = -.03; lid.add(bez); lid.position.set(0, 10.6, 0); lid.userData = { w: 29.0, h: 18.9, z: 0, y: .25 }; const piv = new T.Group(); piv.add(lid); piv.rotation.x = -.2; g.add(piv);
  const deck = new T.Mesh(new RoundedBoxGeometry(30.4, .9, 21, 5, .4), alu); deck.position.set(0, -.42, 10.6); g.add(deck);
  const well = new T.Mesh(new T.BoxGeometry(27.4, .02, 10.6), new T.MeshStandardMaterial({ color: "#0b0c0e", roughness: .9 })); well.position.set(0, .035, 6.6); g.add(well);
  const hinge = new T.Mesh(new T.CylinderGeometry(.32, .32, 25, 20).rotateZ(Math.PI / 2), new T.MeshStandardMaterial({ color: "#1b1c1f", roughness: .5, metalness: .6 })); hinge.position.set(0, .05, .1); g.add(hinge);
  const rows = ["§1234567890-=", "QWERTYUIOP[]", "ASDFGHJKL;'", "ZXCVBNM,./"], km = new T.MeshPhysicalMaterial({ color: "#17181b", roughness: .62, clearcoat: .15 }), p = 1.94; let y = 2.55;
  const key = (x, z, w, t) => { const k = new T.Mesh(new RoundedBoxGeometry(w, .22, p * .86, 3, .09), km); k.position.set(x, .12, z); k.castShadow = true; g.add(k); if (t) { const l = new T.Mesh(new T.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, opacity: .82, map: noise(64, 64, c => { c.fillStyle = "#e6e8ec"; c.font = "500 34px I"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(t, 32, 34); }) })); l.position.set(x, .236, z); g.add(l); } };
  rows.forEach((r, i) => { const z = y + i * p, st = [-12.6, -11.1, -10.6, -9.6][i]; [...r].forEach((c, k) => key(st + k * p, z, p * .87, c)); const end = st + r.length * p - p / 2, l = st - p / 2; if (l > -13.5) key((l - 13.5) / 2 - .05, z, l + 13.5 - .22, ""); if (end < 13.5) key((end + 13.5) / 2 + .05, z, 13.5 - end - .22, ""); });
  let x = -13.5; for (const w of [1.9, 1.9, 1.9, 2.3, 10, 2.3, 1.9, 1.7, 1.7, 1.7]) { key(x + w / 2, y + 4 * p, w - .24, ""); x += w - .03; }
  const pad = new T.Mesh(new RoundedBoxGeometry(12, .03, 7, 3, .01), new T.MeshPhysicalMaterial({ color: "#9fa2a7", metalness: .9, roughness: .34 })); pad.position.set(0, .03, 16.6); g.add(pad);
  g.traverse(o => { o.castShadow = o.receiveShadow = true; }); g.userData.lid = lid; return g;
}
export function setup() {
  const c = document.getElementById("cv"); c.width = W; c.height = H; R = new T.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true }); R.setSize(W, H, false); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.0; R.shadowMap.enabled = true; R.shadowMap.autoUpdate = false; R.shadowMap.type = T.PCFSoftShadowMap;
  scene = new T.Scene(); scene.background = new T.Color("#23262c"); scene.environment = new T.PMREMGenerator(R).fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .55; cam = new T.PerspectiveCamera(22, W / H, 1, 400);
  const gr = noise(512, 512, g => { g.fillStyle = "#808080"; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 26000; i++) { const k = 118 + (Math.abs(Math.sin(i * 91.7)) * 24 | 0); g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect((i * 7919) % 512, (i * 104729) % 509, 1.5, 1.5); } }); gr.wrapS = gr.wrapT = T.RepeatWrapping; gr.repeat.set(9, 9);
  const mat = new T.MeshStandardMaterial({ color: "#454952", roughness: .92, bumpMap: gr, bumpScale: .6, envMapIntensity: .35 });
  const wall = new T.Mesh(new T.PlaneGeometry(200, 200), mat); wall.name = "wall"; wall.receiveShadow = true; scene.add(wall); const desk = new T.Mesh(new T.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), mat.clone()); desk.material.color.set("#4b4440"); desk.material.roughness = .6; desk.name = "desk"; desk.receiveShadow = true; scene.add(desk);
  const key = new T.DirectionalLight("#fff1df", 2.6); key.position.set(-16, 26, 34); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 9; key.shadow.blurSamples = 20; Object.assign(key.shadow.camera, { left: -26, right: 26, top: 30, bottom: -26, near: 5, far: 110 }); key.shadow.bias = -.0006; scene.add(key);
  const rim = new T.DirectionalLight("#a9c4ff", 1.1); rim.position.set(22, 8, 6); scene.add(rim); glow = new T.PointLight("#dfe9ff", 60, 40, 1.6); scene.add(glow);
  phone = makePhone(); lap = makeLaptop(); scene.add(phone, lap); Studio.s = scene;
}
// returns the matrix that puts a web page of size w x h exactly on the glass
function fit(obj, d, w, h) {
  const P = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => { const v = new T.Vector3(a * d.w / 2, b * d.h / 2 + (d.y || 0), d.z).applyMatrix4(obj.matrixWorld).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; });
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = P, dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3, q = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / q, k = (dx1 * dy3 - dx3 * dy1) / q;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, e = y1 - y0 + g * y1, f = y3 - y0 + k * y3; return `matrix3d(${[a / w, e / w, 0, g / w, b / h, f / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1].join()})`;
}
export function draw(kind, t, o = {}) {       // o: push 0..1 (slow move in), lean
  const wob = (a, b) => Math.sin(t * a + b) * .6 + Math.sin(t * a * 2.3 + b * 2) * .4, hx = wob(.7, 1) * .09, hy = wob(.9, 4) * .08, ph = kind === "phone"; phone.visible = ph; lap.visible = !ph; const desk = scene.getObjectByName("desk"), wall = scene.getObjectByName("wall"); desk.visible = !ph; 
  if (ph) { wall.position.set(0, 0, -2.6); phone.position.set(0, 0, 0); phone.rotation.set(-.035 + hy * .05, (o.lean ?? .09) + hx * .12, .004); const z = 42.5 - (o.push || 0) * 2; cam.fov = 26; cam.position.set(hx * 2, 1.8 + hy, z); cam.lookAt(hx, 1.8 + hy * .6, 0); glow.position.set(0, 0, 6); glow.intensity = 5; }
  else { wall.position.set(0, 0, -30); desk.position.y = -.9; lap.rotation.y = (o.lean ?? -.05) + hx * .04; lap.position.x = 0; const z = 57 - (o.push || 0) * 3.5; cam.fov = 26; cam.position.set(-(o.x || 0) + hx * 2, 20 + hy, z); cam.lookAt(-(o.x || 0) + hx, 12.9 + hy * .5, 0); glow.position.set(0, 9, 7); glow.intensity = 55; }
  if (Studio.last !== kind + o.lean) { R.shadowMap.needsUpdate = true; Studio.last = kind + o.lean; } cam.updateProjectionMatrix(); cam.updateMatrixWorld(); scene.updateMatrixWorld(); R.render(scene, cam); return ph ? fit(phone, phone.userData, 786, 1698) : fit(lap.userData.lid, lap.userData.lid.userData, 1640, 1069);
}
const Studio = window.Studio = { setup, draw };
