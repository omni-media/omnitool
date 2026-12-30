import {Matrix} from "pixi.js"
import {Transform} from "../types.js"

export const transformToMat6 = (t: Transform): Mat6 => {
	const [pos, scl, rotDeg] = t
	const [x, y] = pos
	const [sx, sy] = scl
	const r = rotDeg * Math.PI / 180
	const cos = Math.cos(r)
	const sin = Math.sin(r)
	return [cos * sx, sin * sx, -sin * sy, cos * sy, x, y]
}

export const mat6ToMatrix = ([a, b, c, d, tx, ty]: Mat6): Matrix =>
	new Matrix(a, b, c, d, tx, ty)

export const transformToMatrix = (t: Transform) => mat6ToMatrix(transformToMat6(t))

export const mul6 = (local: Mat6, parent: Mat6): Mat6 => {
	const [a1, b1, c1, d1, tx1, ty1] = local
	const [a2, b2, c2, d2, tx2, ty2] = parent
	return [
		a1 * a2 + c1 * b2,
		b1 * a2 + d1 * b2,
		a1 * c2 + c1 * d2,
		b1 * c2 + d1 * d2,
		a1 * tx2 + c1 * ty2 + tx1,
		b1 * tx2 + d1 * ty2 + ty1
	]
}

/** Apply a transform around the item's normalized origin when bounds are known. */
export function applyTransform6(
	matrix: Mat6, transform: Transform,
	bounds?: [number, number], origin: [number, number] = [0.5, 0.5],
): Mat6 {
	const local = transformToMat6(transform)
	if (bounds) {
		const [a, b, c, d, tx, ty] = matrix
		const x = bounds[0] * origin[0], y = bounds[1] * origin[1]
		const px = a * x + c * y + tx
		const py = b * x + d * y + ty
		local[4] += px - local[0] * px - local[2] * py
		local[5] += py - local[1] * px - local[3] * py
	}
	return mul6(local, matrix)
}

export const mat6ToTransform = (mat: Mat6Obj, origin: [number, number] = [0, 0]): Transform => {
	const scaleX = Math.hypot(mat.a, mat.b)
	const scaleY = Math.hypot(mat.c, mat.d)
	const rotation = Math.atan2(mat.b, mat.a) * (180 / Math.PI)

	return [
		[mat.tx - origin[0] + mat.a * origin[0] + mat.c * origin[1],
			mat.ty - origin[1] + mat.b * origin[0] + mat.d * origin[1]],
		[scaleX, scaleY],
		rotation,
	]
}

export interface Mat6Obj {
	a: number
	b: number
	c: number
	d: number
	tx: number
	ty: number
}

export const I6: Mat6 = [1, 0, 0, 1, 0, 0]
export type Mat6 = [a: number, b: number, c: number, d: number, tx: number, ty: number]
