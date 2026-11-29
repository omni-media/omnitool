
import {O} from "./o.js"
import {Item} from "../parts/item.js"
import {Media} from "../parts/media.js"
import {Driver} from "../../driver/driver.js"
import {Datafile} from "../utils/datafile.js"
import {TimelineFile} from "../parts/basics.js"
import {ResourcePool} from "../parts/resource-pool.js"
import {VideoPlayer} from "../renderers/player/player.js"
import {ExportConfig, ExportProgress, produce} from "../renderers/export/produce.js"

export type RenderOptions = {
	onProgress?: (progress: ExportProgress) => void
	config?: ExportConfig
}

export class Omni {
	resources = new ResourcePool()
	#missing = new Set<string>()

	#resolveMedia = (hash: string) => {
		const resource = this.resources.get(hash)
		if (!resource && !this.#missing.has(hash)) {
			this.#missing.add(hash)
			console.warn("Missing media source", {hash})
		}
		return resource?.url
	}

	constructor(private driver: Driver) {}

	load = async<S extends Record<string, Promise<Datafile>>>(spec: S) => {
		return Object.fromEntries(await Promise.all(Object.entries(spec).map(
			async ([key, value]) => [key, await this.resources.store(await value)]
		))) as {[K in keyof S]: Media}
	}

	timeline = (fn: (o: O) => Item.Any): TimelineFile => {
		const o = new O({
			timeline: {
				format: "timeline",
				info: "https://omniclip.app/",
				version: 1,
				items: [],
				rootId: ""
			}
		})
		const root = fn(o)
		o.timeline.rootId = root.id
		return o.timeline
	}

	playback = async (timeline: TimelineFile) => {
		return new VideoPlayer(
			this.driver,
			this.#resolveMedia,
			timeline,
		)
	}

	render = async (
		timeline: TimelineFile,
		options: RenderOptions = {},
	) => {
		const {onProgress, config} = options
		return produce({
			timeline,
			driver: this.driver,
			resolveMedia: this.#resolveMedia,
			onProgress,
			config,
		})
	}
}

