import * as THREE from 'three'

const WIND = `
attribute vec2 cloth;
uniform float uTime;
/** Le vele si gonfiano e si sgonfiano, le bandiere sventolano. x è il peso della vela, y della bandiera. */
vec3 windy(vec3 p) {
	float phase = modelMatrix[3].x * 0.3 + modelMatrix[3].z * 0.2;
	float breath = sin(uTime * 1.5 + phase) * 0.16 + sin(uTime * 2.7 + phase + p.y * 0.9) * 0.10;
	float flutter = sin(uTime * 6.0 + p.x * 2.2 + p.y * 1.4 + phase) * 0.045;
	p.z += cloth.x * (0.10 + breath + flutter);
	p.x += cloth.y * sin(uTime * 7.0 + p.z * 3.6 + phase) * 0.34;
	p.y += cloth.y * sin(uTime * 4.3 + p.z * 2.4 + phase) * 0.12;
	return p;
}`

/** Materiali di navi e torri, con la stoffa mossa dal vento anche nell'ombra. */
export function createShipMaterials() {
	const time = { value: 0 }
	const wind = (material: THREE.Material) => {
		material.onBeforeCompile = shader => {
			shader.uniforms.uTime = time
			shader.vertexShader = shader.vertexShader
				.replace('#include <common>', `#include <common>\n${WIND}`)
				.replace('#include <begin_vertex>', 'vec3 transformed = windy(position);')
		}
		return material
	}
	return {
		time,
		solid: wind(new THREE.MeshLambertMaterial({ vertexColors: true, shadowSide: THREE.FrontSide })),
		shadow: wind(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.FrontSide })),
	}
}
