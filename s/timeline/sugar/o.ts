import {hex} from "@e280/stz"
import {TextStyleOptions} from "pixi.js"

import {Media} from "../parts/media.js"
import {anim, transform} from "./helpers.js"
import {Id, TimelineFile} from "../parts/basics.js"
import {FilterAction, FilterActions} from "../parts/filters.js"
import {ContainerArgs, parseContainerArgs} from "./container.js"
import {filters, FilterParams, FilterType} from "../parts/filters.js"
import {Transcription} from "../../features/speech/transcribe/types.js"
import {Crop, FilterableItem, Item, ItemBase, Kind, Speed, AnimatableItem, VisualAnimatableItem} from "../parts/item.js"
import {animationPresets, makeAnimationPresets, animatableProperties} from "../parts/animations/registry.js"
import {TransitionAction, TransitionActions, transitions, TransitionName} from "../parts/transitions.js"
import {AnimationPreset, PresetAnimateAction, PresetAnimateActions, PresetAnimation, PresetOptions} from "../parts/animations/types.js"
import {CaptionAction, CaptionActions, captionDuration, CaptionOptions, CaptionPreset, captionPresets, CaptionSourceItem} from "../parts/captions.js"
import {AnimateAction, Interpolation, Keyframes, ScalarAnimation, Transform, TransformAnimation, AnimationInput, AnimationValue, Animations, AnimationTarget} from "../types.js"

type AnimateActions = {
	[TKey in keyof Animations]-?: AnimateAction<TKey>
}

type ContainerFactory<T extends Item.Sequence | Item.Stack> = {
	(...children: Item.Any[]): T
	(options: ItemBase, ...children: Item.Any[]): T
}

export class O {
	constructor(public state: {timeline: TimelineFile}) {}

	#getId() { return hex.random(16) }

	require<T extends Item.Any>(id: Id | undefined) {
    if (id === undefined)
    	return undefined
    const item = this.state.timeline.items.find(item => item.id === id)
    return item as T | undefined
	}

	get timeline() {
		return this.state.timeline
	}

  #mutate(fn: (project: TimelineFile) => TimelineFile) {
    this.state.timeline = fn(this.state.timeline)
  }

	register(item: Item.Any) {
		this.#mutate(state => ({
			...state,
			items: [...state.items, item]
		}))
	}

  textStyle = (style: TextStyleOptions): Item.TextStyle => {
		const item = {
			id: this.#getId(),
			kind: Kind.TextStyle,
			style,
		} as Item.TextStyle
		this.register(item)
		return item
  }

	spatial = (value?: Transform, crop?: Crop, origin?: [number, number]): Item.Spatial => {
		const item: Item.Spatial = {
			id: this.#getId(),
			kind: Kind.Spatial,
			transform: value ?? transform(),
			crop,
			origin,
		}
		this.register(item)
		return item
	}

	#registerAnimation = (anims: Animations): Item.Animation => {
		const item: Item.Animation = {
			id: this.#getId(),
			kind: Kind.Animation,
			anims,
		}
		this.register(item)
		return item
	}

	#attachAnimation = <T extends AnimatableItem>(item: T, animation: Item.Animation): T => {
		const next = {
			...item,
			animationIds: [...(item.animationIds ?? []), animation.id]
		}
		this.set<T>(item.id, next as Partial<T>)
		return next
	}

	#animationPresets = makeAnimationPresets(
		anim.scalar,
		anim.transform,
		transform,
	)

	#makeFilter = <TFilter extends FilterType>(type: TFilter) => {
		const make = (params?: FilterParams<TFilter>) => {
			const item: Item.Filter<TFilter> = {
				id: this.#getId(),
				kind: Kind.Filter,
				type,
				params,
			}
			this.register(item)
			return item
		}

		const action = (<T extends FilterableItem>(item: T, params?: FilterParams<TFilter>): T => {
			const filter = make(params)
			const next = {
				...item,
				filterIds: [...(item.filterIds ?? []), filter.id]
			}
			this.set<T>(item.id, next as Partial<T>)
			return next
		}) as FilterAction<TFilter>

		action.make = make
		return action
	}

	#makeFilters = (): FilterActions => {
		const entries = Object.entries(filters)
			.map(([name, filter]) => [name, this.#makeFilter(filter.type)])
		return Object.fromEntries(entries) as FilterActions
	}

	filter = this.#makeFilters()

	#makeAnimationValue = <TKey extends keyof Animations>(
		key: TKey,
		terp: Interpolation,
		track: AnimationInput<TKey>
	): AnimationValue<TKey> =>
		(
			key === "transform"
				? anim.transform(terp, track as Keyframes<Transform>)
				: anim.scalar(terp, track as Keyframes)
		) as AnimationValue<TKey>

	#makeAnimate = <TKey extends keyof Animations>(key: TKey): AnimateAction<TKey> => {
		const make = (terp: Interpolation, track: AnimationInput<TKey>) =>
			this.#registerAnimation({
				[key]: this.#makeAnimationValue(key, terp, track)
			} as Pick<Animations, TKey>)

		const action = (<T extends AnimationTarget<TKey>>(
			item: T,
			terp: Interpolation,
			track: AnimationInput<TKey>
		): T => {
			const animation = make(terp, track)
			return this.#attachAnimation(item, animation)
		}) as AnimateAction<TKey>

		action.make = make
		return action
	}

	#makePresetAnimate = <TKey extends AnimationPreset>(key: TKey): PresetAnimateAction => {
		const make = (options?: PresetOptions) => {
			const preset = animationPresets[key]
			const anim = this.#animationPresets[key](options as never) as PresetAnimation
			return this.#registerAnimation(
				preset.type === "motion"
					? {transform: anim as TransformAnimation}
					: {opacity: anim as ScalarAnimation}
			)
		}

		const action = (<T extends VisualAnimatableItem>(item: T, options?: PresetOptions): T => {
			const animation = make(options)
			return this.#attachAnimation(item, animation)
		}) as PresetAnimateAction

		action.make = make
		const makeAnchored = (edge: "enter" | "exit", options?: Omit<PresetOptions, "offset">) => {
			const {from, to, terp} = options ?? {}
			const duration = options?.duration ?? animationPresets[key].defaults.duration
			if (!Number.isFinite(duration) || duration <= 0) throw new RangeError("Animation duration must be positive and finite.")
			const animation: Item.Animation = {...make({duration, from, to, terp} as PresetOptions), label: animationPresets[key].label, anchor: {edge, duration}}
			this.set<Item.Animation>(animation.id, animation)
			return animation
		}
		action.makeEnter = options => makeAnchored("enter", options)
		action.makeExit = options => makeAnchored("exit", options)
		return action
	}

	#makeAnimateActions = (): AnimateActions => {
		const entries = Object.keys(animatableProperties)
			.map(key => [key, this.#makeAnimate(key as keyof Animations)])
		return Object.fromEntries(entries) as AnimateActions
	}

	#makePresetAnimateActions = (): PresetAnimateActions => {
		const entries = Object.keys(animationPresets)
			.map(key => [key, this.#makePresetAnimate(key as AnimationPreset)])
		return Object.fromEntries(entries) as PresetAnimateActions
	}

	#makeAudioFade = (name: "fadeIn" | "fadeOut") => {
		type Options = {duration?: number, offset?: number, from?: number, to?: number, terp?: Interpolation}
		const make = (options?: Options) => {
			const duration = options?.duration ?? 700
			if (!Number.isFinite(duration) || duration <= 0) throw new RangeError("Animation duration must be positive and finite.")
			const offset = options?.offset ?? 0
			const from = options?.from ?? (name === "fadeIn" ? 0 : 1)
			const to = options?.to ?? (name === "fadeIn" ? 1 : 0)
			return this.animate.gain.make(options?.terp ?? "linear", [[offset, from], [offset + duration, to]])
		}
		const makeAnchored = (edge: "enter" | "exit", options?: Omit<Options, "offset">) => {
			const {from, to, terp} = options ?? {}
			const duration = options?.duration ?? 700
			const animation: Item.Animation = {...make({duration, from, to, terp}),
				label: name === "fadeIn" ? "Fade in" : "Fade out", anchor: {edge, duration}}
			this.set<Item.Animation>(animation.id, animation)
			return animation
		}
		return {make, makeEnter: (options?: Omit<Options, "offset">) => makeAnchored("enter", options),
			makeExit: (options?: Omit<Options, "offset">) => makeAnchored("exit", options)}
	}

	animate = {
		...this.#makeAnimateActions(),
		presets: this.#makePresetAnimateActions(),
		audioPresets: {fadeIn: this.#makeAudioFade("fadeIn"), fadeOut: this.#makeAudioFade("fadeOut")},
	}

	sequence: ContainerFactory<Item.Sequence> = (...args: ContainerArgs<Item.Any>) => {
		const {options, children} = parseContainerArgs(args)
		const item =  {
			...options,
			id: this.#getId(),
			kind: Kind.Sequence,
			childrenIds: children.map(item => item.id)
		} as Item.Sequence
		this.register(item)
		return item
	}

	stack: ContainerFactory<Item.Stack> = (...args: ContainerArgs<Item.Any>) => {
		const {options, children} = parseContainerArgs(args)
		const item = {
			...options,
			id: this.#getId(),
			kind: Kind.Stack,
			childrenIds: children.map(item => item.id)
		} as Item.Stack
		this.register(item)
		return item
	}

	video = (
		media: Media,
		options?: {
			start?: number,
			speed?: Partial<Speed>
			duration?: number
			label?: string
			enabled?: boolean
		}): Item.Video => {

		if(!media.hasVideo)
			throw new Error(`Video clip error: media "${media.datafile.filename}" has no video track.`)

		const speed = (options?.speed?.rate ?? 1)
		if (!Number.isFinite(speed) || speed <= 0)
			throw new RangeError("Speed must be positive and finite.")

		const item: Item.Video = {
			kind: Kind.Video,
			id: this.#getId(),
			label: options?.label,
			enabled: options?.enabled,
			mediaHash: media.datafile.checksum.hash,
			start: options?.start ?? 0,
			speed: {rate: speed, preservePitch: options?.speed?.preservePitch ?? false},
			duration: options?.duration ?? Math.max(0, media.duration - (options?.start ?? 0)) / speed
		}
		this.register(item)
		return item
	}

	clip = (
		media: Media,
		options?: {
			start?: number,
			speed?: Partial<Speed>
			duration?: number,
			gain?: number
			label?: string
			enabled?: boolean
		}): Item.Clip => {

		if (!media.hasVideo && !media.hasAudio)
			throw new Error(`Clip error: media "${media.datafile.filename}" has no audio or video track.`)

		const speed = (options?.speed?.rate ?? 1)
		if (!Number.isFinite(speed) || speed <= 0)
			throw new RangeError("Speed must be positive and finite.")

		const item: Item.Clip = {
			kind: Kind.Clip,
			id: this.#getId(),
			label: options?.label,
			enabled: options?.enabled,
			mediaHash: media.datafile.checksum.hash,
			start: options?.start ?? 0,
			speed: {rate: speed, preservePitch: options?.speed?.preservePitch ?? false},
			duration: options?.duration ?? Math.max(0, media.duration - (options?.start ?? 0)) / speed,
			gain: options?.gain ?? 1,
		}
		this.register(item)
		return item
	}

	image = (
		media: Media,
		options?: {
			duration?: number
			label?: string
			enabled?: boolean
		}): Item.Image => {

		if(!media.isImage)
			throw new Error(`Image error: media "${media.datafile.filename}" is not an image.`)

		const item: Item.Image = {
			kind: Kind.Image,
			id: this.#getId(),
			label: options?.label,
			enabled: options?.enabled,
			mediaHash: media.datafile.checksum.hash,
			duration: options?.duration ?? 2000
		}
		this.register(item)
		return item
	}

	audio = (
		media: Media,
		options?: {
			start?: number,
			speed?: Partial<Speed>
			duration?: number,
			gain?: number
			label?: string
			enabled?: boolean
		}): Item.Audio => {

		if(!media.hasAudio)
			throw new Error(`Audio clip error: media "${media.datafile.filename}" has no audio track.`)

		const speed = (options?.speed?.rate ?? 1)
		if (!Number.isFinite(speed) || speed <= 0)
			throw new RangeError("Speed must be positive and finite.")

		const item: Item.Audio = {
			kind: Kind.Audio,
			id: this.#getId(),
			label: options?.label,
			enabled: options?.enabled,
			mediaHash: media.datafile.checksum.hash,
			start: options?.start ?? 0,
			speed: {rate: speed, preservePitch: options?.speed?.preservePitch ?? false},
			duration: options?.duration ?? Math.max(0, media.duration - (options?.start ?? 0)) / speed,
			gain: options?.gain ?? 1
		}
		this.register(item)
		return item
	}

	text = (content: string, options?: {
			duration?: number,
			styles?: TextStyleOptions
			label?: string
			enabled?: boolean
		}): Item.Text => {

		const item = {
			id: this.#getId(),
			label: options?.label,
			enabled: options?.enabled,
			content,
			kind: Kind.Text,
			duration: options?.duration ?? 2000
		} as Item.Text

		if(options?.styles)
			item.styleId = this.textStyle(options.styles).id

		this.register(item)
		return item
	}

	#makeCaption = (
		transcript: Transcription,
		preset: CaptionPreset,
		options?: CaptionOptions,
	): Item.Caption => {
		const start = options?.start ?? 0
		const duration = options?.duration ?? Math.max(0, captionDuration(transcript, options) - start)
		const item: Item.Caption = {
			id: this.#getId(),
			kind: Kind.Caption,
			label: options?.label,
			enabled: options?.enabled,
			transcript,
			itemId: options?.itemId,
			start,
			duration,
			maxChars: options?.maxChars,
			maxDuration: options?.maxDuration,
			maxSilence: options?.maxSilence,
		}

		item.styleId = this.textStyle(options?.styles ?? preset.styles).id
		item.spatialId = this.spatial(transform(preset.transform)).id

		this.register(item)
		return item
	}

	#makeCaptionAction = (preset: CaptionPreset): CaptionAction => {
		const make = (transcript: Transcription, options?: CaptionOptions) =>
			this.#makeCaption(transcript, preset, options)

		const action = ((item: CaptionSourceItem, transcript: Transcription, options?: CaptionOptions): Item.Stack => {
			const caption = make(transcript, {
				...options,
				itemId: item.id,
				start: options?.start ?? item.start,
				duration: options?.duration ?? item.duration,
			})
			return this.stack(caption, item)
		}) as CaptionAction

		action.make = make
		return action
	}

	#makeCaptionPresetActions = () => {
		const entries = Object.entries(captionPresets)
			.map(([name, preset]) => [name, this.#makeCaptionAction(preset)])
		return Object.fromEntries(entries) as CaptionActions["presets"]
	}

	captions = Object.assign(
		this.#makeCaptionAction(captionPresets.default),
		{presets: this.#makeCaptionPresetActions()}
	) as CaptionActions

	gap = (duration: number, options?: ItemBase): Item.Gap => {
		const item = {
			id: this.#getId(),
			kind: Kind.Gap,
			label: options?.label,
			enabled: options?.enabled,
			duration
		} as Item.Gap
		this.register(item)
		return item
	}

	#makeTransition = (key: TransitionName): TransitionAction => {
		return (duration: number, options?: ItemBase): Item.Transition => {
			const item: Item.Transition = {
				id: this.#getId(),
				kind: Kind.Transition,
				label: options?.label,
				enabled: options?.enabled,
				name: transitions[key].name,
				duration,
			}
			this.register(item)
			return item
		}
	}

	#makeTransitions = (): TransitionActions => {
		const entries = Object.keys(transitions)
			.map(key => [key, this.#makeTransition(key as TransitionName)])
		return Object.fromEntries(entries) as TransitionActions
	}

	transition = this.#makeTransitions()

  addChildren(parent: Item.Stack | Item.Sequence, ...items: Item.Any[]) {
		this.#mutate(state => {
			const parentItem = state.items.find(({id}) => id === parent.id) as Item.Stack
			parentItem.childrenIds.push(...items.map(item => item.id))
			return state
		})
  }

	set = <K extends Item.Any>(
		id: Id,
		partial: Partial<K>
	) => {
		this.#mutate(project => ({
			...project,
			items: project.items.map(item =>
				item.id === id
					? { ...item, ...partial }
					: item
			)
		}))
	}
}

