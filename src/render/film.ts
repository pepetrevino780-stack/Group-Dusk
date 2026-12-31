// The realistic look draws the scene with its full brightness range and develops it afterwards (src/real/post.ts). Effects
// that write their colour straight to the screen have to be told: these uniforms are shared by all of them.
import * as THREE from 'three';

export const FILM = {
  /** 1 while the scene is drawn for the film; podium, garage and everything else stay as they are. */
  uFilm: { value: 0 },
  /** Toward the sun, its light, and the light of the sky. */
  uFilmSun: { value: new THREE.Vector3(0, 1, 0) },
  uFilmSunC: { value: new THREE.Color() },
  uFilmAir: { value: new THREE.Color() },
  uFilmNoise: { value: null as THREE.Texture | null },
};

/** A stage in that look is loaded: what is made for it now may be made differently. (`uFilm` is only 1 while it is drawn.) */
export const filming = { on: false };

/** The same colour as before, whichever way the picture is made. `mixed`: the shader has multiplied its colour with its opacity already
 *  and calls `film(colour)` itself, before that. */
export function filmed<T extends THREE.ShaderMaterial>(m: T, mixed = false): T {
  m.uniforms['uFilm'] = FILM.uFilm;
  if (mixed) {
    m.fragmentShader = `uniform float uFilm;\nvec3 film(vec3 c) { return uFilm > 0.5 ? pow(max(c, 0.0), vec3(2.2)) * 1.35 : c; }\n${m.fragmentShader}`;
    return m;
  }
  m.fragmentShader = `uniform float uFilm;\n${m.fragmentShader.replace(/\}\s*$/, '  if (uFilm > 0.5) gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.0), vec3(2.2)) * 1.35; // (developing takes some of it away again)\n}')}`;
  return m;
}
