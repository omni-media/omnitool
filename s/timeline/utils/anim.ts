
import {resolveTerp} from "./terps.js"
import type {Item} from "../parts/item.js"
import {Anim, Keyframes, ScalarAnimation, Transform, TransformAnimation} from "../types.js"

const resolveScalar =(
	time: number,
	keys: Keyframes,
	terp: Anim<Keyframes>["terp"],
	fallback = 0,
): number => {
	const sorted = keys.length > 1 ? [...keys].sort((a, b) => a[0] - b[0]) : keys
	return resolveSortedScalar(time, sorted, terp, fallback)
}

const resolveSortedScalar = (
	time: number,
	sorted: Keyframes,
	terp: Anim<Keyframes>["terp"],
	fallback = 0,
): number => {
	if (sorted.length === 0) return fallback
	if (sorted.length === 1) return sorted[0][1]
	if (time <= sorted[0][0])
		return sorted[0][1]

	const last = sorted[sorted.length - 1]
	if (time >= last[0])
		return last[1]

	let index = 0
	for (let i = 0; i < sorted.length - 1; i++) {
		const a = sorted[i]
		const b = sorted[i + 1]
		if (time >= a[0] && time <= b[0]) {
			index = i
			break
		}
	}

	const [t2] = sorted[index]
	const [t3] = sorted[index + 1]
	const span = t3 - t2
	const x = span === 0 ? 0 : (time - t2) / span

	return resolveTerp(terp, x, sorted, index)
}

export const resolveTransformAnimation =(
	time: number,
	anim: TransformAnimation,
	base: Transform = [[0, 0], [1, 1], 0],
): Transform => ([
	[
		resolveScalar(time, anim.track.position.x, anim.terp, base[0][0]),
		resolveScalar(time, anim.track.position.y, anim.terp, base[0][1]),
	],
	[
		resolveScalar(time, anim.track.scale.x, anim.terp, base[1][0]),
		resolveScalar(time, anim.track.scale.y, anim.terp, base[1][1]),
	],
	resolveScalar(time, anim.track.rotation, anim.terp, base[2]),
])

export const resolveScalarAnimation =(
	time: number,
	anim: ScalarAnimation,
): number => resolveScalar(time, anim.track, anim.terp)
/** Prepare a scalar animation for repeated evaluation without sorting its keyframes each time. */
export const prepareScalarAnimation = (anim: ScalarAnimation) => {
	const keys = [...anim.track].sort((a, b) => a[0] - b[0])
	return (time: number) => resolveSortedScalar(time, keys, anim.terp)
}

export const hasTransformKeyframes = (anim: TransformAnimation): boolean =>
	anim.track.position.x.length > 0 ||
	anim.track.position.y.length > 0 ||
	anim.track.scale.x.length > 0 ||
	anim.track.scale.y.length > 0 ||
	anim.track.rotation.length > 0

/** Combine relative channels before constructing the item's matrix. */
export function combineTransforms(
	[[x, y], [sx, sy], angle]: Transform,
	[[dx, dy], [mx, my], rotation]: Transform,
): Transform {
	return [[x + dx, y + dy], [sx * mx, sy * my], angle + rotation]
}

/** Prepare the mapping from item-local time to an animation's keyframe time. */
export function prepareAnimationTime(animation: Item.Animation, itemDuration: number) {
	const anchor = animation.anchor
	if (!anchor) return (time: number) => time

	const {gain, opacity, transform} = animation.anims
	const tracks = [gain?.track, opacity?.track, transform?.track.position.x, transform?.track.position.y,
		transform?.track.scale.x, transform?.track.scale.y, transform?.track.rotation]
	let end = 0
	for (const track of tracks)
		for (const [time] of track ?? []) end = Math.max(end, time)

	const effective = Math.min(anchor.duration, itemDuration)
	if (effective <= 0) return (_time: number) => 0
	const start = anchor.edge === "enter" ? 0 : itemDuration - effective
	return (time: number) => (time - start) * end / effective
}

export function animationTime(animation: Item.Animation, itemDuration: number, time: number) {
	return animation.anchor ? prepareAnimationTime(animation, itemDuration)(time) : time
}

