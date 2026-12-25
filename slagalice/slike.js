/* Program za grafički procesor. Oblik dijelova i ugrađene slike računaju se za svaku točku ekrana,
   pa je slika oštra i kad je 10 000 puzli; fotografija nema toliko točaka. */
window.Sjencila = (() => {
const VS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec2 aC; layout(location=1) in vec2 aP;
uniform vec4 uReg; uniform vec2 uCam, uView, uOff; uniform float uS; uniform vec2 uN; uniform int uMode;
out vec2 l; flat out ivec2 c;
void main(){
  vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)), w;
  if(uMode == 2){ gl_Position = vec4(q * 2. - 1., 0, 1); l = q * uN; c = ivec2(0); return; }
  if(uMode == 1 || uMode == 3){ l = mix(uReg.xy - .5, uReg.zw + .5, q); w = l; c = ivec2(0); }
  else { l = (q - .5) * 1.56; w = aP + uOff + l; c = ivec2(aC); }
  vec2 s = (w - uCam) * uS / uView * 2.;
  gl_Position = vec4(s.x, -s.y, 0, 1);
}`;
const FS = kind => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define KIND ${kind}
in vec2 l; flat in ivec2 c; out vec4 o;
uniform vec4 uReg; uniform vec2 uN; uniform float uS, uGhost, uShadow; uniform int uMode; uniform uint uSeed; uniform sampler2D uT;
uint hu(ivec2 p, uint k){ uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u + k * 2246822519u + uSeed * 3266489917u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; h *= 2654435769u; return h ^ (h >> 15); }
float h1(ivec2 p, uint k){ return float(hu(p, k) >> 8) / 16777216.; }
float vn(vec2 p, uint k){ vec2 f = fract(p); ivec2 i = ivec2(floor(p)); f = f * f * (3. - 2. * f);
  return mix(mix(h1(i, k), h1(i + ivec2(1, 0), k), f.x), mix(h1(i + ivec2(0, 1), k), h1(i + ivec2(1, 1), k), f.x), f.y); }
/* sitni detalji se gase kad su manji od točke ekrana */
float fbm(vec2 p, float w, int n, uint k){ float a = .5, s = 0.; for(int i = 0; i < n; i++){ float v = smoothstep(1., .35, w); s += a * mix(.5, vn(p, k), v); if(v <= 0.){ s += a * .5; break; } p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; w *= 2.; a *= .52; } return s; }
vec3 pal(float t, vec3 a, vec3 b, vec3 d){ return a + b * cos(6.2832 * (t + d)); }
#if KIND == 1
vec3 pic(vec2 p, float w){                       // livada: cvijeće u četiri veličine
  float reg = fbm(p * 3., w * 3., 4, 1u);
  vec3 col = mix(vec3(.05, .19, .10), vec3(.27, .47, .13), fbm(p * vec2(60, 22), w * 60., 5, 2u) * .8 + reg * .3);
  float sc = 150.;
  for(int k = 0; k < 4; k++){
    float pw = w * sc, vis = smoothstep(.7, .25, pw); vec2 q = p * sc; ivec2 b = ivec2(floor(q - .5));
    if(vis > 0.) for(int j = 0; j < 4; j++){
      ivec2 i = b + ivec2(j & 1, j >> 1); uint u = uint(k) * 8u + 10u;
      if(h1(i, u) > .74) continue;
      vec2 d = q - vec2(i) - .25 - .5 * vec2(h1(i, u + 1u), h1(i, u + 2u));
      float R = .3 + .4 * h1(i, u + 3u), r = length(d), n = 5. + floor(h1(i, u + 4u) * 5.), a = atan(d.y, d.x) + h1(i, u + 5u) * 6.28;
      float pt = abs(cos(a * n * .5)), e = R * (.55 + .45 * sqrt(pt)), aa = pw * 1.2 + .004;
      float t = fract(vn((vec2(i) + .5) / sc * 4., 3u) * 1.5 + h1(i, u + 6u) * .33);
      vec3 pc = t < .2 ? vec3(.86, .13, .16) : t < .38 ? vec3(.98, .72, .10) : t < .55 ? vec3(.84, .82, .77) : t < .72 ? vec3(.47, .28, .78) : t < .86 ? vec3(.20, .42, .85) : vec3(.94, .42, .62);
      col = mix(col, col * .45, vis * .7 * smoothstep(e + .12, e - .02, length(d - vec2(.04, .07))));
      pc *= .62 + .5 * smoothstep(0., R, r) + .12 * cos(a * n * 3.) * smoothstep(.2, .02, pw) - .22 * (1. - pt);
      pc = mix(pc, h1(i, u + 7u) < .5 ? vec3(.93, .66, .10) : vec3(.24, .13, .08), smoothstep(R * .27 + aa, R * .27 - aa, r) * (.8 + .2 * cos(r * 90.)));
      pc *= 1. + .16 * sin(a * n * 11. + r * 9.) * smoothstep(.1, .01, pw) * smoothstep(.1, .4, r);
      col = mix(col, pc, vis * smoothstep(e + aa, e - aa, r));
    }
    sc *= .42;
  }
  return col * (.78 + .5 * reg) * (.66 + .68 * fbm(p * 95., w * 95., 6, 4u));
}
#elif KIND == 2
vec3 pic(vec2 p, float w){                       // planine i jezero u sumrak
  float lake = .73, m = 1.; vec2 q = p;
  if(p.y > lake){ m = 0.; float z = p.y - lake; q.y = lake - z * 1.25; q.x += (fbm(vec2(p.x * 14., p.y * 170.), w * 170., 4, 30u) - .5) * (.015 + z * .16); }
  vec2 sun = vec2(1.08, .37); float ds = length(q - sun);
  vec3 col = mix(vec3(.13, .18, .42), vec3(.98, .55, .30), smoothstep(0., .52, q.y));
  col += vec3(.9, .45, .15) * exp(-ds * 5.) * .6; col = mix(col, vec3(1., .93, .70), smoothstep(.045 + w, .045 - w, ds));
  float cl = fbm(q * vec2(4., 13.) + fbm(q * 9., w * 9., 4, 31u), w * 13., 8, 32u);
  col = mix(col, mix(vec3(.42, .25, .46), vec3(1., .74, .52), smoothstep(.45, .8, cl + .2 * exp(-ds * 3.))), smoothstep(.44, .7, cl) * .85);
  for(int k = 0; k < 6; k++){
    float f = float(k), fr = 2.2 + f * 1.1, H = .33 + f * .068;
    float y = H - (fbm(vec2(q.x * fr + f * 9., f), w * fr, 9, 40u + uint(k)) - .5) * (.42 - f * .055);
    if(k > 3){ float T = k == 4 ? 210. : 95., id = floor(q.x * T), fx = abs(fract(q.x * T) - .5) * 2.; y -= (1. - fx) * (.6 + .9 * h1(ivec2(int(id), k), 50u)) / T * 1.3; }
    float cov = smoothstep(-w, w, q.y - y); if(cov <= 0.) continue;
    float dep = q.y - y, tx = fbm(q * vec2(46., 70.) + f * 5., w * 70., 7, 60u + uint(k));
    vec3 rock = mix(vec3(.62, .40, .52), vec3(.045, .10, .13), pow(f / 5., .75));
    rock *= .55 + .95 * tx; rock += vec3(.55, .25, .12) * (1. - f / 5.) * smoothstep(.45, .75, fbm(q * vec2(24, 34) + dep * 30., w * 34., 5, 70u)) * .55;
    if(k < 3) rock = mix(rock, vec3(.96, .80, .78), smoothstep(.09, 0., dep + (tx - .5) * .14) * smoothstep(.48, .36, q.y));
    rock = mix(rock, vec3(.93, .58, .45), (1. - f / 5.) * .35 * smoothstep(0., .2, dep));
    col = mix(col, rock, cov);
  }
  if(m < .5){ float r = fbm(vec2(p.x * 40., p.y * 420.), w * 420., 4, 80u); col = col * (.62 + .45 * r) + vec3(.02, .04, .08); col += vec3(1., .65, .35) * smoothstep(.62, .8, r) * exp(-abs(p.x - sun.x) * 7.) * .7; }
  return col;
}
#elif KIND == 3
vec3 vor(vec2 p, uint k, out ivec2 id){ ivec2 b = ivec2(floor(p)); float a = 9., e = 9.; id = b; vec2 r = vec2(0), s = r;
  for(int j = 0; j < 9; j++){ ivec2 i = b + ivec2(j % 3 - 1, j / 3 - 1); vec2 v = vec2(i) + .1 + .8 * vec2(h1(i, k), h1(i, k + 1u)) - p; float d = dot(v, v);
    if(d < a){ e = a; s = r; a = d; r = v; id = i; } else if(d < e){ e = d; s = v; } }
  return vec3(dot(.5 * (r + s), normalize(s - r + 1e-6)), sqrt(a), 0); }
vec3 pic(vec2 p, float w){                       // vitraž: velika stakla od malih stakalaca
  ivec2 A, B; vec2 d = p - vec2(.8, .5); vec3 a = vor(p * 11., 1u, A), b = vor(p * 62., 5u, B);
  float t = length(d) * 1.3 + .12 * sin(atan(d.y, d.x) * 8.) + h1(A, 9u) * .42;
  vec3 col = pal(t, vec3(.52, .42, .45), vec3(.46, .38, .42), vec3(0., .28, .58));
  col *= .62 + .7 * mix(.5, h1(B, 11u), smoothstep(.9, .3, w * 62.)); col += (vec3(h1(B, 12u), h1(B, 13u), h1(B, 14u)) - .5) * .24 * smoothstep(.9, .3, w * 62.);
  col *= .8 + .45 * fbm(p * vec2(160, 210), w * 210., 4, 20u); col *= 1.1 - .35 * b.y;
  col = mix(vec3(.06, .06, .08), col, mix(.86, smoothstep(.03, .05 + w * 62., b.x), smoothstep(.6, .15, w * 62.)));
  return mix(vec3(.03, .03, .045), col, smoothstep(.03, .045 + w * 11., a.x));
}
#elif KIND == 4
vec3 pic(vec2 p, float w){                       // mramor: iskrivljene pruge boja
  vec2 q = vec2(fbm(p * 3., w * 3., 8, 1u), fbm(p * 3. + 5.2, w * 3., 8, 2u));
  vec2 r = vec2(fbm(p * 4. + 4.5 * q, w * 14., 8, 3u), fbm(p * 4. + 4.5 * q + 8.3, w * 14., 8, 4u));
  float f = fbm(p * 5. + 5. * r, w * 40., 9, 5u);
  vec3 col = pal(f * 2.3 + q.x * 1.2, vec3(.50, .46, .46), vec3(.44, .36, .36), vec3(.02, .16, .34));
  col = mix(col, vec3(.05, .16, .30), smoothstep(.45, .75, r.x) * .75); col = mix(col, vec3(.97, .90, .74), smoothstep(.57, .74, r.y) * .8);
  float v = abs(fract(f * 14.) - .5) * 2.; return col * (.72 + .5 * mix(.5, v, smoothstep(.02, .004, w)));
}
#endif
vec3 image(vec2 g, float ppu){                   // g: mjesto na slici u dijelovima, ppu: točaka ekrana po dijelu
#if KIND == 0
  vec2 ts = vec2(textureSize(uT, 0)); return textureLod(uT, g / uN, max(0., log2(ts.x / uN.x / ppu))).rgb;
#else
  return clamp(pic(g / uN.y, 1. / uN.y / ppu), 0., 1.);
#endif
}
/* Spoj na rubu: smjer jezička, pomak i veličina ovise samo o rubu, pa oba susjeda dobiju isti oblik. */
float tab(vec2 q, ivec2 e, uint k, out bool plus){
  plus = h1(e, k) < .5; if(!plus) q.x = -q.x; q.y -= (h1(e, k + 1u) - .5) * .26; float z = .85 + .25 * h1(e, k + 2u); q /= z;
  float a = length((q - vec2(.135, 0)) * vec2(1.1, 1.)) - .093; vec2 b = abs(q - vec2(.045, 0)) - vec2(.06, .042);
  float s = length(max(b, 0.)) + min(max(b.x, b.y), 0.), h = max(.045 - abs(a - s), 0.) / .045;
  return (min(a, s) - h * h * .01125) * z;
}
float shape(vec2 p){
  vec2 b = abs(p) - .5; float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.), cut = 9., t; bool u; ivec2 n = ivec2(uN);
  if(c.x < n.x - 1){ t = tab(p - vec2(.5, 0), c, 90u, u); if(u) d = min(d, t); else cut = min(cut, t); }
  if(c.x > 0){ t = tab(p + vec2(.5, 0), c - ivec2(1, 0), 90u, u); if(!u) d = min(d, t); else cut = min(cut, t); }
  if(c.y < n.y - 1){ t = tab(p.yx - vec2(.5, 0), c, 95u, u); if(u) d = min(d, t); else cut = min(cut, t); }
  if(c.y > 0){ t = tab(p.yx + vec2(.5, 0), c - ivec2(0, 1), 95u, u); if(!u) d = min(d, t); else cut = min(cut, t); }
  return max(d, -cut);
}
void main(){
  if(uMode == 2){ o = vec4(image(l, uS), 1); return; }
  if(uMode == 3){                                 // plato: siva ploča sa zaobljenim rubom
    vec2 h = (uReg.zw - uReg.xy) * .5; float R = min(1.5, 22. / uS); vec2 q = abs(l - uReg.xy - h) - h + R; float d = (length(max(q, 0.)) - R) * uS;
    float a = clamp(.5 - d, 0., 1.), e = smoothstep(-4.5, -3.5, d);
    o = vec4(mix(vec3(.335, .36, .40) + (h1(ivec2(floor(l * 40.)), 7u) - .5) * .02 * smoothstep(20., 60., uS), vec3(.50, .53, .58), e) * a, a); return;
  }
  if(uMode == 1){
    bool in_ = all(greaterThan(l, uReg.xy)) && all(lessThan(l, uReg.zw));
    if(!in_){ vec2 q = max(uReg.xy - l, l - uReg.zw); if(max(q.x, q.y) * uS > 3.) discard; o = vec4(.72, .75, .8, 1); return; }
    vec3 b = vec3(.13, .14, .16); o = vec4(uGhost > 0. ? mix(b, image(l, uS), uGhost) : b, 1); return;
  }
  float d = uS < 7. ? max(abs(l.x), abs(l.y)) - .5 : shape(l), a = clamp(.85 - d * uS, 0., 1.);
  if(uShadow > 0.){ o = vec4(0, 0, 0, uShadow * smoothstep(.07, -.05, d)); return; }
  vec2 g = vec2(dFdx(d), dFdy(d)) * uS;
  if(a <= 0.) discard;
  vec3 k = image(vec2(c) + .5 + l, uS);
  float big = smoothstep(9., 30., uS);
  k += dot(g, vec2(-.6, .8)) * smoothstep(-.075, 0., d) * .22 * big; k *= 1. - .3 * big * smoothstep(-1.6, 0., d * uS);
  o = vec4(clamp(k, 0., 1.) * a, a);
}`;
return { VS, FS };
})();
