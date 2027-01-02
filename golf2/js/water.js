// Stylised-physical water: sky reflection + sun glint + depth tint + shoreline foam
import * as THREE from 'three';

export function makeHeightTexture(hole, ppm = 0.5) {
  const b = hole.bounds, m = 400;
  const x0 = b.xmin - m, z0 = b.zmin - m, w = b.xmax - b.xmin + 2 * m, h = b.zmax - b.zmin + 2 * m;
  const W = Math.ceil(w * ppm), H = Math.ceil(h * ppm);
  const d = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) d[j * W + i] = hole.height(x0 + (i + .5) / ppm, z0 + (j + .5) / ppm);
  const t = new THREE.DataTexture(d, W, H, THREE.RedFormat, THREE.FloatType);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { tex: t, rect: new THREE.Vector4(x0, z0, w, h) };
}

export function waterMaterial({ normalTex, heightTex, heightRect, sunDir, level = 0, deep, shallow, foam = 1, scale = 1 }) {
  const mat = new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, tNormal: { value: null }, tHeight: { value: null }, uRect: { value: new THREE.Vector4() },
      uSun: { value: new THREE.Vector3() }, uLevel: { value: level }, uDeep: { value: new THREE.Color(deep) }, uShallow: { value: new THREE.Color(shallow) },
      uSkyZen: { value: new THREE.Color(0x3d78c2) }, uSkyHor: { value: new THREE.Color(0xbfd6ea) }, uSunCol: { value: new THREE.Color(1, 0.93, 0.8) },
      uFoam: { value: foam }, uScale: { value: scale },
    }]),
    vertexShader: `
      varying vec3 vWP;
      #include <fog_pars_vertex>
      void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vWP = wp.xyz; vec4 mv = viewMatrix * wp; gl_Position = projectionMatrix * mv;
        #ifdef USE_FOG
        vFogDepth = -mv.z;
        #endif
      }`,
    fragmentShader: `
      uniform float uTime; uniform sampler2D tNormal; uniform sampler2D tHeight; uniform vec4 uRect; uniform vec3 uSun; uniform float uLevel;
      uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSkyZen; uniform vec3 uSkyHor; uniform vec3 uSunCol; uniform float uFoam; uniform float uScale;
      varying vec3 vWP;
      #include <common>
      #include <fog_pars_fragment>
      vec3 nrm(vec2 p){ return texture2D(tNormal, p).xzy * 2.0 - 1.0; }
      void main(){
        vec2 p = vWP.xz * uScale;
        float t = uTime;
        vec3 n = nrm(p * 0.045 + vec2(t * 0.012, t * 0.007)) + nrm(p * 0.11 - vec2(t * 0.018, -t * 0.011)) * 0.7 + nrm(p * 0.31 + vec2(-t * 0.03, t * 0.02)) * 0.35;
        vec3 V = normalize(cameraPosition - vWP);
        float dist = length(cameraPosition - vWP);
        n = normalize(vec3(n.x, 3.2 + dist * 0.004, n.z));
        vec3 R = reflect(-V, n);
        float up = clamp(R.y, 0.0, 1.0);
        vec3 sky = mix(uSkyHor, uSkyZen, pow(up, 0.55));
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
        // depth from terrain height
        vec2 huv = (vWP.xz - uRect.xy) / uRect.zw;
        float ground = texture2D(tHeight, huv).r;
        if (huv.x < 0.0 || huv.y < 0.0 || huv.x > 1.0 || huv.y > 1.0) ground = uLevel - 30.0;
        float depth = max(uLevel - ground, 0.0);
        vec3 body = mix(uShallow, uDeep, 1.0 - exp(-depth * 0.35));
        // sun glint
        float sp = pow(max(dot(R, normalize(uSun)), 0.0), 380.0) * 6.0 + pow(max(dot(R, normalize(uSun)), 0.0), 40.0) * 0.25;
        vec3 col = mix(body, sky * vec3(0.78, 0.86, 0.95), fres * 0.88) + uSunCol * sp;
        // shoreline foam
        float edge = 1.0 - smoothstep(0.0, 0.55, depth);
        float fn = texture2D(tNormal, p * 0.2 + vec2(t * 0.02, 0.0)).r;
        float foam = edge * smoothstep(0.35, 0.75, fn + sin(depth * 14.0 - t * 1.6) * 0.18) * uFoam;
        col = mix(col, vec3(0.92, 0.95, 0.96), foam * 0.75);
        float alpha = mix(0.82, 1.0, smoothstep(0.0, 2.5, depth));
        alpha = max(alpha, foam);
        alpha *= smoothstep(0.0, 0.06, depth) * 0.9 + 0.1;
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  mat.uniforms.tNormal.value = normalTex; mat.uniforms.tHeight.value = heightTex; mat.uniforms.uRect.value.copy(heightRect); mat.uniforms.uSun.value.copy(sunDir);
  return mat;
}
