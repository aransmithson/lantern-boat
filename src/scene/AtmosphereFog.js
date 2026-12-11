import * as THREE from 'three';

export const FOG_COLOR = new THREE.Color(0x182b3b);
export const FOG_DENSITY = 0.0215;
// Moon positioned in upper-left forward sky cleanly above the canopy silhouette
export const MOON_DIRECTION = new THREE.Vector3(-0.14, 0.30, -0.944).normalize();
export const SUN_DIRECTION = MOON_DIRECTION;

export const ATMOSPHERE_UNIFORMS = {
  uMoonDir: { value: MOON_DIRECTION.clone() },
  uHorizonColor: { value: FOG_COLOR.clone() },
  uMidSkyColor: { value: new THREE.Color(0x0b1726) },
  uZenithColor: { value: new THREE.Color(0x040914) },
  uMoonHaloColor: { value: new THREE.Color(0x7ca9d6) },
  uBlushColor: { value: new THREE.Color(0x47243a) },
  uFogDensity: { value: FOG_DENSITY }
};

/**
 * Shared GLSL sky & aerial-perspective fog function used identically by:
 * 1) The sky dome
 * 2) The planar reflective water shader
 * 3) All world materials (trunks, canopies, fronds, lily pads, moss)
 *
 * Because every surface fogs in Linear space toward the EXACT sky color along its
 * view ray (before ACES tone-mapping and sRGB conversion), distant trees dissolve
 * 100% invisibly into the night sky and horizon mist with zero flat-grey cutouts.
 */
export const SKY_COLOR_GLSL = /* glsl */ `
uniform vec3 uMoonDir;
uniform vec3 uHorizonColor;
uniform vec3 uMidSkyColor;
uniform vec3 uZenithColor;
uniform vec3 uMoonHaloColor;
uniform vec3 uBlushColor;
uniform float uFogDensity;

vec3 computeNightSkyColor(vec3 viewDir) {
  vec3 dir = normalize(viewDir);
  float h = clamp(dir.y, -0.25, 1.0);

  vec3 col = mix(uHorizonColor, uMidSkyColor, smoothstep(0.02, 0.34, h));
  col = mix(col, uZenithColor, smoothstep(0.28, 0.88, h));

  // Subtle plum-rose glow hovering near low canopy mist
  float horizonBand = exp(-pow((h - 0.07) * 7.0, 2.0));
  col = mix(col, uBlushColor, horizonBand * 0.22);

  // Atmospheric silver-blue moonlit halo & mist scattering
  float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
  float wideGlow = pow(moonDot, 4.5) * 0.28;
  float auraGlow = pow(moonDot, 24.0) * 0.44;
  float tightGlow = pow(moonDot, 105.0) * 0.56;
  col += uMoonHaloColor * (wideGlow + auraGlow + tightGlow);

  // Smooth horizon mist bank right at water level (matches water & trunk bases identically for h <= 0)
  col = mix(uHorizonColor + uMoonHaloColor * (wideGlow * 0.65), col, smoothstep(0.01, 0.14, h));
  return col;
}

float computeAerialFogFactor(vec3 worldPos, vec3 camPos) {
  float rawDist = length(worldPos - camPos);
  // Keep boat and closest foreground crystal-clear, then ramp smoothly into dense mist
  float fogDist = max(0.0, rawDist - 9.0);
  // Gentle extra mist density hugging the water surface & lower trunks
  float lowMist = 1.0 + 0.34 * exp(-max(0.0, worldPos.y) * 0.16);
  float effDist = fogDist * lowMist;
  float factor = 1.0 - exp(-pow(uFogDensity * effDist, 2.0));
  // Guarantee complete 100% invisibility well before outer chunk streaming radius (~145m)
  float hardFade = smoothstep(82.0, 124.0, rawDist);
  return clamp(max(factor, hardFade), 0.0, 1.0);
}
`;

/**
 * Patches any Three.js MeshStandardMaterial / MeshLambertMaterial to use our
 * sky-matched linear aerial fog (applied BEFORE tone-mapping & colorspace conversion)
 * instead of Three.js's flat post-tonemap fogColor.
 */
export function applyAtmosphericFog(material, extraOnBeforeCompile = null) {
  material.fog = false;
  const prevCompile = extraOnBeforeCompile;

  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);

    Object.assign(shader.uniforms, ATMOSPHERE_UNIFORMS);

    shader.vertexShader =
      `varying vec3 vAerialWorldPos;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
        #include <worldpos_vertex>
        vAerialWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );

    shader.fragmentShader =
      `varying vec3 vAerialWorldPos;\n${SKY_COLOR_GLSL}\n` +
      shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
        vec3 aerialViewDir = normalize(vAerialWorldPos - cameraPosition);
        vec3 aerialFogCol = computeNightSkyColor(aerialViewDir);
        float aerialFogFactor = computeAerialFogFactor(vAerialWorldPos, cameraPosition);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, aerialFogCol, aerialFogFactor);
        #include <tonemapping_fragment>
        `
      );
  };

  material.customProgramCacheKey = () =>
    `aerial-fog-${material.type}-${extraOnBeforeCompile ? 'wind' : 'std'}`;
}
