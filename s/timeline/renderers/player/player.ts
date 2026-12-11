
import {ms} from "../../../units/ms.js"
import {fps} from "../../../units/fps.js"
import {Playback} from "./parts/playback.js"
import {Driver} from "../../../driver/driver.js"
import {TimelineFile} from "../../parts/basics.js"
import {AudioLevelObserver} from "./parts/types.js"
import {DecoderSource, type Layer} from "../../../driver/fns/schematic.js"

type ResolveMedia = (hash: string) => DecoderSource | undefined

export class VideoPlayer {
	canvas: HTMLCanvasElement
	playback: Playback
	readonly audio: {levels: AudioLevelObserver}

	#timelineRevision = 0
	#pendingSeek: number | null = null
	#flushTask: Promise<void> | null = null

	constructor(
		private driver: Driver,
		resolveMedia: ResolveMedia,
		timeline: TimelineFile,
	) {
		this.playback = new Playback(driver, timeline, resolveMedia)
		this.audio = {levels: this.playback.audioLevels}
		this.canvas = driver.compositor.pixi.renderer.canvas
	}

	async play() {
		await this.playback.start()
	}

	pause() {
		this.playback.pause()
	}

	seek(timeMs: number) {
		this.#pendingSeek = timeMs
		return this.#flushTask ??= this.#flushSeeks().finally(() => this.#flushTask = null)
	}

	/** Mute this player's output. This doesn't affect export. */
	setMuted(muted: boolean) {
		this.playback.setMuted(muted)
	}

	setFPS(value: number) {
		this.playback.setFps(fps(value))
	}

	resize(width: number, height: number) {
		this.driver.resize(width, height)
	}

	get isSeeking() {
		return this.#flushTask !== null
	}

	get isPlaying() {
		return this.playback.isPlaying
	}

	get duration() {
		return this.playback.duration
	}

	get currentTime() {
		return this.playback.currentTime
	}

	get playbackRate() {
		return this.playback.playbackRate
	}

	set playbackRate(rate: number) {
		this.playback.playbackRate = rate
	}

	/**
	 call this whenever your timeline state changes
	*/
	async update(timeline: TimelineFile) {
		this.#timelineRevision++
		this.playback.update(timeline)
		if (!this.isPlaying)
			await this.seek(this.currentTime)
	}

	/**
	 * Reload decoders after media sources change.
	 * For example, when previously missing media becomes available.
	 */
	async reload() {
		const wasPlaying = this.isPlaying
		this.playback.reload()
		await this.seek(this.currentTime)
		if (wasPlaying) await this.play()
	}

	#cleanupLayers(layers: Layer[]) {
		for (const layer of layers) {
			if (layer.kind === "image") layer.frame.close()
			if (layer.kind === "transition") {
				layer.from.frame.close()
				layer.to.frame.close()
			}
		}
	}

	async #flushSeeks() {
		while (this.#pendingSeek !== null) {
			const next = this.#pendingSeek
			const revision = this.#timelineRevision
			this.#pendingSeek = null
			const layers = await this.playback.seek(ms(next))
			if (revision !== this.#timelineRevision) {
				this.#cleanupLayers(layers)
				continue
			}
			const frame = await this.driver.composite(layers)
			frame.close()
		}
	}
}
