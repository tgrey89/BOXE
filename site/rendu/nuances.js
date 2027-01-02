/* The programs of the graphics chip (GLSL). Nuances -> { marks(material, uniforms, kind): what the punches
   leave on the skin, the top and the gloves, dot(uH, glow): a drop or a flash, wall(uniforms): the public,
   beam(uniforms), mist(uH): light and smoke of the entrance }.
   Only for ring.js and what it draws */
const Nuances = (() => {
  const NOISE = `
float h3(vec3 p) { p = fract(p*.3183+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float ns(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f*f*(3.-2.*f);
  return mix(
    mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y),
    mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y),
    f.z);
}
`;
  /* the swelling lifts the skin; the eyelid comes down */
  const SWELL = `
if (position.z > .78 && position.y < 0.) for (int i = 0; i < 6; i++) {
  float R = i == 2 ? .016 : i == 3 ? .017 : .021, H = i == 2 ? .008 : i == 3 ? .011 : .0175;
  vec3 c = uZ[i];
  if (i < 2) c.z -= .006;
  vec3 d = position-c;
  transformed += normalize(normal+vec3(0., -.6, 0.))*H*uA[i].x*exp(-dot(d, d)/(R*R));
  if (i < 2) {
    vec3 e = position-uZ[i];
    transformed.z -= e.z*.8*smoothstep(.15, .9, uA[i].x)*exp(-dot(e.xz, e.xz)/(.0135*.0135));
  }
}`;
  /* and the light follows it */
  const SWELL_NORMAL = `
if (position.z > .78 && position.y < 0.) for (int i = 0; i < 6; i++) {
  float R = i == 2 ? .016 : i == 3 ? .017 : .021, H = i == 2 ? .008 : i == 3 ? .011 : .0175;
  vec3 c = uZ[i];
  if (i < 2) c.z -= .006;
  vec3 d = position-c;
  objectNormal += 2.*H*uA[i].x*exp(-dot(d, d)/(R*R))/(R*R)*(d-normal*dot(d, normal));
}
objectNormal = normalize(objectNormal);`;
  const COLOR = {
    skin: `
if (vR.z > .74 && vR.y < .02) {
  float n = ns(vR*70.), n2 = ns(vR*240.);
  /* red, then blue */
  for (int i = 0; i < 6; i++) {
    vec3 d = vR-uZ[i];
    float R = i < 2 ? .024 : i == 2 ? .017 : i == 3 ? .02 : .026,
      g = exp(-dot(d, d)/(R*R))*(.65+.7*n), b = uA[i].y;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.05, .42, .38), clamp(g*b*1.6, 0., .85));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.42, .2, .36),
      clamp(g*smoothstep(.25, .85, b)*1.5, 0., .9));
  }
  /* blood: the cut and the trickle under it; two for the nose */
  for (int i = 0; i < 6; i++) {
    float a = uA[i].z, L = uA[i].w;
    if (a < .03) continue;
    for (int k = 0; k < 2; k++) {
      float sd = k == 0 ? 1. : -1.;
      if (i != 2 && k == 1) continue;
      vec3 c = uZ[i];
      float o = c.x > 0. ? 1. : -1.;
      if (i < 2) c += vec3(o*.006, 0., .019);
      else if (i == 2) c += vec3(sd*.0075, 0., -.011);
      else if (i == 3) c += vec3(.012, 0., -.001);
      float down = c.z-vR.z, len = .012+.105*L*(k == 0 ? 1. : .55),
        w = (.0016+.0034*a)*(1.-.45*clamp(down/len, 0., 1.)),
        x = vR.x-c.x-(ns(vec3(vR.z*55., float(i)*7.+float(k)*3., 1.))-.5)*.011*smoothstep(0., .02, down)
          -(i < 2 ? o*down*.12 : 0.),
        m = smoothstep(w, w*.55, abs(x)+n2*.0012)*step(0., down)*smoothstep(len, len*.93, down);
      vec2 q = (vR-c).xz;
      m = max(m, smoothstep(.004+.006*a, .002+.003*a, length(q*vec2(i < 2 ? .6 : 1., 1.35))+n2*.003));
      m = max(m, .55*a*smoothstep(.62, .74, n)*exp(-dot(q, q)/(.022*.022)));
      wet = max(wet, m*step(vR.y, -.03));
    }
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .006, .006), wet*.93);
}`,
    top: `
{
  float n = .6*ns(vR*38.)+.4*ns(vR*130.);
  wet = uS*smoothstep(.02, -.06, vR.y)*smoothstep(.48, .74, vR.z)*exp(-vR.x*vR.x/.012);
  wet = smoothstep(.62, .5, n+.5-.85*wet-.02);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10, .004, .004), wet*.92*step(.02, uS));
}`,
    /* boxing boots: laces on the tongue, a band at the top. uF: ankle (x, y), way of the toes; uG: height of
       the top, of the lace nearest to the toes, along the foot ; uT: colour of the trim */
    boot: `
{
  vec2 d = vec2(abs(vR.x), vR.y)-uF.xy;
  float f = dot(d, uF.zw), u = d.x*uF.w-d.y*uF.z, q = vR.z-f, px = fwidth(q)+.0006;
  float front = step(.012, f)*smoothstep(uG.y-.002, uG.y+.002, q);
  float tongue = front*smoothstep(.0225, .021, abs(u));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*.72, tongue);
  float r = fract(q/.026), k = abs(u)/.019*.5;
  float lace = min(abs(r-.5-k+.25), abs(r-.5+k-.25))*.026;
  lace = smoothstep(.0021+px, .0021-px*.5, lace)*smoothstep(.0205, .0185, abs(u))*front*step(vR.z, uG.x-.014);
  diffuseColor.rgb = mix(diffuseColor.rgb, uT, lace);
  diffuseColor.rgb = mix(diffuseColor.rgb, uT, smoothstep(uG.x-.0125, uG.x-.0115, vR.z));
  diffuseColor.rgb *= .94+.12*ns(vR*90.);
}`,
    glove: `
{
  float n = .6*ns(vR*45.)+.4*ns(vR*160.);
  wet = smoothstep(.74-.42*uS, .66-.42*uS, 1.-n)*step(.01, uS);
  wet = uS*smoothstep(.5, .62, n+.18*uS);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10, .003, .003), wet*.85);
}`,
  };
  /* The marks of the punches are painted and swollen by the graphics chip, in the place of the body at
     rest (x: his left, -y: front, z: up). kind: skin, top or glove. uZ: zones, uA: swelling, bruise, blood,
     length of the trickle, uS: blood on the clothes */
  function marks(mat, u, kind) {
    const skin = kind === 'skin',
      boot = kind === 'boot',
      after = (name, text) => [`#include <${name}>`, `#include <${name}>\n${text}`];
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader =
        'varying vec3 vR;\n' +
        (skin ? 'uniform vec3 uZ[6]; uniform vec4 uA[6]; uniform float uSide;\n' : '') +
        s.vertexShader
          .replace(...after('begin_vertex', ' vR = position;' + (skin ? SWELL : '')))
          .replace(...after('beginnormal_vertex', skin ? SWELL_NORMAL : ''));
      s.fragmentShader =
        'varying vec3 vR;\n' +
        NOISE +
        (skin ? 'uniform vec3 uZ[6]; uniform vec4 uA[6];' : '') +
        (boot ? 'uniform vec4 uF; uniform vec2 uG; uniform vec3 uT;' : '') +
        'uniform float uS; float wet = 0.;\n' +
        s.fragmentShader
          .replace(...after('color_fragment', COLOR[kind]))
          .replace(
            ...after(
              'roughnessmap_fragment',
              ` roughnessFactor = mix(roughnessFactor, .22, clamp(wet, 0., 1.)*${kind === 'top' ? '.3' : '1.'});`,
            ),
          )
          /* a light from behind does not burn the edge of the skin white */
          .replace(
            ...after(
              'lights_fragment_end',
              skin
                ? ' reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.07+.9*wet));'
                : '',
            ),
          );
    };
    mat.customProgramCacheKey = () => 'marks-' + kind;
  }
  /* a round point of the size of a real thing. uH: pixels for one metre at one metre; glow: a flash */
  const dot = (uH, glow) =>
    new THREE.ShaderMaterial({
      uniforms: { uH },
      transparent: true,
      depthWrite: false,
      blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `
attribute vec4 rgba; attribute float size; varying vec4 vC; uniform float uH;
void main() {
  vC = rgba;
  vec4 p = modelViewMatrix*vec4(position, 1.);
  gl_Position = projectionMatrix*p;
  gl_PointSize = max(size > 0. ? 1.6 : 0., size*uH/-p.z);
}`,
      fragmentShader: glow
        ? `
varying vec4 vC;
void main() {
  vec2 q = gl_PointCoord-.5;
  float l = length(q),
    a = exp(-l*l*60.)+.35*exp(-l*l*14.)*smoothstep(.5, .2, l)
      +.5*(exp(-abs(q.y)*70.)*smoothstep(.5, 0., abs(q.x))+exp(-abs(q.x)*70.)*smoothstep(.5, 0., abs(q.y)));
  gl_FragColor = vec4(vC.rgb, vC.a*a);
}`
        : `
varying vec4 vC;
void main() {
  float l = length(gl_PointCoord-.5);
  gl_FragColor = vec4(vC.rgb, vC.a*(vC.a < .2 ? smoothstep(.5, 0., l) : smoothstep(.5, .3, l)));
}`,
    });
  /* the painted public sways. t: its picture, uT: clock, uX: how lively */
  const wall = uniforms =>
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms,
      vertexShader: `
varying vec2 u;
void main() { u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`,
      fragmentShader: `
uniform sampler2D t; uniform float uT, uX; uniform vec3 uD; varying vec2 u;
void main() {
  /* the door of the tunnel: half its width, its top, open or not */
  if (uD.z > .5 && abs(fract(u.x+.5)-.5) < uD.x && u.y < uD.y) discard;
  vec2 q = vec2(u.x*3., u.y);
  q.y -= (.0025+.02*uX)*(sin(q.x*190.+uT*(2.+5.*uX))*sin(q.x*67.-uT*1.7))+.012*uX;
  q.x += .0012*sin(uT*.9+u.y*40.);
  vec3 c = texture2D(t, q).rgb*(.8+.5*uX)*smoothstep(1., .72, u.y);
  gl_FragColor = vec4(c, 1.);
}`,
    });
  /* a cone of light seen in smoke: soft on its edges, it fades on the way down and close to
     the eye. uC: colour, uA: strength */
  const beam = uniforms =>
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
varying vec2 u; varying vec3 vN, vE;
void main() {
  u = uv;
  vec4 p = modelViewMatrix*vec4(position, 1.);
  vN = normalMatrix*normal; vE = -p.xyz;
  gl_Position = projectionMatrix*p;
}`,
      fragmentShader: `
uniform vec3 uC; uniform float uA, uT; varying vec2 u; varying vec3 vN, vE;
${NOISE}
void main() {
  vec3 w = vec3(cos(u.x*6.283)*1.5, sin(u.x*6.283)*1.5, u.y*5.+uT*.22);
  float e = abs(dot(normalize(vN), normalize(vE))), s = smoothstep(.2, .8, .65*ns(w)+.35*ns(w*2.7+uT*.1));
  gl_FragColor = vec4(uC, uA*pow(e, 2.2)*pow(u.y, 1.5)*(.35+.95*s)*smoothstep(1.5, 5., vE.z));
}`,
    });
  /* smoke: wide spots torn by noise, which turn slowly. They fade close to the eye and towards the floor
     (height uF) instead of being cut by it; the light that follows him, at uP, whitens them */
  const mist = (uH, uT, uP, uF) =>
    new THREE.ShaderMaterial({
      uniforms: { uH, uT, uP, uF },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `
attribute vec4 rgba; attribute float size; varying vec4 vC; varying float vS; varying vec2 vY;
uniform float uH, uF; uniform vec3 uP;
void main() {
  vec4 p = modelViewMatrix*vec4(position, 1.);
  vec3 d = position-uP;
  vC = rgba; vC.rgb = mix(vC.rgb, vec3(1., .93, .8), .75*exp(-dot(d, d)/1.6));
  vC.a *= smoothstep(.5, 2., -p.z);
  vS = size*37.;
  gl_Position = projectionMatrix*p;
  gl_PointSize = min(size*uH/-p.z, 480.);
  vY = vec2(position.y-uF, gl_PointSize*-p.z/uH);
}`,
      fragmentShader: `
varying vec4 vC; varying float vS; varying vec2 vY; uniform float uT;
${NOISE}
void main() {
  vec2 q = gl_PointCoord-.5;
  float l = length(q);
  if (l > .5) discard;
  vec2 w = q+.16*vec2(ns(vec3(q*3.+vS, uT*.2)), ns(vec3(q*3.-vS, uT*.2)));
  float n = .6*ns(vec3(w*4.5+vS, uT*.28+vS))+.4*ns(vec3(w*11.-vS, uT*.45)),
    a = smoothstep(.5, .05, l);
  a *= vC.a*smoothstep(.3, .8, n)*smoothstep(0., .28, vY.x-q.y*vY.y);
  gl_FragColor = vec4(vC.rgb*a, a*.45);
}`,
    });
  return { marks, dot, wall, beam, mist };
})();
