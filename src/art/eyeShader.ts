import * as THREE from 'three'
import { eyeCamera, trace, type View } from './optics'
import type { Surface } from './surface'
import { mm } from '../core/model'

const vertexShader = `
attribute vec4 nearHit;
attribute vec4 farHit;
varying vec4 wall;
varying vec4 art;
varying vec2 screen;
void main(){
  screen = position.xy;
  wall = nearHit;
  art = farHit;
  gl_Position = vec4(screen,0.,1.);
}`

const fragmentShader = `
uniform sampler2D ink;
uniform sampler2D wrapMap;
uniform bool drum;
uniform float instant;
uniform float phase;
uniform vec2 inkLevel;
uniform vec4 glass;
uniform float count;
uniform float slitHalf;
uniform float fade;
varying vec4 wall; // slit crossing time, half duration, outer-wall angle, height
varying vec4 art; // clearance, far angle, height or radius, edge
varying vec2 screen;
const float tau = 6.28318530718;
const vec3 dark = vec3(0.002,0.009,0.017);
const vec3 navy = vec3(0.007,0.041,0.074);
const vec3 brass = vec3(.76,.34,.06);
float square(float x){return x*x;}
float around(float a){return fract(a+.5)-.5;}
float band(float d,float width,float feather){
  return 1.-smoothstep(width,width+feather,abs(d));
}

// Intersect the same mirrored disc at the point halfway from the back of the
// wheel to its virtual print. The moulding is visible outside the glass.
vec3 background;
float sheen;
void mirrorAt(vec2 p){
  float r=length(p);
  float ridges=sin(atan(p.x,p.y)*48.);
  if(r>${mm.mirrorAperture}) {
    sheen=0.;
    vec3 gold=brass*(1.+.22*p.y+.11*ridges);
    background=gold;
    if (r>1.212)background=navy*.5;
    else if(r>1.16)background*=1.-.46*smoothstep(1.18,1.21,r);
    else if(r>1.115)background=mix(vec3(.59,.043,.018),gold,band(r-1.138,.007,.006)*smoothstep(.82,.91,ridges));
    else if(r>1.095)background=gold;
    else if(r>${mm.mirrorAperture + 0.024})background=vec3(.009,.166,.172);
    return;
  }
  p/=${mm.mirrorAperture};
  float x=p.x-.54*p.y+.4;
  sheen=.023+.13*band(x+.64,.092,.016)+.092*band(x+.446,.019,.014)+.07*band(x-.8,.045,.018);
  background=mix(vec3(.074,.247,.363),vec3(.39,.716,.79),.54+.45*p.y);
  background*=1.-.48*smoothstep(.81,1.,length(p));
}

vec3 paper(float t){
  // The illustrations persist between exposures. The decorative borders
  // go around with the physical paper, at the same speed as the cut edges.
  if (drum ? art.z<.47 : (art.z>.904 || art.z<.446)) t=phase;
  float a=drum ? art.y+t : art.y-t;
  vec2 st;
  if (drum) {
    st=vec2(fract((a+.5)/count),art.z);
  } else {
    float angle=a*tau/count;
    st=.5+.5*art.z*vec2(sin(angle),-cos(angle));
  }
  // A wrapped coordinate has a discontinuity at the join. Choose the
  // footprint from the camera scale, never from that jump in UVs.
  vec3 color=textureLod(ink,clamp(st,0.,1.),inkLevel.x).rgb;
  if (drum) {
    float edge = min(art.z-.487, .987-art.z);
    color *= .75+.29*smoothstep(-.02,.092,edge);
    color *= 1.-.33*smoothstep(.32,1.,abs(screen.x));
    // Lower wall meets the dark enamel floor at the end of the paper.
    if (art.z>.996) {
      float y=art.z-1.;
      color = mix(color,mix(dark,navy,.5*exp(-8.*y)) + brass*.23*band(y-.062,.001,.004),smoothstep(.996,1.,art.z));
    } else if (art.z<0.) color=dark;
  } else {
    if (art.z>1.) color=background;
    else color*=vec3(.985,1.,1.02);
    color=mix(color,vec3(.79,.947,1.),sheen);
  }
  return color;
}

// Apply each real opening once, after integrating the ink. Applying this
// mask at the exposure time would lock every slit to a fixed screen pixel.
vec3 cutPaper(vec3 color){
  bool slotted=drum
    ? art.z>${mm.drumSlitTop / mm.drumWall} && art.z<${mm.drumSlitBottom / mm.drumWall}
    : art.z>${1 - mm.discSlitDepth} && art.z<=1.;
  if (!slotted) return color;
  float offset=around(drum ? art.y+phase : art.y-phase+.5);
  float d=abs(offset)-slitHalf;
  vec3 bevel=drum ? brass*.59 : navy;
  color=mix(color,bevel,.68*band(d-.003,.002,.004));
  vec3 through=drum ? dark*.62 : mix(background,vec3(.79,.947,1.),sheen);
  return mix(through,color,smoothstep(-.003,.003,d));
}

void main(){
  float delta = around(phase-wall.x);
  float edgeDist = abs(delta)-wall.y;
  float brassEdge = band(edgeDist-.009,.002,.009);
  vec3 face;
  if(drum){
    vec2 st=vec2(fract((wall.z-phase+.5)/count),clamp(wall.w,0.,1.));
    face=textureLod(wrapMap,st,inkLevel.y).rgb;
    face=mix(face,brass,1.-smoothstep(-.002,.002,wall.w));
    face=mix(face,dark,1.-smoothstep(-.011,-.007,wall.w));
    if(wall.w>1.) face=wall.w<1.028 ? brass : dark;
  }else{
    mirrorAt(glass.xy+glass.zw*screen);
    // The same gilt rings and foil around the openings as in the 3D model.
    float r=wall.w;
    face=mix(vec3(.004,.021,.045),vec3(.008,.080,.115),.5+.5*cos(6.*(r-.55)));
    face*=.97-.09*cos(delta*tau);
    face=mix(face,vec3(.35,.061,.029),smoothstep(.953,.959,r));
    face=mix(face,brass,smoothstep(.977,.99,r));
    face+=brass*(band(r-.7215,.004,.002)+.42*band(r-.691,.002,.001));
    float slotAngle=abs(delta)*tau/count;
    face+=brass*.8*band(slotAngle-.034,.002,.002)*band(r-.8925,.077,.002);
    vec2 pt=vec2((.5-abs(delta))*.626*tau/count,abs(r-.626));
    float sparkle=max(pt.x,pt.y)+2.95*min(pt.x,pt.y);
    face=mix(face,brass,1.-smoothstep(.043,.048,sparkle));
    face=mix(face,vec3(.008,.146,.13),band(r-.244,.006,.002));
    face=mix(face,brass,band(r-.231,.004,.002));
    face=mix(face,vec3(.62,.044,.013),band(r-.123,.033,.002));
  }
  face*=.55+.46*exp(-square(screen.x+.18)*1.9);
  float inHeight=smoothstep(-.23,.14,art.x);
  float hit=inHeight*(1.-smoothstep(-.002,.002,edgeDist));
  float clear=drum?smoothstep(.0,.08,art.w):smoothstep(-.002,.002,art.w);
  vec3 seen = vec3(0.);
  if (instant > 0.) {
    // In slow motion, only the current physical openings admit light.
    vec3 rim=mix(brass*.28,brass,.65+.35*sin(wall.w*17.));
    face=mix(face,rim,brassEdge*inHeight*.81);
    face=mix(face,brass,band(art.x,.07,.16)*band(delta,wall.y,.005));
    vec3 direct=cutPaper(paper(phase));
    seen=mix(face,direct,hit);
    if(!drum) seen=mix(direct,seen,clear);
  }
  if(instant < 1.) {
    // Integrate light over one pitch. Retain a gently feathered edge between
    // successive passes, and sample the finite width of the aperture. No
    // on/off strobe, even at low refresh rates or when the rotor is paused.
    float mid=phase-delta;
    float dt=max(0.,wall.y)*.32;
    vec3 image=.8*paper(mid)+.10*(paper(mid-dt)+paper(mid+dt));
    float blend=.5*smoothstep(.407,.5,abs(delta));
    if(blend>.0)image=mix(image,paper(mid+sign(delta)),blend);
    // A soft pair of moving shadows and a glint on each near edge make
    // the passing aperture visible without blanking out the illustration.
    float ends=smoothstep(-1.6,1.5,art.x);
    float open=ends*smoothstep(.0,.009,wall.y)*clear;
    vec3 blur=mix(navy,face,.54);
    float haze=.047+.10*pow(abs(screen.x),3.)+.49*smoothstep(.3,.82,abs(screen.y));
    float shaft=exp(-square(delta/.067));
    float flare=exp(-square((edgeDist-.009)/.019));
    float shadow=exp(-square((edgeDist-.061)/.049));
    vec3 litPaper=mix(image,blur,haze*(1.-shaft));
    vec3 accumulated=mix(blur,cutPaper(litPaper),open);
    accumulated*=1.-.23*shadow*open;
    accumulated+=open*(brass*flare*(.039+.14*square(screen.y))+image*.049*shaft);
    if (!drum) accumulated=mix(background*.68,accumulated,clear);
    seen=mix(accumulated,seen,instant);
  }
  // Soft eyepiece shadow and subtle warm reflection around the field.
  float r=dot(screen*vec2(.86,.97),screen*vec2(.86,.97));
  float vignette=1.-.79*smoothstep(.42,1.29,r);
  seen*=vignette;
  if(drum) seen=mix(dark,seen,smoothstep(-.15,.08,art.w));
  gl_FragColor=vec4(seen,fade);
  #include <colorspace_fragment>
}`

export function createEyepiece() {
  const uniforms = {
    slitHalf: { value: 0 },
    glass: { value: new THREE.Vector4() },
    inkLevel: { value: new THREE.Vector2() },
    ink: { value: null as THREE.Texture | null },
    wrapMap: { value: null as THREE.Texture | null },
    drum: { value: true },
    instant: { value: 0 },
    phase: { value: 0 },
    count: { value: 12 },
    fade: { value: 1 },
  }
  const shader = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })
  const plane = new THREE.PlaneGeometry(2, 2, 64, 32)
  const { position } = plane.attributes
  const nearHit = new THREE.BufferAttribute(new Float32Array(position.count * 4), 4)
  const farHit = new THREE.BufferAttribute(new Float32Array(position.count * 4), 4)
  plane.setAttribute('nearHit', nearHit)
  plane.setAttribute('farHit', farHit)
  const scene = new THREE.Scene()
  const mesh = new THREE.Mesh(plane, shader)
  mesh.frustumCulled = false
  scene.add(mesh)
  const camera = new THREE.Camera()
  let projection = ''
  function draw(
    renderer: THREE.WebGLRenderer,
    s: Surface,
    maps: THREE.Texture[],
    aspect: number,
    phase: number,
    view: View,
    fade: number,
  ) {
    const { mode, count } = s
    const key = [mode, count, aspect, renderer.domElement.width, view.zoom, view.instant].join('/')
    if (projection !== key) {
      const cam = eyeCamera(mode, count, aspect, view.zoom, view.slow, view.instant)
      uniforms.slitHalf.value = trace(cam, 0, 0).half
      const { glass } = cam
      uniforms.glass.value.set(glass.x, glass.y, glass.width / 2, glass.height / 2)
      const pitch = cam.drum ? 2 * Math.PI * cam.inner : 2 * cam.radius
      const pixel = cam.width / renderer.domElement.width
      uniforms.inkLevel.value.set(
        Math.log2((pixel * s.artwork.width * (cam.drum ? 1 + cam.ratio * 0.5 : 1)) / pitch),
        Math.log2((pixel * (s.cover?.width ?? 1) * cam.ratio) / pitch),
      )
      for (let i = 0; i < position.count; i++) {
        const ray = trace(cam, position.getX(i) / 2, -position.getY(i) / 2)
        nearHit.setXYZW(i, ray.opening, ray.half, ray.face, ray.v)
        farHit.setXYZW(i, ray.margin, ray.back, ray.w, ray.edge)
      }
      nearHit.needsUpdate = farHit.needsUpdate = true
      projection = key
    }
    uniforms.phase.value = phase
    uniforms.drum.value = mode === 'drum'
    uniforms.count.value = count
    uniforms.ink.value = maps[0]
    uniforms.wrapMap.value = maps[1] ?? maps[0]
    uniforms.instant.value = view.instant
    uniforms.fade.value = fade
    renderer.autoClear = fade >= 1
    renderer.render(scene, camera)
    renderer.autoClear = true
  }
  function prepare(renderer: THREE.WebGLRenderer) {
    // Compile without drawing into the visible canvas, before the first zoom.
    if (renderer.extensions.has('KHR_parallel_shader_compile'))
      void renderer.compileAsync(scene, camera).catch(() => {})
    else renderer.compile(scene, camera)
  }
  function dispose() {
    plane.dispose()
    shader.dispose()
  }
  return { draw, prepare, dispose }
}
