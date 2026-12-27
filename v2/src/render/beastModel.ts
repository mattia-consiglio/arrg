import * as THREE from 'three'
import { shipLength } from '../sim/data'
import type { BeastId } from '../sim/types'
import { restingArms, suppleness, TENTACLES, UNIT, type Chain } from './beastRig'
import { blend, clamp, cloud, dim, mix, path, rgb, Sculpture, smooth, type P, type Rgb } from './sculpt'
import { hash, Voxels } from './voxel'


const TAU = Math.PI * 2
const SIDES = [-1, 1]
const BONE = rgb(0xf3ead0)
const INK = rgb(0x0b0a0d)

/** Una pelle con macchie larghe e sfumate tra due colori, più chiara sotto. */
const pelt =
	(a: Rgb, b: Rgb, belly: Rgb, line: number, size = 6) =>
	([x, y, z]: P): Rgb => {
		const c = blend(a, b, smooth(0.35, 0.65, cloud(x / size, y / size, z / size)))
		return blend(belly, c, smooth(line - 1.5, line + 1.5, y + (cloud(x / 2, y / 2, z / 2) - 0.5) * 3))
	}

interface Hide {
	skin: (t: number, back: number) => Rgb
	pale: Rgb
	suckers: number
}

/** I tentacoli di un mostro, con due file di ventose sul ventre. Si muovono uno per uno. */
function tentacles(s: Sculpture, kind: BeastId, { skin, pale, suckers }: Hide) {
	const chains = restingArms(kind)
	TENTACLES[kind]!.forEach(({ thick, club = 0 }, i) => {
		const radius = (t: number) => thick * (1 - t) ** 0.8 + Math.min(0.35, thick * 0.3) + club * Math.exp(-(((t - 0.88) / 0.07) ** 2))
		s.tentacle(i, chains[i], (t, back) => radius(t) * (back < 0 ? 1 - 0.16 * back * back : 1), (t, back) => blend(pale, skin(t, back), smooth(-0.55, -0.15, back)), { gloss: 1.1 })
		for (let n = 0; n < suckers; n++) {
			const t = 0.08 + 0.88 * (n / suckers) ** 0.9
			const r = radius(t)
			s.mounted(i, chains[i], t, () => {
				for (const k of SIDES) s.sucker([0.52 * k * r * 0.88, -0.85 * r * 0.88, 0], [0.52 * k, -0.85, 0], r * 0.33, pale, [0, 0, 0])
			})
		}
	})
}

/** Cirripedi: piccoli coni aperti che crescono addosso ai mostri vecchi. */
function barnacles(s: Sculpture, spots: { at: P; out: P }[]) {
	for (const [i, { at, out }] of spots.entries()) {
		const r = 0.5 + hash(i, 5) * 0.6
		const tip: P = [at[0] + out[0] * r * 1.5, at[1] + out[1] * r * 1.5, at[2] + out[2] * r * 1.5]
		s.limb(t => [mix(at[0], tip[0], t), mix(at[1], tip[1], t), mix(at[2], tip[2], t)], t => r * mix(1, 0.5, t), t => blend(rgb(0x8d8674), rgb(0xe4dcc6), t), { side: [0.3, 0.5, 0.8], sides: 8, steps: 3, grain: 0.5, gloss: 0.2 })
		s.ball(tip, [r * 0.42, r * 0.42, r * 0.42], INK, { res: 4, grain: 0 })
	}
}

/** Un braccio del granchio: anelli di corazza e una chela con due dita che si aprono davvero. */
function claw(s: Sculpture, k: number, { red, dark, cream }: Record<'red' | 'dark' | 'cream', Rgb>) {
	const arm = k > 0 ? 0 : 1
	const chain: Chain = restingArms('crab')[arm]
	const big = k > 0 ? 1.18 : 0.92
	const plate = (t: number) => Math.abs(Math.sin(t * Math.PI * 7))
	s.tentacle(arm, chain, t => 1.75 + 1.05 * plate(t) ** 0.6, (t, back) => blend(dark, blend(cream, red, smooth(-0.8, -0.1, back)), smooth(0.15, 0.5, plate(t))), { sides: 14, steps: 84, gloss: 0.9 })
	const shell = pelt(red, rgb(0xe0602f), cream, -2.6, 4)
	const [top, low] = [1 + arm * 2, 2 + arm * 2]
	const finger = (up: number, bone: number) =>
		s.jointed(([, , z]) => [bone, smooth(4.5, 7.5, z), 0], () => {
			const at = up > 0
				? path([[0, 1.8, 5], [-k * 0.6, 5.4 * big, 10 * big], [-k * 1.8, 2.6 * big, 17 * big]])
				: path([[0, -1.8, 5], [-k * 0.4, -3.2 * big, 10 * big], [-k * 1.6, 0.4 * big, 16 * big]])
			s.mass([-7, up > 0 ? -1 : -9, 1], [7, up > 0 ? 12 : 4, 24], 0.55, m => {
				m.tube(at, t => mix((up > 0 ? 3 : 2.5) * big, 0.45, t), p => blend(shell(p), INK, smooth(12 * big, 16 * big, p[2]) * 0.85), 1, 18)
			}, { gloss: 1 })
			for (let i = 0; i < 6; i++) {
				const [x, y, z] = at(0.34 + i * 0.1)
				const r = mix((up > 0 ? 3 : 2.5) * big, 0.45, 0.34 + i * 0.1)
				s.ball([x, y - up * r * 0.95, z], [0.62, 0.8, 0.62], BONE, { res: 5, grain: 0, gloss: 1 })
			}
		})
	s.mounted(arm, chain, 1, () => {
		s.mass([-8, -8, -4], [8, 8, 13], 0.6, m => m.egg([0, 0, 3.6], [4.3 * big, 4.7 * big, 6 * big], shell), { gloss: 1 })
		finger(1, top)
		finger(-1, low)
		for (let i = 0; i < 5; i++) s.spike([k * 2.4, 3.2, i * 2], [k * 4, 5.2, i * 2.1], 0.75, dark, { tip: rgb(0xd98a5c) })
	})
}

/** Un busto molle si piega dalla vita in su, le braccia restano dove sono. */
const BENDS = ([, y]: P): [number, number, number] => [0, 0, suppleness(y)]

const MODELS: Record<BeastId, (s: Sculpture) => void> = {
	crab: s => {
		const [red, dark, cream] = [rgb(0xc23a22), rgb(0x8e2415), rgb(0xe9b98c)]
		const shell = pelt(red, rgb(0xdb5a30), cream, 0.5)
		s.mass([-19, -5, -18], [19, 16, 15], 0.62, m => {
			m.egg([0, 2.6, -2], [16.5, 7.4, 12], shell)
			m.egg([0, 6.5, -3], [10, 5, 8], shell, 4)
			// I lobi del carapace, divisi da solchi.
			for (const k of SIDES) {
				m.egg([k * 9.5, 5.2, -1], [5.4, 4.4, 6.5], shell, 1.2)
				m.egg([k * 5, 7.4, 4], [3.4, 3, 4], shell, 1)
				m.egg([k * 6, 6.6, -9], [4.6, 3.4, 4], shell, 1.2)
				m.tube(path([[k * 2.6, 11.5, 2], [k * 4.8, 10.6, -3], [k * 3, 9.4, -9]]), () => 0.5, dark, 0.8, 10, true)
				// Orbite degli occhi.
				m.egg([k * 4.6, 6.6, 9.6], [2.2, 2.2, 2.4], dark, 1, true)
			}
			m.egg([0, 2.4, 9.6], [6.2, 2.8, 2.2], cream, 1.5)
		}, { gloss: 0.9 })
		// Il bordo dentellato.
		for (let i = 0; i < 9; i++)
			for (const k of SIDES) {
				const a = 0.42 + i * 0.17
				const [x, z] = [Math.sin(a) * 16 * k, Math.cos(a) * 11.6 - 2]
				s.spike([x, 3.2, z], [x * 1.17, 4.2, z + Math.cos(a) * 2.2], 1.15, red, { tip: BONE })
			}
		for (const k of SIDES) {
			for (let i = 0; i < 4; i++) {
				// Zampe con tre articolazioni, che finiscono a punta sott'acqua.
				const [z, open] = [5 - i * 5.2, (1.3 - i) * 5]
				const at = path([[k * 12, 2, z * 0.8], [k * 18, 7.5 - i * 0.4, z + open * 0.35], [k * 24, 6.5, z + open * 0.8], [k * 28, -0.5, z + open * 1.1], [k * 29.5, -6, z + open * 1.2]])
				s.limb(at, t => (2 - t * 1.6) * (1 + 0.28 * Math.sin(t * TAU * 1.9 - 0.6)) + 0.12, (t, back) => blend(blend(cream, red, smooth(-0.7, 0, back)), INK, smooth(0.78, 0.95, t) * 0.8), { side: [0, 0, -k], sides: 10, steps: 26, gloss: 0.9, sway: t => [t * 0.7, i * 1.6 + k, t * 0.4] })
				for (let j = 0; j < 5; j++) {
					const p = at(0.3 + j * 0.09)
					s.spike([p[0], p[1] + 1, p[2]], [p[0] + k * 0.6, p[1] + 2.6, p[2]], 0.35, dark, { tip: BONE })
				}
			}
			// Il braccio a segmenti e la chela, una più grande dell'altra.
			claw(s, k, { red, dark, cream })
			// Occhi in cima ai peduncoli, antenne e bocca.
			s.limb(path([[k * 4.4, 6, 8.6], [k * 4.9, 9, 10.2], [k * 5.2, 11.2, 10.6]]), t => 1 - t * 0.2, () => dark, { sides: 8, steps: 8, sway: t => [t * 0.35, k, t] })
			s.eye([k * 5.2, 12.2, 10.8], 1.75, [k * 0.35, 0.25, 1], 0x1b1a22, { white: 0x2b2630, sway: [0.35, k, 1] })
			s.limb(path([[k * 2, 5.5, 10.5], [k * 3.5, 9, 14.5], [k * 7, 10, 19]]), t => 0.32 - t * 0.24, () => dark, { sides: 5, steps: 14, sway: t => [t * 1.2, k * 2, t] })
			s.limb(path([[k * 3.4, 0.8, 10.5], [k * 2, 2.6, 12.4], [k * 0.7, 0.2, 12.2]]), t => 1.1 - t * 0.6, () => dim(cream, 0.8), { sides: 7, steps: 8 })
		}
		barnacles(s, Array.from({ length: 9 }, (_, i) => {
			const [a, r] = [hash(i, 1) * TAU, 2 + hash(i, 2) * 6]
			return { at: [Math.sin(a) * r, 11.3 - r * r * 0.055, Math.cos(a) * r - 4] as P, out: [Math.sin(a) * 0.2, 1, Math.cos(a) * 0.2] as P }
		}))
	},

	shark: s => {
		const [top, blue, white] = [rgb(0x3f5a6c), rgb(0x55788c), rgb(0xe4e9e6)]
		const body = pelt(top, blue, white, -1.6, 9)
		s.mass([-19, -9, -36], [19, 12, 32], 0.68, m => {
			m.egg([0, 0, 1], [6.6, 6.2, 19], body)
			m.tube(path([[0, 0.4, -8], [0, 0.8, -20], [0, 1.6, -32]]), t => mix(5, 1.1, t), body, 4, 10)
			m.egg([0, 0.8, 18], [6, 4.4, 9], body, 4)
			// Il martello: largo, piatto, con le punte un po' indietro.
			m.tube(path([[-16, 1.4, 21], [-8, 1.6, 25], [0, 1.6, 26.4], [8, 1.6, 25], [16, 1.4, 21]]), t => 2.1 + Math.sin(t * Math.PI) * 0.9, body, 3, 16)
			for (const k of SIDES) {
				m.egg([k * 5, 1.7, 26.6], [1.1, 0.6, 1], INK, 0.4, true)
				for (let i = 0; i < 5; i++) m.egg([k * 6.3, 0.9, 11.6 - i * 1.7], [1.1, 3.1 - i * 0.2, 0.3], rgb(0x16232c), 0.35, true)
			}
			// La spina dorsale appena accennata.
			m.tube(path([[0, 6.1, 10], [0, 5.9, -6], [0, 3.6, -24]]), () => 0.7, body, 2, 10)
		}, { gloss: 1.2 })
		const skin = (_: number, out: number) => blend(blue, top, 0.4 + out * 0.6)
		// Pinna dorsale, seconda dorsale e coda a falce.
		s.fin(t => [0, 5.4 - t * 0.6, 5 - t * 11], t => { const p = path([[0, 7, 3.4], [0, 15, -3.4], [0, 19, -7.6], [0, 13, -7.6], [0, 6.4, -8]])(t); return p }, 1.1, (t, out) => blend(skin(t, out), INK, smooth(0.75, 1, out) * smooth(0.2, 0.5, t) * 0.6))
		s.fin(t => [0, 3, -19 - t * 4], path([[0, 4, -20], [0, 7, -23.6], [0, 3.4, -24.6]]), 0.6, skin)
		s.fin(t => [0, 3 - t * 3.4, -31], path([[0, 5, -32], [0, 11, -38], [0, 16.5, -43], [0, 8, -39], [0, 1.4, -35.4], [0, -4, -38], [0, -8, -40], [0, -3, -34], [0, -0.6, -31.4]]), 0.75, skin, { steps: 40 })
		for (const k of SIDES) {
			s.fin(t => [k * 5.4, -1.8 - t * 0.4, 7 - t * 7.5], path([[k * 7, -2.4, 6], [k * 15, -4.4, -1], [k * 20, -5.6, -7], [k * 13, -4, -6], [k * 6, -2.6, -2]]), 0.8, (_, out) => blend(blue, white, out * 0.3), { normal: [0, 1, 0], sway: (_, out) => [out * 0.8, k * 1.5, out * 0.3] })
			s.fin(t => [k * 3.6, -1.6, -12 - t * 4], path([[k * 4, -2, -12.6], [k * 9, -3.6, -17], [k * 4, -2, -17]]), 0.5, () => blue, { normal: [0, 1, 0] })
			s.eye([k * 17, 1.7, 21], 1.7, [k, 0.35, 0.6], 0xd8c23a, { white: 0x1c262c, slit: 0.75 })
			// Vecchie cicatrici chiare sul fianco.
			for (let i = 0; i < 3; i++) s.limb(path([[k * (4.4 + i * 0.2), 4.9 - i * 0.7, 6 - i * 1.3], [k * (5.2 + i * 0.2), 4 - i * 0.7, 3.4 - i * 1.3], [k * (5 + i * 0.1), 4 - i * 0.7, 0.4 - i * 1.3]]), t => 0.3 * Math.sin(t * Math.PI) + 0.03, () => rgb(0xb9c7cb), { sides: 5, steps: 8, grain: 0.2 })
		}
		for (let i = -5; i <= 5; i++) s.spike([i * 0.9, -0.6, 22.4 - Math.abs(i) * 0.35], [i * 0.95, -3, 23 - Math.abs(i) * 0.3], 0.5, BONE)
	},

	octopus: s => {
		const [violet, deep, rose] = [rgb(0x8c3f84), rgb(0x5b2563), rgb(0xf0b3c4)]
		const flesh = pelt(violet, rgb(0xa8558f), rgb(0xc987ab), -1, 7)
		s.jointed(BENDS, () => {
			s.mass([-19, -5, -29], [19, 35, 15], 0.75, m => {
				m.egg([0, 1, 0], [13, 5, 12.5], flesh)
				m.egg([0, 8, 1], [9.6, 8.4, 9], flesh, 4)
				// Il sacco pende all'indietro.
				m.tube(path([[0, 12, -2], [0, 22, -7], [0, 24, -15], [0, 20, -19]]), t => 9 + Math.sin(t * 2.6) * 3.6 - t * 3, flesh, 4, 10)
				for (const k of SIDES) {
					m.egg([k * 7, 13.5, 6], [4.6, 4.8, 4.6], flesh, 2.4)
					m.egg([k * 7.6, 17.6, 6.8], [4.4, 1.7, 3.8], deep, 1.2)
					m.egg([k * 9.6, 5, -3], [2.6, 2.6, 4], flesh, 1.6)
				}
				for (let i = 0; i < 22; i++) {
					const [a, h] = [hash(i, 7) * TAU, 15 + hash(i, 8) * 15]
					const r = 9.5 + hash(i, 9) * 2.6
					m.egg([Math.sin(a) * r, h, -9 + Math.cos(a) * r * 0.8], [1.3, 1.3, 1.3], rgb(0xb8689f), 1.4)
				}
			}, { gloss: 1.2 })
			for (const k of SIDES) s.eye([k * 8.6, 13.4, 8.4], 3.1, [k * 0.65, 0.25, 1], 0xf2b632, { slit: 0.28, white: 0xd9b7a6 })
			// Il sifone da cui soffia l'acqua.
			s.limb(path([[7, 5, 6], [11, 6, 9], [13, 8.5, 11]]), t => 2.3 - Math.sin(t * 3) * 0.6, t => blend(violet, rose, t * 0.6), { side: [0, 1, 0], sides: 10, steps: 10, gloss: 1.1 })
		})
		tentacles(s, 'octopus', { pale: rose, suckers: 24, skin: (t, back) => blend(blend(violet, deep, smooth(0.2, 0.9, t) * 0.7), rgb(0xc27ab0), smooth(0.75, 1, back) * 0.25) })
	},

	jelly: s => {
		const [aqua, glass, pink, pale] = [rgb(0x2fa9c4), rgb(0x8fe6f0), rgb(0xf084c4), rgb(0xe2fbff)]
		const edge = (a: number) => 1 + 0.045 * Math.cos(a * 16) + 0.03 * Math.cos(a * 8)
		// La campana, con le nervature e i quattro anelli rosa che si vedono in trasparenza.
		s.bell(
			(a, along) => {
				const v = Math.max(0.004, along)
				// Il giro è al contrario perché la pelle guardi in fuori.
				const r = 16.5 * Math.sin(Math.min(1, v * 1.04) * Math.PI * 0.56) * mix(1, edge(a), smooth(0.6, 1, v))
				const y = 1.5 + 14 * Math.cos(v * Math.PI * 0.54) + 0.25 * Math.cos(a * 32) * smooth(0.3, 0.8, v)
				return [-Math.sin(a) * r, y - smooth(0.9, 1, v) * (1 + 0.8 * Math.cos(a * 16)), Math.cos(a) * r]
			},
			(a, v) => {
				const rib = smooth(0.55, 1, Math.cos(a * 32)) * smooth(0.25, 0.6, v)
				const petal = Math.abs(Math.hypot((((a / TAU) * 4 + 0.5) % 1 - 0.5) * 2.2, (v - 0.31) * 6.4) - 0.62)
				const c = blend(blend(glass, aqua, smooth(0.1, 0.85, v)), pale, rib * 0.55)
				return blend(blend(c, pink, 1 - smooth(0.1, 0.24, petal)), pale, smooth(0.93, 1, v) * 0.6)
			},
			{ cols: 128, rows: 40, gloss: 2 },
			v => mix(0.16, 0.06, v),
		)
		// Sotto la campana, l'interno più scuro.
		s.bell((a, v) => [-Math.sin(a) * 15.6 * (1.004 - v), 2.2 + 8 * Math.sin(v * 1.5), Math.cos(a) * 15.6 * (1 - v)], (_, v) => blend(rgb(0x1b7f9c), pink, v), { cols: 48, rows: 8, light: 0.2 })
		// Braccia della bocca, arricciate come un nastro.
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * TAU
			const run = (w: number) => (t: number): P => {
				const [r, turn] = [3 + t * 15 + w * Math.sin(t * 23 + i) * 0.7, a + Math.sin(t * 4 + i) * 0.35 + (w * 0.5) / (1 + t * 3)]
				return [Math.sin(turn) * r, 3 - t * 9, Math.cos(turn) * r]
			}
			s.fin(run(-1), run(1), 0.4, (t, out) => blend(pink, pale, Math.abs(out - 0.5) * 1.3 + t * 0.2), { normal: [0, 1, 0], wave: 0.7, steps: 44, light: 0.3, sway: t => [t * 1.6, i, t] })
		}
		// Otto tentacoli che pungono, più grossi, con anelli di luce.
		const chains = restingArms('jelly')
		TENTACLES.jelly!.forEach(({ thick }, i) =>
			s.tentacle(i, chains[i], t => thick * (1 - t * 0.62) * (1 + 0.42 * Math.max(0, Math.sin(t * 75)) ** 3), t => blend(blend(aqua, pink, smooth(0.2, 1, t)), pale, Math.max(0, Math.sin(t * 75)) ** 3 * 0.8), { sides: 8, steps: 110, gloss: 1.6, light: 0.45, grain: 0 }),
		)
		// Filamenti lunghi e sottili, con le perle che pungono.
		for (let i = 0; i < 36; i++) {
			const [a, far] = [(i / 36) * TAU, 24 + hash(i, 4) * 12]
			const at = (t: number): P => {
				const [turn, r] = [a + Math.sin(t * 5 + i) * 0.13, mix(16, far, t ** 0.9)]
				return [Math.sin(turn) * r, 1.6 - 7 * Math.sin(t * 1.7) - t * 1.5, Math.cos(turn) * r]
			}
			const sway = (t: number): P => [t * 2.2, i * 0.7, t]
			s.limb(at, t => 0.36 * (1 - t * 0.7) * (1 + 0.5 * Math.max(0, Math.sin(t * 80))), t => blend(pale, i % 3 ? glass : pink, t), { side: [Math.cos(a), 0, -Math.sin(a)], sides: 5, steps: 44, grain: 0, gloss: 1.4, light: 0.5, sway })
		}
	},

	angler: s => {
		const [night, plum, ash] = [rgb(0x2c2440), rgb(0x4a3a5e), rgb(0x6d5d78)]
		const hide = pelt(night, plum, ash, -3, 6)
		const [gum, throat] = [rgb(0x7d1f33), rgb(0x1f0710)]
		s.jointed(([, y, z]) => [1, smooth(2.2, -0.6, y) * smooth(3, 11, z), 0], () => s.mass([-18, -10, -27], [18, 20, 25], 0.7, m => {
			m.egg([0, 4, -3], [13.5, 12, 15], hide)
			m.tube(path([[0, 4, -10], [0, 4, -18], [0, 4.4, -25]]), t => mix(9, 1.6, t), hide, 4, 8)
			m.egg([0, 9, 8], [11, 5.6, 9], hide, 3)
			// La mandibola sporge più del muso.
			m.tube(path([[-12, 0, 3], [-10, -2.6, 13], [0, -3.4, 20], [10, -2.6, 13], [12, 0, 3]]), () => 2.7, hide, 2.5, 18)
			m.egg([0, -3.5, 9], [10, 3.5, 9], hide, 3)
			// La bocca, scavata fino in gola.
			m.egg([0, 3, 15], [9.4, 4.8, 11], p => blend(throat, gum, smooth(6, 16, p[2])), 1, true)
			for (const k of SIDES) {
				m.egg([k * 7.6, 13, 7.6], [3.8, 3.8, 3.8], hide, 2)
				m.egg([k * 8, 15.8, 8], [3.6, 1.3, 3.4], night, 1)
				for (let i = 0; i < 3; i++) m.tube(path([[k * (12.6 - i), 8 - i, -1 - i * 2.4], [k * (13.3 - i), 3, -2 - i * 2.4], [k * (11.6 - i), -1, -1.4 - i * 2.4]]), () => 0.45, throat, 0.5, 6, true)
			}
			for (let i = 0; i < 26; i++) {
				const [a, z] = [(hash(i, 3) - 0.5) * 2.6, -14 + hash(i, 4) * 18]
				const r = 12 * Math.sqrt(Math.max(0.1, 1 - ((z + 3) / 15) ** 2))
				m.egg([Math.sin(a) * r * 1.1, 4 + Math.cos(a) * r, z], [1.2, 1.2, 1.2], plum, 1.2)
			}
		}, { gloss: 1 }))
		// Denti sottili come vetro, lunghi e storti.
		for (let i = -7; i <= 7; i++) {
			const a = (i / 7) * 1.35
			const [x, z] = [Math.sin(a) * 10, 6 + Math.cos(a) * 13]
			const [low, high] = [5.4 + hash(i, 1) * 4 - Math.abs(i) * 0.25, 4 + hash(i, 2) * 3 - Math.abs(i) * 0.2]
			const glass = { tip: rgb(0xfffdf2), gloss: 1.8, bend: [0, 0, 0.9] as P }
			s.jointed(() => [1, smooth(3, 9, z), 0], () => s.spike([x, -1.6, z - 0.4], [x * 0.93, -1.6 + low, z - 1.4], 0.62, rgb(0xc9b98c), glass))
			s.spike([x * 0.86, 7.4 - Math.abs(i) * 0.25, z - 3.4], [x * 0.86, 7.4 - high - Math.abs(i) * 0.25, z - 2.2], 0.55, rgb(0xc9b98c), glass)
		}
		for (const k of SIDES) {
			s.eye([k * 8.6, 13.2, 10], 2.5, [k * 0.55, 0.2, 1], 0xb6f04a, { white: 0x40503a, light: 0.35 })
			s.fin(t => [k * 12.4, 3 + t * 2.4, -4 - t * 5], path([[k * 15, 1, -3], [k * 21, 2, -7], [k * 22, 6, -12], [k * 17, 8, -12]]), 0.5, (_, out) => blend(plum, rgb(0x9a6f9c), out), { rays: 7, normal: [0, 0.6, 0.8], sway: (_, out) => [out * 1.3, k * 1.7, out * 0.4] })
			// Puntini che brillano lungo il fianco.
			for (let i = 0; i < 9; i++) s.ball([k * (13 - Math.abs(i - 3) * 0.5 - Math.max(0, i - 5) * 1.6), 3.4 + Math.sin(i) * 0.7, 3 - i * 2.8], [0.42, 0.42, 0.42], rgb(0x8ff6ff), { res: 4, grain: 0, light: 1.2 })
		}
		s.fin(t => [0, 15.6 - t * 6 - t * t * 2, -3 - t * 17], t => [0, 21 - t * 9 + Math.abs(Math.sin(t * 22)) * 2, -6 - t * 18], 0.6, (_, out) => blend(night, rgb(0x8a5f8c), out), { rays: 7, steps: 60, wave: 0.3, sway: (_, out) => [out * 0.6, 0, out * 0.3] })
		s.fin(t => [0, 6 - t * 3.4, -24], path([[0, 9, -25], [0, 15, -32], [0, 9, -34.5], [0, 2, -34.5], [0, -5, -31], [0, 1, -25]]), 0.6, (_, out) => blend(night, rgb(0x8a5f8c), out), { rays: 9, steps: 60, wave: 0.3 })
		// La canna con l'esca luminosa, e i suoi filamenti.
		const rod = path([[0, 15, 3], [0, 23, 4], [0, 28.5, 12], [0, 26, 20], [0, 22, 23]])
		const sway = (t: number): P => [t * 1.1, 0.4, t]
		s.limb(rod, t => 0.95 - t * 0.55, t => blend(plum, rgb(0xa58bb0), t), { sides: 8, steps: 34, sway })
		s.ball([0, 20.4, 23.4], [2.1, 2.4, 2.1], t => blend(rgb(0xffb43a), rgb(0xfffbd8), clamp(0.5 + t * 0.5)), { res: 12, grain: 0, light: 0.35, gloss: 1.2, sway: sway(1) })
		for (let i = 0; i < 7; i++) {
			const a = (i / 7) * TAU
			s.limb(path([[0, 19, 23.4], [Math.sin(a) * 2.4, 16.6, 23.4 + Math.cos(a) * 2.4], [Math.sin(a) * 1.8, 13.6, 23.4 + Math.cos(a) * 1.8]]), t => 0.24 - t * 0.16, () => rgb(0xffd766), { sides: 5, steps: 8, grain: 0, light: 0.9, sway: t => [1.1 + t * 0.7, 0.4 + a, 1] })
		}
	},

	serpent: s => s.jointed(([, y, z]) => [1, 0, smooth(6, 19, y) * Math.max(smooth(3, 6, z), smooth(15, 19, y))], () => {
		const [jade, deep, gold, flame] = [rgb(0x1f8a68), rgb(0x0f4f49), rgb(0xe3d08a), rgb(0xe8893a)]
		// Un corpo solo: il collo dritto, poi le spire che entrano ed escono dall'acqua.
		const spine = path([
			[0, 27, 17], [0, 25, 12.5], [0.6, 19, 10], [1.6, 11, 11.5], [2, 3, 13], [0.6, -5, 9.5], [-2, -3, 4],
			[-3, 7, -1], [-1.6, 9.6, -5.5], [0.8, 4, -10], [2.4, -5, -14.5], [2, -2, -19], [0.4, 5.4, -23.5], [-1.6, 3.8, -28],
			[-2.2, -4, -32], [-1.4, -3, -36.5], [0, 1.8, -40.5], [1.2, 0, -45], [1.6, -3, -49],
		])
		const thick = (t: number) => mix(3.9, 5.4, smooth(0, 0.3, t)) * (1 - smooth(0.38, 1, t) * 0.86)
		const girth = (t: number, back: number) => thick(t) * (back < -0.45 ? 1 + 0.045 * Math.sin(t * 320) : 1)
		const scale = (t: number, back: number) => {
			const band = smooth(0.55, 0.9, Math.sin(t * 96))
			const c = blend(blend(jade, deep, band * 0.75), rgb(0x9bcf62), smooth(0.35, 0.1, Math.abs(back)) * 0.35)
			return blend(gold, blend(c, deep, smooth(0.6, 1, back) * 0.6), smooth(-0.62, -0.38, back))
		}
		// Il dorso guarda in alto dove il corpo è disteso, all'indietro sul collo.
		s.limb(spine, girth, scale, { side: [-1, 0, 0], sides: 22, steps: 230, gloss: 1.3 })
		const frame = s.frame(spine, [-1, 0, 0])
		const ridge = (from: number, to: number, high: number) => {
			const at = (t: number, out: number): P => {
				const k = mix(from, to, t)
				const [p, { back }] = [spine(k), frame(k)]
				return [p[0] + back[0] * out, p[1] + back[1] * out, p[2] + back[2] * out]
			}
			const teeth = (t: number) => 0.55 + 0.45 * Math.abs(Math.sin(t * (to - from) * 130))
			s.fin(t => at(t, thick(mix(from, to, t)) * 0.9), t => at(t, thick(mix(from, to, t)) + high * teeth(t) * Math.sin(clamp(t * 1.02, 0.02, 0.98) * Math.PI) ** 0.4), 0.45, (_, out) => blend(deep, flame, smooth(0.05, 0.8, out)), { steps: 260, sway: (_, out) => [out * 0.25, 0, out * 0.3] })
		}
		ridge(0.05, 0.26, 4.4)
		ridge(0.33, 0.55, 4)
		ridge(0.6, 0.8, 3)
		ridge(0.84, 0.98, 2.2)
		const head = pelt(jade, deep, gold, 25.4, 5)
		// Sotto la linea della bocca tutto segue la mandibola.
		s.jointed(([, y, z]) => [1, smooth(25.8, 24.8, y) * smooth(14, 19, z), 1], () => s.mass([-10, 18, 6], [10, 40, 36], 0.55, m => {
			m.egg([0, 28.5, 17], [5.4, 4.8, 6.4], head)
			m.tube(path([[0, 29, 19], [0, 28.8, 25], [0, 27.6, 31]]), t => mix(4.4, 2.6, t), head, 2.5, 8)
			// Mandibola aperta, gola rossa.
			m.tube(path([[0, 24.4, 17], [0, 22.4, 23], [0, 21.8, 28.6]]), t => mix(3.6, 1.7, t), p => blend(gold, jade, smooth(24, 26, p[1])), 2, 8)
			m.egg([0, 25, 26], [2.7, 1.7, 7], rgb(0x7f1c26), 0.8, true)
			for (const k of SIDES) {
				m.tube(path([[k * 3.6, 31.8, 14], [k * 4.2, 32.6, 19.5], [k * 2.6, 30.8, 25]]), t => 1.5 - Math.abs(t - 0.5), deep, 1.2, 8)
				m.egg([k * 1.4, 29.8, 32], [1.1, 1, 1.4], head, 0.8)
				m.egg([k * 1.7, 30.2, 33], [0.45, 0.45, 0.6], INK, 0.3, true)
				m.egg([k * 4.6, 27, 15], [1.8, 2.6, 3], head, 1.4)
			}
		}, { gloss: 1.3 }))
		for (const k of SIDES) {
			s.eye([k * 4, 30.4, 21], 1.55, [k, 0.25, 0.55], 0xffc21f, { slit: 0.8, white: 0xc44a1c, light: 0.25 })
			const horn = path([[k * 3.4, 32.4, 14], [k * 5.6, 37, 9], [k * 6.4, 39.6, 2.6], [k * 5, 43, -2]])
			s.limb(horn, t => (1.5 - t * 1.4) * (1 + 0.08 * Math.sin(t * 90)) + 0.05, t => blend(rgb(0x9a8a62), BONE, t), { side: [0, 1, 0.4], sides: 10, steps: 40, grain: 0.2, gloss: 1 })
			// Il ventaglio dietro la testa.
			s.fin(t => [k * (4.4 - t * 0.6), 31 - t * 9, 13 - t * 1.4], path([[k * 7, 38, 8], [k * 12.5, 36, 5.6], [k * 14, 29, 5], [k * 12, 22, 6], [k * 6, 18.6, 9.4]]), 0.4, (_, out) => blend(blend(deep, flame, smooth(0.1, 0.65, out)), gold, smooth(0.8, 1, out)), { rays: 6, steps: 54, normal: [0, 0, 1], wave: 0.25, sway: (_, out) => [out * 0.45, k, out * 0.3] })
			for (let i = 0; i < 6; i++) {
				const z = 20.5 + i * 1.9
				const w = mix(3.4, 1.7, i / 5)
				const fang = i === 4 ? 1.8 : 1
				s.spike([k * w, 26.4, z], [k * w * 0.95, 26.4 - 1.9 * fang, z + 0.3], 0.42 * Math.sqrt(fang), BONE)
				if (i < 5) s.jointed(() => [1, 1, 1], () => s.spike([k * w * 0.72, 23.2, z - 0.6], [k * w * 0.75, 24.9, z - 0.5], 0.38, BONE))
			}
			// Baffi lunghi che seguono il vento.
			s.limb(path([[k * 2, 28, 31], [k * 6, 26, 33], [k * 9, 21, 30], [k * 13, 19, 25]]), t => 0.42 - t * 0.34, () => flame, { side: [0, 1, 0], sides: 6, steps: 24, sway: t => [t * 1.6, k * 2, t] })
		}
		s.jointed(() => [1, 1, 1], () => s.limb(path([[0, 23.4, 22], [0, 24, 29], [0.6, 23, 34], [1.6, 24.4, 37]]), t => 0.8 - t * 0.62, () => rgb(0xd1384a), { sides: 7, steps: 16, gloss: 1.6, grain: 0, sway: t => [t * 0.9, 3, t] }))
	}),

	kraken: s => {
		const [blood, black, sand] = [rgb(0x8c2528), rgb(0x3f0d14), rgb(0xe8b48c)]
		const flesh = pelt(blood, rgb(0xa8402f), rgb(0xb86a55), -1, 10)
		s.jointed(BENDS, () => {
			s.mass([-27, -6, -42], [27, 59, 23], 1, m => {
				m.egg([0, 2, 0], [20, 7, 19], flesh)
				m.egg([0, 12, 2], [14.5, 12, 13], flesh, 6)
				// Il mantello, alto e inclinato, con una cresta nel mezzo.
				m.tube(path([[0, 18, -2], [0, 33, -9], [0, 45, -20], [0, 52, -33]]), t => 15.5 + Math.sin(t * 2.9) * 3 - t * 13, flesh, 6, 12)
				m.tube(path([[0, 32, 6], [0, 48, -4], [0, 56, -19]]), t => 2.4 - t, black, 3, 10)
				for (const k of SIDES) {
					m.egg([k * 10.5, 18, 10], [6.4, 6.4, 6], flesh, 3)
					// Sopracciglia pesanti: lo sguardo è cattivo.
					m.tube(path([[k * 17, 25.5, 7], [k * 11, 24.6, 15.4], [k * 4, 20.4, 16.6]]), t => 2.9 - Math.abs(t - 0.45) * 2.4, black, 1.5, 10)
					m.tube(path([[k * 13, 28, -2], [k * 13.5, 39, -11], [k * 7, 49, -24]]), t => 2.6 - t * 1.4, p => blend(blood, black, 0.5 + 0.3 * Math.sin(p[1])), 2.4, 10)
					m.egg([k * 15, 9, -2], [4, 5, 6], flesh, 3)
				}
				for (let i = 0; i < 46; i++) {
					const [a, h] = [hash(i, 7) * TAU, hash(i, 8)]
					const r = 15.5 - h * 7
					const z = -5 - h * 20 + Math.cos(a) * r
					const size = 1.1 + hash(i, 6) * 1.5
					m.egg([Math.sin(a) * r * 1.08, 22 + h * 24, z], [size, size, size], rgb(0xb4523c), 1.6)
				}
				// Vecchie ferite di arpione.
				m.tube(path([[15.5, 34, -2], [14, 38, 0.4], [10, 41, 1.4]]), () => 0.7, sand, 0.8, 8, true)
				m.tube(path([[16.5, 31, -4], [15.4, 35, -0.6], [12, 38.6, 1.6]]), () => 0.6, sand, 0.8, 8, true)
			}, { gloss: 1.1 })
			for (const k of SIDES) {
				s.eye([k * 12, 17.6, 13.6], 4.7, [k * 0.55, 0.15, 1], 0xff9a1f, { slit: 0.82, white: 0x6d1a12, light: 0.45 })
				// Le ali in cima al mantello.
				s.fin(t => [k * (8.5 - t * 5), 38 + t * 14, -14 - t * 18], path([[k * 13, 36, -14], [k * 24, 43, -23], [k * 25, 51, -32], [k * 14, 55, -38], [k * 3, 54, -36]]), 1.3, (_, out) => blend(blood, black, out * 0.8), { rays: 8, steps: 60, wave: 0.5, normal: [0, 0.7, 0.7], sway: (_, out) => [out * 1.8, k * 1.4, out * 0.6] })
				for (let i = 0; i < 4; i++) s.spike([k * (13 - i * 1.6), 29 + i * 6.2, -3.5 - i * 5], [k * (18 - i * 1.6), 34.5 + i * 6, -4 - i * 5.4], 1.7, black, { tip: sand, bend: [k * 1.4, -0.4, 0] })
			}
			barnacles(s, Array.from({ length: 16 }, (_, i) => {
				const [a, h] = [(hash(i, 1) - 0.5) * 2.6, hash(i, 2)]
				return { at: [Math.sin(a) * 15.6, 28 + h * 12, -5 - h * 9 + Math.cos(a) * 14.6] as P, out: [Math.sin(a), 0.35, Math.cos(a)] as P }
			}))
		})
		tentacles(s, 'kraken', { pale: sand, suckers: 30, skin: (t, back) => blend(blend(blood, black, smooth(0.15, 0.95, t) * 0.75), rgb(0xc25a40), smooth(0.75, 1, back) * 0.3) })
	},
}

/** Chi ha la bocca sul pelo dell'acqua sta un po' più in alto. */
const LIFT: Partial<Record<BeastId, number>> = { angler: 0.75, shark: 0.15 }

const cache = new Map<BeastId, THREE.BufferGeometry>()

export function beastGeometry(kind: BeastId) {
	let geometry = cache.get(kind)
	if (!geometry) {
		const sculpture = new Sculpture()
		MODELS[kind](sculpture)
		cache.set(kind, (geometry = sculpture.geometry(UNIT, LIFT[kind])))
	}
	return geometry
}

/** Scolpisce i mostri uno alla volta mentre il gioco è già partito: così quando arrivano non c'è attesa. */
export function sculptAll(then: (kind: BeastId) => void) {
	const left = Object.keys(MODELS) as BeastId[]
	const next = () => {
		const kind = left.shift()
		if (!kind) return
		beastGeometry(kind)
		then(kind)
		setTimeout(next, 700)
	}
	setTimeout(next, 1500)
}

/** Il mostro rifatto a cubetti, per disegnarne l'icona. */
export function beastVoxels(kind: BeastId) {
	const geometry = beastGeometry(kind)
	const [position, color, index] = [geometry.getAttribute('position'), geometry.getAttribute('color'), geometry.getIndex()!]
	const box = new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute)
	box.min.y = Math.max(box.min.y, -0.6)
	const cell = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z) / 90
	const [w, h, d] = (['x', 'y', 'z'] as const).map(k => Math.ceil((box.max[k] - box.min[k]) / cell) + 1)
	const v = new Voxels(w, h, d)
	const [p, c] = [new THREE.Vector3(), new THREE.Color()]
	const corners = [0, 1, 2].map(() => new THREE.Vector3())
	for (let i = 0; i < index.count; i += 3) {
		const at = [0, 1, 2].map(k => index.getX(i + k))
		corners.forEach((corner, k) => corner.fromBufferAttribute(position, at[k]))
		c.setRGB(color.getX(at[0]), color.getY(at[0]), color.getZ(at[0]))
		const steps = Math.ceil(Math.max(corners[0].distanceTo(corners[1]), corners[1].distanceTo(corners[2]), corners[2].distanceTo(corners[0])) / cell) + 1
		for (let a = 0; a <= steps; a++)
			for (let b = 0; b <= steps - a; b++) {
				p.set(0, 0, 0).addScaledVector(corners[0], a / steps).addScaledVector(corners[1], b / steps).addScaledVector(corners[2], (steps - a - b) / steps)
				if (p.y >= box.min.y) v.set((p.x - box.min.x) / cell, (p.y - box.min.y) / cell, (p.z - box.min.z) / cell, c.getHex() || 1)
			}
	}
	return v
}

/** Ingrandimento del modello: un mostro cresce di livello in livello. */
export const beastScale = (level: number) => shipLength(level) / shipLength(1)

/** Altezza della testa, per le scritte. */
const HEIGHT: Record<BeastId, number> = { crab: 5, shark: 5, octopus: 8, jelly: 5, angler: 7.5, serpent: 9.5, kraken: 12.5 }
export const beastHeight = (kind: BeastId, level: number) => HEIGHT[kind] * beastScale(level)

/** Chi fa luce di notte, e di che colore. */
/** La lanterna della rana pescatrice, che di notte resta accesa. */
export const LURE: Partial<Record<BeastId, [number, number, number]>> = { angler: [0, 20.4 * UNIT + LIFT.angler!, 23.4 * UNIT] }
export const GLOWS: Partial<Record<BeastId, number>> = { jelly: 0x4fd8f0, angler: 0xffe36a, kraken: 0xff5a2a }
