import {Ms} from "../../../../../../units/ms.js"

/** Decode GIF frames on demand without retaining decoded images. */
export class Gif {
	static async open(blob: Blob) {
		const decoder = new ImageDecoder({data: await blob.arrayBuffer(), type: "image/gif"})
		try {
			await decoder.tracks.ready
			const frameEnds: number[] = []
			let duration = 0
			const count = decoder.tracks.selectedTrack?.frameCount ?? 0
			for (let frameIndex = 0; frameIndex < count; frameIndex++) {
				const {image} = await decoder.decode({frameIndex})
				duration += image.duration || 100_000
				image.close()
				frameEnds.push(duration)
			}
			if (!duration)
				throw new Error("GIF contains no frames.")
			return new Gif(decoder, frameEnds, duration)
		}
		catch (error) {
			decoder.close()
			throw error
		}
	}

	#active = 0
	#closing = false

	private constructor(
		private decoder: ImageDecoder,
		private frameEnds: number[],
		private duration: number,
	) {}

	async getFrame(time: Ms) {
		this.#active++
		let image: VideoFrame | undefined
		try {
			const timeUs = ((time * 1000 % this.duration) + this.duration) % this.duration
			const frameIndex = this.frameEnds.findIndex(end => timeUs < end)
			image = (await this.decoder.decode({frameIndex})).image
			return new VideoFrame(image, {timestamp: Math.round(time * 1000)})
		}
		finally {
			image?.close()
			this.#active--
			if (this.#closing && !this.#active)
				this.decoder.close()
		}
	}

	close() {
		this.#closing = true
		if (!this.#active)
			this.decoder.close()
	}
}
