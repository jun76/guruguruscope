import * as THREE from 'three'
import { mm } from '../core/model'
import type { MirrorPose } from './mirrorPose'

// Reflect across n·(x-centre)=0, including the translation to the actual
// glass plane. The same transform works for the handle, spindle and cutouts.
export function reflectionMatrix(
  normal: THREE.Vector3,
  centre: THREE.Vector3,
  out = new THREE.Matrix4(),
) {
  const { x, y, z } = normal,
    d = 2 * normal.dot(centre)
  return out.set(
    1 - 2 * x * x,
    -2 * x * y,
    -2 * x * z,
    d * x,
    -2 * y * x,
    1 - 2 * y * y,
    -2 * y * z,
    d * y,
    -2 * z * x,
    -2 * z * y,
    1 - 2 * z * z,
    d * z,
    0,
    0,
    0,
    1,
  )
}

const vertexShader = `
varying vec2 point;
void main(){
  point=position.xy;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
// A matte, patterned back helps distinguish the viewing side from the print.
// All of the slits, gilt stars and the fixed axle are actual model geometry.
export function nightPaper(count: number) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader,
    fragmentShader: `
      varying vec2 point;
      void main(){
        float r=length(point);
        float theta=atan(point.x,point.y);
        float ray=cos(theta*${count}.);
        float grain=fract(52.982*fract(dot(point,vec2(157.23,685.47))));
        vec3 color=mix(vec3(.004,.021,.045),vec3(.008,.080,.115),.5+.5*cos(6.*(r-.55)));
        color*=.97+.09*ray+.11*(grain-.5);
        color*=.88+.19*dot(point,vec2(-.7,.7));
        float outer=smoothstep(.953,.959,r)-smoothstep(.982,.985,r);
        color=mix(color,vec3(.35,.061,.029),outer);
        color=mix(color,vec3(.84,.41,.09),smoothstep(.977,.99,r));
        float d=length(vec2(abs(acos(clamp(ray,-1.,1.)))/${count}.,r-.969));
        color=mix(color,vec3(.93,.59,.21),1.-smoothstep(.008,.014,d));
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  })
}
function silver(overlay: boolean) {
  return new THREE.ShaderMaterial({
    vertexShader,
    transparent: overlay,
    depthWrite: false,
    stencilWrite: !overlay,
    stencilRef: 1,
    stencilFunc: THREE.AlwaysStencilFunc,
    stencilZPass: THREE.ReplaceStencilOp,
    uniforms: { slide: { value: 0 } },
    fragmentShader: `
      varying vec2 point;
      uniform float slide;
      void main(){
        vec2 p=point/${mm.mirrorAperture};
        float r=length(p);
        float x=p.x-.54*p.y+slide;
        float highlights=.235*(1.-smoothstep(.092,.104,abs(x+.64)))
                        +.18*(1.-smoothstep(.019,.03,abs(x+.446)))
                        +.10*(1.-smoothstep(.045,.058,abs(x-.8)));
        float glow=pow(max(0.,dot(normalize(p+vec2(.001)),vec2(-.8,.6))),12.);
        vec3 blue=mix(vec3(.074,.247,.363),vec3(.39,.716,.79),.54+.45*p.y);
        blue*=1.-.48*smoothstep(.81,1.,r);
        vec3 glint=mix(vec3(.79,.947,1.),vec3(1.,.995,.91),glow);
        float edge=.36*smoothstep(.91,1.,r);
        float light=.035+highlights+edge+.09*glow;
        gl_FragColor=${overlay ? 'vec4(glint,light)' : 'vec4(blue,1.)'};
        #include <colorspace_fragment>
      }`,
  })
}

function contact(width: number) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 0.85),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 p;
    void main(){p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;
    void main(){gl_FragColor=vec4(.005,.036,.058,.62*(1.-smoothstep(.1,1.,length(p))));}`,
    }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = -1.361
  return mesh
}

export function standingMirror(
  scene: THREE.Scene,
  source: THREE.Group,
  disc: THREE.Group,
  rotor: THREE.Group,
) {
  const group = new THREE.Group()
  const base = new THREE.Group()
  const glass = new THREE.Group()
  const stand = source.getObjectByName('MirrorStand')!.clone()
  const frame = source.getObjectByName('MirrorFrame')!.clone()
  const surface = source.getObjectByName('MirrorGlass')!.clone() as THREE.Mesh
  const materials: THREE.Material[] = []
  const shadows = [contact(1.53), contact(0.83), contact(0.83)]
  shadows[1].position.x = -1.307
  shadows[2].position.x = 1.307
  base.add(stand, shadows[1], shadows[2])
  const silvering = silver(false),
    sheen = silver(true)
  materials.push(silvering, sheen)
  surface.material = silvering
  surface.renderOrder = -100
  const shine = new THREE.Mesh(surface.geometry, sheen)
  shine.position.z = 0.001
  shine.renderOrder = 3
  frame.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return
    const mat = obj.material.clone() as THREE.MeshStandardMaterial
    if (mat.name === 'Walnut') mat.side = THREE.FrontSide
    mat.envMapIntensity = 0.32
    obj.material = mat
    materials.push(mat)
  })
  glass.add(frame, surface, shine)

  // A virtual copy lives behind the silver. The stencil confines it to the
  // exact silhouette of the Blender glass, including at oblique angles.
  rotor.name = 'Rotor'
  const image = disc.clone()
  const reflectedRotor = image.getObjectByName('Rotor')!
  image.matrixAutoUpdate = false
  image.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return
    const mat = obj.material.clone() as THREE.Material
    mat.stencilWrite = true
    mat.stencilRef = 1
    mat.stencilFunc = THREE.EqualStencilFunc
    obj.material = mat
    materials.push(mat)
  })
  group.add(glass, base, image, shadows[0])
  group.visible = false
  scene.add(group)
  const normal = new THREE.Vector3(),
    front = new THREE.Vector3(0, 0, 1)
  function pose(p: MirrorPose) {
    group.visible = p.shown > 0
    if (!group.visible) return
    normal.copy(p.normal)
    glass.position.set(p.slide, 0, -mm.mirrorGap)
    glass.quaternion.setFromUnitVectors(front, normal)
    base.position.copy(glass.position)
    base.rotation.y = Math.atan2(normal.x, normal.z)
    sheen.uniforms.slide.value = p.slide * 0.55 + p.approach * 0.4
    disc.updateMatrix()
    reflectionMatrix(normal, glass.position, image.matrix).multiply(disc.matrix)
    image.matrixWorldNeedsUpdate = true
    reflectedRotor.quaternion.copy(rotor.quaternion)
    reflectedRotor.scale.copy(rotor.scale)
    shadows[0].position.copy(disc.position)
    shadows[0].position.y = -1.36
  }
  function dispose() {
    scene.remove(group)
    materials.forEach(m => m.dispose())
    shadows.forEach(mesh => {
      mesh.geometry.dispose()
      mesh.material.dispose()
    })
  }
  return { pose, dispose }
}
