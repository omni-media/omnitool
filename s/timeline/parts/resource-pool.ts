
import {need} from "@e280/stz"
import {Hash} from "./basics.js"
import {Media} from "./media.js"
import {Resource} from "./resource.js"
import {Datafile} from "../utils/datafile.js"

export class ResourcePool {
	#map = new Map<Hash, Resource.Any>

	/** store a media file (avoids duplicates via hash) */
	async store(datafile: Datafile) {
		const media = await Media.analyze(datafile)
		const {hash} = media.datafile.checksum
		const {filename, url, blob} = media.datafile

		if (this.#map.has(hash)) {
			const alreadyExists = this.require(hash)
			alreadyExists.filename = filename
		}
		else
			this.#map.set(hash, {kind: "media", filename, url, blob, duration: media.duration})

		return media
	}

	require(hash: Hash) {
		return need(this.#map, hash)
	}

	get(hash: Hash) {
		return this.#map.get(hash)
	}

	delete(hash: Hash) {
		this.#map.delete(hash)
	}
}
