// Gradient sky dome with sun glow and soft fair-weather cumulus.
import * as THREE from 'three';

export function makeSky(sunDir, opts = {}) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uSun: { value: sunDir.clone().normalize() }, uTime: { value: 0 },
      uZen: { value: new THREE.Color(opts.zenith || 0x2f6fc0) }, uHor: { value: new THREE.Color(opts.horizon || 0xc3dbeb) },
      uGround: { value: new THREE.Color(0x8aa6b8) }, uClouds: { value: opts.clouds ?? 1 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      uniform vec3 uSun; uniform float uTime; uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uGround; uniform float uClouds;
      varying vec3 vDir;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++){ s += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir);
        float y = d.y;
        vec3 col = mix(uHor, uZen, pow(clamp(y, 0.0, 1.0), 0.48));
        col = mix(col, uGround, smoothstep(0.0, -0.08, y));
        float sd = max(dot(d, normalize(uSun)), 0.0);
        col += vec3(1.0, 0.86, 0.62) * (pow(sd, 6.0) * 0.18 + pow(sd, 60.0) * 0.35);
        col += vec3(1.0, 0.95, 0.85) * smoothstep(0.9993, 0.9997, sd) * 6.0;
        // cumulus on a flat cloud deck
        if (y > 0.015 && uClouds > 0.0) {
          vec2 uv = d.xz / (y + 0.06) * 0.9 + vec2(uTime * 0.004, uTime * 0.0015);
          float n = fbm(uv * 1.3);
          float cov = smoothstep(0.52, 0.78, n) * smoothstep(0.015, 0.12, y);
          float thick = smoothstep(0.55, 0.95, fbm(uv * 1.3 + vec2(0.35, 0.2)));
          vec3 cl = mix(vec3(1.0, 0.99, 0.97), vec3(0.62, 0.68, 0.76), thick * 0.75);
          cl += vec3(1.0, 0.9, 0.75) * pow(sd, 8.0) * 0.4;
          cl = mix(cl, uHor, smoothstep(0.25, 0.02, y) * 0.6);
          col = mix(col, cl, cov * uClouds * 0.92);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  m.scale.setScalar(opts.radius || 30000); m.frustumCulled = false; m.renderOrder = -10;
  return m;
}
