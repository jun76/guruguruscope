import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Surface } from './surface'
import { mm } from '../core/model'
import { tau } from './shapes'
import { createEyepiece } from './eyeShader'
import { eyeCamera, type View } from './optics'
import { mirrorPose, sightFade, slotFocus } from './mirrorPose'
import { standingMirror } from './standingMirror'

const loader = new GLTFLoader()
const assets = new Map<string, Promise<THREE.Group>>()
function model(name: string) {
  if (!assets.has(name)) {
    const asset = loader.loadAsync('/models/' + name + '.glb').then(data => data.scene)
    assets.set(name, asset)
    asset.catch(() => assets.delete(name))
  }
  return assets.get(name)!
}

// A miniature studio. Reflections in the brass come from two large softboxes.
function studioMap() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#444455'
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#8d7155'
  ctx.fillRect(0, 150, 512, 106)
  ctx.fillStyle = '#d2def5'
  ctx.fillRect(0, 0, 512, 88)
  ctx.fillStyle = '#ffffff'
  for (const x of [18, 180, 289, 406]) ctx.fillRect(x, 32, 46, 109)
  ctx.fillRect(0, 166, 512, 15)
  const map = new THREE.CanvasTexture(canvas)
  map.mapping = THREE.EquirectangularReflectionMapping
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

function texture(image: HTMLCanvasElement) {
  const tex = new THREE.CanvasTexture(image)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.flipY = false
  tex.anisotropy = 4
  return tex
}

export function createTheater(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    stencil: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  if (!gl) throw new Error('WebGL2')
  const renderer = new THREE.WebGLRenderer({
    canvas,
    context: gl,
    alpha: true,
    stencil: true,
    antialias: true,
  })
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
  const movingCamera = new THREE.PerspectiveCamera()
  const eye = createEyepiece()
  let primed = false
  const reflections = studioMap()
  scene.environment = reflections
  scene.environmentIntensity = 0.42
  const light = (color: string, intensity: number, x: number, y: number, z: number) => {
    const lamp = new THREE.DirectionalLight(color, intensity)
    lamp.position.set(x, y, z)
    scene.add(lamp)
  }
  scene.add(new THREE.HemisphereLight(0xfff9ed, 0xffd8c0, 1.22))
  light('#fff6e7', 1.9, -4, 5, 5)
  light('#eaf6ff', 0.81, 4, 1, 2)
  light('#ffdc98', 1.18, 1, 3, -5)

  const toy = new THREE.Group()
  const moving = new THREE.Group()
  scene.add(toy)
  let width = 0,
    height = 0,
    seq = 0
  let spec: Surface | undefined
  let mirror: ReturnType<typeof standingMirror> | null = null
  let maps: THREE.Texture[] = []
  let inks: THREE.Material[] = []
  const clear = () => {
    mirror?.dispose()
    mirror = null
    maps.forEach(t => t.dispose())
    inks.forEach(m => m.dispose())
    maps = []
    inks = []
    moving.clear()
    toy.clear()
  }

  async function setSurface(surface: Surface, isCurrent = () => true) {
    const { count, mode, artwork, cover } = surface
    const ticket = ++seq
    const [base, rotor, glass] = await Promise.all([
      model(mode + '-stand'),
      model(mode + '-' + count),
      mode === 'disc' ? model('disc-mirror').catch(() => null) : null,
    ])
    // A new frame count may already be painting while its model is still
    // queued. Do not replace the visible wheel with a superseded one.
    if (ticket !== seq || !isCurrent()) return false
    clear()
    spec = surface
    const foot = base.clone()
    const wheel = rotor.clone()
    // A dark velvet lining underneath the strip keeps the floor from reflecting the sky.
    foot.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      const current = o.material as THREE.MeshStandardMaterial
      if (current.name === 'Midnight_enamel' || current.name === 'Midnight enamel') {
        const floor = new THREE.ShaderMaterial({
          vertexShader: `varying vec2 p;
            void main(){ p = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
          fragmentShader: `varying vec2 p;
            void main(){
              float d=length(p);
              float k=smoothstep(.1,.28,d)*(1.0-smoothstep(.5,1.,d));
              vec3 color=mix(vec3(.002,.006,.012),vec3(.018,.054,.076),k);
              color+=vec3(.19,.08,.02)*(1.-smoothstep(.0015,.004,abs(d-.82)));
              gl_FragColor=vec4(color,1.);
              #include <colorspace_fragment>
            }`,
        })
        inks.push(floor)
        o.material = floor
      } else if (current.name !== 'Brass' && current.name !== 'Polish') {
        const matte = current.clone()
        matte.roughness = 0.48
        matte.envMapIntensity = 0.25
        inks.push(matte)
        o.material = matte
      }
    })
    toy.add(foot, moving)
    moving.add(wheel)
    const cap = foot.getObjectByName(mode === 'disc' ? 'DiscCap' : 'DrumBase')
    if (cap) moving.add(cap)
    const front = texture(artwork)
    const outside = texture(cover)
    maps.push(front, outside)
    wheel.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      const id = o.material.name
      if (!['DiscArt', 'DiscBack', 'DrumArt', 'DrumCover'].includes(id)) return
      const map = id === 'DrumCover' || id === 'DiscBack' ? outside : front
      const shaded = new THREE.MeshStandardMaterial({
        map,
        roughness: 0.86,
        metalness: 0,
        envMapIntensity: 0.13,
        emissiveMap: map,
        emissive: 0xffffff,
        emissiveIntensity: id === 'DrumArt' ? 0.2 : id === 'DiscArt' ? 0.07 : 0.05,
      })
      inks.push(shaded)
      o.material = shaded
    })
    if (glass) mirror = standingMirror(scene, glass, toy, moving)
    return true
  }
  function draw(
    phase: number,
    side: number,
    view: View = { zoom: 34, travel: 0, instant: 0, slow: false, mirror: 0, playing: false },
  ) {
    if (!spec) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    if (width !== w || height !== h) {
      width = w
      height = h
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1, 1900 / Math.max(w, h)))
      renderer.setSize(w, h, false)
    }
    const { mode, count } = spec
    const travel = mode === 'drum' ? Math.min(1, view.travel / 0.82) : view.travel
    const lens = (fade: number) => eye.draw(renderer, spec!, maps, w / h, phase, view, fade)
    if (view.travel >= 1) return lens(1)
    if (!primed) {
      primed = true
      eye.prepare(renderer)
    }
    if (mode === 'disc') {
      const p = mirrorPose(count, w / h, view, h)
      toy.rotation.y = p.discYaw
      // The physical template faces the glass and is printed in reverse.
      // Swap sides edge-on, so a clockwise motion stays clockwise to the eye.
      const direction = p.back ? -1 : 1
      moving.scale.x = direction
      moving.rotation.set(0, 0, (-direction * phase * tau) / count)
      if (view.mirror && !mirror) return false
      mirror?.pose(p)
      const cy = Math.cos(p.yaw),
        sy = Math.sin(p.yaw)
      const cp = Math.cos(p.pitch),
        sp = Math.sin(p.pitch)
      if (p.inverse < 0.0001) {
        camera.left = (-p.initial * w) / h
        camera.right = -camera.left
        camera.top = p.initial
        camera.bottom = -p.initial
        camera.far = 32
        camera.position.set(p.x + 8 * sy * cp, p.y + 8 * sp, p.z + 8 * cy * cp)
        camera.lookAt(p.x, p.y, p.z)
        camera.updateProjectionMatrix()
        renderer.render(scene, camera)
      } else {
        const d = p.distance
        const dx = (p.size / d) * (w / h),
          dy = p.size / d
        const near = Math.max(0.015, d * 0.12, d - 6)
        movingCamera.rotation.set(-p.pitch, p.yaw, 0, 'YXZ')
        movingCamera.position.set(p.ex, p.ey, p.ez)
        movingCamera.projectionMatrix.makePerspective(
          (-dx - p.shiftX) * near,
          (dx - p.shiftX) * near,
          (dy - p.shiftY) * near,
          (-dy - p.shiftY) * near,
          near,
          d + 16,
        )
        movingCamera.projectionMatrixInverse.copy(movingCamera.projectionMatrix).invert()
        renderer.render(scene, movingCamera)
      }
      if (view.travel > slotFocus) lens(sightFade(view.travel))
      return
    }
    const wall = (2 * mm.drumWall) / mm.diameter[count]
    const pitch = Math.atan(wall * 0.57) + 0.056 + 0.26 * side
    const center = (wall - 0.756) / 2 + 0.26 * Math.tan(pitch)
    const extent = (wall + 0.756) * Math.cos(pitch) + 1.47 * Math.sin(pitch) + 0.2
    const scale = Math.max(extent / 2, (1.08 * h) / w)
    toy.rotation.y = 0
    moving.scale.x = 1
    moving.rotation.set(0, (phase * tau) / count, 0)
    if (travel === 0) {
      camera.left = (-scale * w) / h
      camera.right = -camera.left
      camera.top = scale
      camera.bottom = -scale
      camera.position.set(0, center + 5 * Math.sin(pitch), 5 * Math.cos(pitch))
      camera.lookAt(0, center, 0)
      camera.updateProjectionMatrix()
      renderer.render(scene, camera)
    } else {
      // Move from the workshop's orthographic view to an off-axis perspective.
      // At the end of this move the exact same rays as in trace() hit the GLB.
      const cam = eyeCamera(mode, count, w / h, view.zoom, view.slow, view.instant)
      const angle = pitch * (1 - travel)
      const distance = cam.z / cam.radius / Math.max(0.005, travel)
      const offset = cam.slope * travel
      const target =
        center * (1 - travel) + ((mm.drumWall - cam.eye - cam.slope * cam.z) / cam.radius) * travel
      const goal = (cam.height * 0.5 * cam.z) / cam.depth / cam.radius
      const dy = (scale * (goal / scale) ** travel) / distance
      const dx = (dy * w) / h
      const near = 0.04
      movingCamera.rotation.set(-angle, 0, 0, 'YXZ')
      movingCamera.position.set(
        0,
        target + distance * (Math.sin(angle) + offset * Math.cos(angle)),
        distance * (Math.cos(angle) - offset * Math.sin(angle)),
      )
      movingCamera.projectionMatrix.makePerspective(
        -dx * near,
        dx * near,
        (dy - offset) * near,
        (-dy - offset) * near,
        near,
        2000,
      )
      movingCamera.projectionMatrixInverse.copy(movingCamera.projectionMatrix).invert()
      renderer.render(scene, movingCamera)
    }
    // Blend only once the two projections line up. In particular the gold
    // rim and the real gaps shouldn't split in two halfway through the move.
    const from = 0.82
    if (view.travel > from) lens(THREE.MathUtils.smoothstep(view.travel, from, 1))
  }
  function dispose() {
    ++seq
    clear()
    eye.dispose()
    reflections.dispose()
    renderer.dispose()
  }
  return { setSurface, draw, dispose }
}
