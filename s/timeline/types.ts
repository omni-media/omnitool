import {Item, AudioAnimatableItem, VisualAnimatableItem} from "./parts/item.js"

export type Interpolation =
	| "linear"
	| "ease"
	| "easeIn"
	| "easeOut"
	| "bounce"
	| "catmullRom"

export type Keyframe<Value = number> = [time: number, value: Value]
export type Keyframes<Value = number> = Keyframe<Value>[]
export type Vec2 = [x: number, y: number]
export type Transform = [position: Vec2, scale: Vec2, rotation: number]

export type TrackVec2 = {
	x: Keyframes
	y: Keyframes
}

export type Anim<T> = {
	terp: Interpolation
	track: T
	/** Compose transform or opacity onto the base value. Gain always multiplies. */
	additive?: boolean
}

export type TrackTransform = {
	position: TrackVec2
	scale: TrackVec2
	rotation: Keyframes
}

export type ScalarAnimation = Anim<Keyframes>
export type Vec2Animation = Anim<TrackVec2>
export type TransformAnimation = Anim<TrackTransform>
export type VisualAnimations = {
	opacity?: ScalarAnimation
	transform?: TransformAnimation
}

export type AudioAnimations = {
	gain?: ScalarAnimation
}

export type Animations = VisualAnimations & AudioAnimations
export type AnimationTarget<TKey extends keyof Animations> =
	TKey extends "gain" ? AudioAnimatableItem : VisualAnimatableItem

export type AnimationInput<TKey extends keyof Animations> =
	TKey extends "transform" ? Keyframes<Transform> : Keyframes

export type AnimationValue<TKey extends keyof Animations> =
	TKey extends "transform" ? TransformAnimation : ScalarAnimation

export interface AnimateAction<TKey extends keyof Animations = keyof Animations> {
	<T extends AnimationTarget<TKey>>(
		item: T,
		terp: Interpolation,
		track: AnimationInput<TKey>
	): T
	make(terp: Interpolation, track: AnimationInput<TKey>): Item.Animation
}

export type TransformOptions = {
  position?: Vec2
  scale?: Vec2
  rotation?: number
}

