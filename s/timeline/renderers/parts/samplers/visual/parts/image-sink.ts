
import {guarantee} from "@e280/stz"

import {Gif} from "./gif.js"
import {Ms} from "../../../../../../units/ms.js"
import {Hash} from "../../../../../parts/basics.js"
import {DecoderSource} from "../../../../../../driver/fns/schematic.js"

type CachedImage = ImageBitmap | Gif

export class ImageSink {
	readonly #images = new Map<Hash, Promise<CachedImage | undefined>>()
	#closed = false

	constructor(
		private resolveMedia: (hash: string) => DecoderSource | undefined,
	) {}

	async getFrame(hash: Hash, time: Ms) {
		if (this.#closed)
			return undefined

		const pending = guarantee(this.#images, hash, () => this.#loadImage(hash))

		let image: CachedImage | undefined
		try {
			image = await pending
		}
		finally {
			if (!image && this.#images.get(hash) === pending)
				this.#images.delete(hash)
		}

		if (!image || this.#closed)
			return undefined
		if (image instanceof Gif)
			return image.getFrame(time)

		return new VideoFrame(image, {timestamp: Math.round(time * 1000)})
	}

	async #loadImage(hash: Hash): Promise<CachedImage | undefined> {
		const source = this.resolveMedia(hash)
		if (!source) return undefined
		const blob = source instanceof Blob
			? source
			: await fetch(source).then(response => response.blob())

		if (
			blob.type === "image/gif" &&
			typeof ImageDecoder !== "undefined" &&
			await ImageDecoder.isTypeSupported("image/gif")
		)
			return Gif.open(blob)

		return createImageBitmap(blob)
	}

	disposeAll() {
		this.#closed = true
		for (const pending of this.#images.values())
			void pending.then(image => {
				image?.close()
			}, () => {})
		this.#images.clear()
	}
}

