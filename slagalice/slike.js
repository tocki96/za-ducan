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
#elif KIND == 5
vec3 zvij(vec2 p, float w, float sc, float gust, uint u){ vec2 q = p * sc; ivec2 b = ivec2(floor(q - .5)); vec3 s = vec3(0); float pw = w * sc;
  for(int j = 0; j < 4; j++){ ivec2 i = b + ivec2(j & 1, j >> 1); if(h1(i, u) > gust) continue; vec2 d = q - vec2(i) - .25 - .5 * vec2(h1(i, u + 1u), h1(i, u + 2u)); float r = length(d), R = .025 + .09 * pow(h1(i, u + 3u), 3.);
    float t = h1(i, u + 4u); vec3 c = t < .3 ? vec3(1., .78, .55) : t < .6 ? vec3(.68, .82, 1.) : vec3(1.);
    s += c * (smoothstep(R + pw, R * .4, r) + .5 * R * R / (r * r + R * .1) * smoothstep(.5, .1, r) + .7 * R * smoothstep(.4, 0., r) * (exp(-abs(d.x) * 60.) + exp(-abs(d.y) * 60.))) * smoothstep(2., .4, pw); }
  return s; }
vec3 pic(vec2 p, float w){                       // svemir: maglica i zvijezde
  vec2 q = p * 2.6 + vec2(fbm(p * 3., w * 3., 7, 1u), fbm(p * 3. + 9., w * 3., 7, 2u)) * 1.9;
  float a = fbm(q, w * 8., 9, 3u), b = fbm(q * 1.7 + 4., w * 14., 9, 4u), c = fbm(q * 3.1 + 8., w * 25., 8, 5u), e = fbm(p * 90., w * 90., 5, 6u);
  vec3 col = vec3(.03, .035, .09) + vec3(.10, .20, .52) * smoothstep(.35, .75, a) * 1.3;
  col += vec3(.85, .16, .42) * smoothstep(.45, .8, b) * 1.4 + vec3(.05, .62, .62) * smoothstep(.52, .8, c) * smoothstep(.65, .35, b) * 1.3 + vec3(1., .62, .25) * pow(smoothstep(.42, .85, a * .6 + b * .5), 2.) * 1.5;
  col *= 1. - .75 * smoothstep(.5, .68, fbm(q * 2.3 + 20., w * 20., 9, 7u)); col *= .72 + .56 * e;
  return 1. - exp(-1.5 * (col + zvij(p, w, 9., .5, 20u) + zvij(p, w, 32., .6, 30u) + zvij(p, w, 110., .55, 40u) * .8));
}
#elif KIND == 6
vec3 pic(vec2 p, float w){                       // mandala: prstenovi latica, svaki drugih boja
  vec2 d = p - vec2(.8, .5); float r = length(d), a = atan(d.y, d.x), sir = .052, k = floor(r / sir), f = fract(r / sir), aa = w / sir * 1.2; int ki = int(k);
  float n = floor(4. + k * 3.) * 2., x = a / 6.2832 * n + .5 * mod(k, 2.); int id = int(mod(floor(x), n)); float g = fract(x) - .5, tip = h1(ivec2(ki, 0), 1u), h = fract(h1(ivec2(ki, 1), 1u) * .35 + k * .19);
  vec3 A = pal(h, vec3(.52, .40, .42), vec3(.42, .34, .36), vec3(0., .33, .62)), B = pal(h + .42, vec3(.62, .52, .48), vec3(.36, .32, .34), vec3(0., .30, .58)), C = pal(h + .2, vec3(.35, .28, .36), vec3(.28, .22, .28), vec3(.1, .4, .7));
  float ga = n * w / 6.2832 / max(r, .01) + .004, ob = tip < .4 ? .47 * sqrt(max(0., 1. - pow(abs(f * 2. - 1.), 2.4))) : tip < .7 ? .48 * (1. - f) + .01 : .47 * sqrt(max(0., f * (2. - f)) * (1. - pow(f, 6.)));
  float s = ob - abs(g); vec3 col = mix(C * (.7 + .5 * f), A * (.75 + .5 * f), smoothstep(-ga, ga, s));
  col = mix(col, B, smoothstep(-ga, ga, s - .09) * .9); col = mix(col, A * .55, smoothstep(-ga, ga, s - .17)); 
  vec2 tk = vec2(g / n * 6.2832 * r / sir, f - .5); float td = length(tk) - .10; col = mix(col, vec3(.98, .90, .72), smoothstep(aa, -aa, td)); col = mix(col, B * .5, smoothstep(aa, -aa, td + .05));
  float zr = abs(fract(x * 2.) - .5) * sir / n * 3.14 * r / sir; float rub = min(f, 1. - f); col = mix(vec3(.97, .86, .60) * (.8 + .3 * sin(x * 25.)), col, smoothstep(.035, .035 + aa, rub));
  col *= .84 + .32 * fbm(p * 130., w * 130., 6, 9u); col *= 1. + .14 * sin(f * 60. + g * 20.) * smoothstep(.12, .02, aa);
  return col * (1.08 - .35 * r);
}
#elif KIND == 7
vec3 pic(vec2 p, float w){                       // pokrivač od krpica: svaki kvadrat drugi uzorak i tkanina
  vec2 q = p * 10.; ivec2 i = ivec2(floor(q)); vec2 f = fract(q) - .5; float pw = w * 10., tip = h1(i, 1u) * 6., b = h1(i, 2u);
  vec3 A = pal(b, vec3(.55, .42, .42), vec3(.38, .30, .32), vec3(0., .30, .60)), B = mix(vec3(.96, .92, .84), pal(b + .35 + .3 * h1(i, 3u), vec3(.50, .45, .45), vec3(.36, .32, .34), vec3(0., .30, .60)), .55 + .45 * step(.4, h1(i, 4u))), D = A * .45;
  float s, n = 3. + floor(h1(i, 5u) * 4.); if(h1(i, 6u) < .5) f = f.yx; vec2 g = fract(f * n) - .5; float gp = pw * n; vec3 col = B;
  if(tip < 1.){ s = abs(f.x) + abs(f.y) - .5; float t = max(abs(f.x), abs(f.y)) - .25; col = mix(A, B, smoothstep(-pw, pw, s)); col = mix(D, col, smoothstep(-pw, pw, t)); col = mix(B, col, smoothstep(-pw, pw, abs(f.x) + abs(f.y) - .22)); }
  else if(tip < 2.){ col = mix(A, B, smoothstep(-gp, gp, length(g) - .3)); col = mix(D, col, smoothstep(-gp, gp, length(g) - .13)); }
  else if(tip < 3.){ float a = atan(f.y, f.x), r = length(f), e = .28 + .15 * cos(a * 8.); col = mix(A, B, smoothstep(-pw, pw, r - e)); col = mix(D, col, smoothstep(-pw, pw, r - e * .55)); col = mix(B, col, smoothstep(-pw, pw, r - .08)); }
  else if(tip < 4.){ float t = abs(fract((f.x + f.y) * n) - .5) - .25; col = mix(A, B, smoothstep(-gp, gp, t)); col = mix(D, col, smoothstep(-gp, gp, abs(t + .18) - .03)); }
  else if(tip < 5.){ vec2 v = abs(g); col = mix(A, B, smoothstep(-gp, gp, v.x + v.y - .42)); col = mix(D, col, smoothstep(-gp, gp, min(v.x, v.y) + .0 - .06 + step(.42, v.x + v.y))); }
  else { float t = max(abs(f.x), abs(f.y)) * 2. * n; col = mix(mix(A, D, step(.6, h1(ivec2(int(t), i.x), 7u))), B, smoothstep(.5 - gp * 2., .5 + gp * 2., abs(fract(t) - .5) * 2.)); }
  float tk = smoothstep(.02, .006, w * 6.); vec2 z = p * 700.; col *= mix(1., .86 + .14 * (sin(z.x * 2.) * sin(z.y * 2.)) + .1, smoothstep(.9, .3, w * 700. * .7));
  vec2 e = .5 - abs(fract(q) - .5); float ru = min(e.x, e.y), uz = e.x < e.y ? q.y : q.x; col *= .62 + .38 * smoothstep(0., .07, ru);
  col = mix(col, vec3(.98, .96, .90), smoothstep(pw, -pw, abs(ru - .075) - .009) * smoothstep(.25, .35, abs(fract(uz * 14.) - .5) + .02));
  return col * (.80 + .4 * fbm(p * 24., w * 24., 7, 8u));
}
#elif KIND == 8
vec3 pic(vec2 p, float w){                       // valovi: japanske ljuske koje mijenjaju boju preko slike
  float sc = 15.; vec2 q = p * vec2(sc, sc * 2.); float pw = w * sc; vec3 col = vec3(0); float reg = fbm(p * 2.6, w * 3., 5, 1u);
  for(int k = 0; k < 4; k++){                    // ljuske odozdo prekrivaju gornje
    float red = floor(q.y) + 2. - float(k), pom = .5 * mod(red, 2.), cx = floor(q.x + pom) + .5 - pom; vec2 d = vec2(q.x - cx, (q.y - red - 0.) * .5); float r = length(d); if(r > .5 + pw) continue;
    ivec2 id = ivec2(int(floor(cx * 2.)), int(red)); float h = reg * 1.7 + h1(id, 2u) * .22 + p.y * .35; vec3 A = pal(h, vec3(.48, .46, .52), vec3(.42, .32, .34), vec3(.02, .22, .42)), B = mix(vec3(.97, .94, .86), A, .12), D = A * .35;
    float n = 4. + floor(h1(id, 3u) * 3.), t = r * 2. * n; vec3 c = mix(mod(floor(t), 2.) < 1. ? A : B, .5 * (A + B), smoothstep(.3, 1., pw * n)); if(h1(id, 4u) < .3 && floor(t) == n - 2.) c = D;
    float an = atan(d.x, -d.y); if(h1(id, 5u) < .4 && floor(t) == n - 1.) c = mix(c, D, smoothstep(.1, -.1, cos(an * 26.)) * smoothstep(.3, .1, pw * 4.));
    c = mix(c, D, smoothstep(.04, .0, abs(fract(t + .5) - .5) / n) * .6); c *= .8 + .45 * fbm(vec2(an * 9., r * 60.) + vec2(id), pw * 60., 5, 6u); c *= 1. - .3 * smoothstep(.3, .5, r);
    return c * (.86 + .25 * fbm(p * 90., w * 90., 5, 7u)); }
  return col;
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
