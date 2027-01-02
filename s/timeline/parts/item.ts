
import {TextStyleOptions} from "pixi.js"

import {Id, Hash} from "./basics.js"
import {Ms} from "../../units/ms.js"
import {Transform, Animations} from "../types.js"
import type {TransitionName} from "./transitions.js"
import type {FilterParams, FilterType} from "./filters.js"
import type {Transcription} from "../../features/speech/transcribe/types.js"

export type Speed = {rate: number, preservePitch: boolean}

export type Crop = [top: number, right: number, bottom: number, left: number]

export enum Kind {
	Sequence,
	Stack,
	Video,
	Audio,
	Text,
	Gap,
	Spatial,
	Animation,
	Transition,
	TextStyle,
	Filter,
	Caption,
	Image,
	Clip,
}

export type ItemBase = {
	label?: string
	enabled?: boolean
}

export namespace Item {
	export type TextStyle = {
		id: Id
		kind: Kind.TextStyle
		style: TextStyleOptions
		enabled?: boolean
	}

	export type Spatial = {
		id: Id
		kind: Kind.Spatial
		transform: Transform
		/** Normalized point around which rotation and scale are applied. Defaults to the center. */
		origin?: [number, number]
		crop?: Crop
		enabled?: boolean
	}

	export type Animation = {
		id: Id
		kind: Kind.Animation
		anims: Animations
		label?: string
		anchor?: {
			edge: "enter" | "exit"
			duration: number
		}
		enabled?: boolean
	}

	export type Filter<T extends FilterType = FilterType> = {
		id: Id
		kind: Kind.Filter
		type: T
		params?: FilterParams<T>
		enabled?: boolean
	}

	export type Gap = {
		id: Id
		kind: Kind.Gap
		duration: number
	} & ItemBase

	export type Sequence = {
		id: Id
		kind: Kind.Sequence
		childrenIds: Id[]
		spatialId?: Id
		filterIds?: Id[]
	} & ItemBase

	export type Stack = {
		id: Id
		kind: Kind.Stack
		childrenIds: Id[]
		spatialId?: Id
		filterIds?: Id[]
	} & ItemBase

	export type Video = {
		id: Id
		kind: Kind.Video
		mediaHash: Hash
		start: number
		duration: number
		speed: Speed
		spatialId?: Id
		animationIds?: Id[]
		filterIds?: Id[]
	} & ItemBase

	export type Image = {
		id: Id
		kind: Kind.Image
		mediaHash: Hash
		duration: number
		spatialId?: Id
		animationIds?: Id[]
		filterIds?: Id[]
	} & ItemBase

	export type Audio = {
		id: Id
		kind: Kind.Audio
		mediaHash: Hash
		start: number
		duration: number
		speed: Speed
		gain: number
		animationIds?: Id[]
	} & ItemBase

	export type Clip = {
		id: Id
		kind: Kind.Clip
		mediaHash: Hash
		start: number
		duration: number
		speed: Speed
		gain: number
		spatialId?: Id
		animationIds?: Id[]
		filterIds?: Id[]
	} & ItemBase

	export type Text = {
		id: Id
		kind: Kind.Text
		content: string
		duration: number
		spatialId?: Id
		animationIds?: Id[]
		styleId?: Id
		filterIds?: Id[]
	} & ItemBase


	export type Caption = {
		id: Id
		kind: Kind.Caption
		transcript: Transcription
		itemId?: Id
		start: number
		duration: number
		maxChars?: number
		maxDuration?: number
		maxSilence?: number
		spatialId?: Id
		animationIds?: Id[]
		styleId?: Id
		filterIds?: Id[]
	} & ItemBase

	export type Transition = {
		id: Id
		kind: Kind.Transition
		name: TransitionName
		duration: number
	} & ItemBase

	export type Any = (
		| Sequence
		| Stack
		| Video
		| Image
		| Audio
		| Clip
		| Text
		| Caption
		| Gap
		| Transition
		| Spatial
		| Animation
		| TextStyle
		| Filter
	)
}

export type ContainerItem = Item.Sequence | Item.Stack
export type NonContainerItem = Exclude<Item.Any, ContainerItem>
export type FilterableItem = Item.Sequence | Item.Stack | Item.Video | Item.Clip | Item.Image | Item.Text | Item.Caption
export type AudioAnimatableItem = Item.Audio | Item.Clip
export type AnimatableItem = AudioAnimatableItem | VisualAnimatableItem
export type VisualAnimatableItem = Item.Video | Item.Clip | Item.Image | Item.Text | Item.Caption

export type PlayableItem = Item.Any & {
	start: Ms
	duration: Ms
}
