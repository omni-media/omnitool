
import {AudioSample} from "mediabunny"

import {TimeStretcher} from "./time-stretcher.js"
import {AudioMix} from "../../../../export/parts/audio-mix.js"

// The stretcher returns views into reusable buffers, so copy each result before advancing.
export async function* stretchSamples(source: AsyncGenerator<AudioSample>, speed: number, start: number, duration: number) {
	let stretcher: TimeStretcher | undefined
	let rate = 0, channels = 0, frames = 0, inputFrames = 0
	let firstTimestamp = start / speed
	let frameLimit = Infinity
	let availableDuration = duration
	const makeSample = (planes: Float32Array[] | null) => {
		if (!planes?.length) return
		const remaining = Math.min(frameLimit, Math.round(availableDuration / speed * rate)) - frames
		const count = Math.min(planes[0].length, Math.max(0, remaining))
		if (!count) return
		const data = new Float32Array(count * channels)
		for (let i = 0; i < channels; i++) data.set(planes[i].subarray(0, count), i * count)
		const timestamp = firstTimestamp + frames / rate
		frames += count
		return new AudioSample({format: 'f32-planar', sampleRate: rate, numberOfChannels: channels, timestamp, data})
	}
	for await (const chunk of mixedChunks(source)) {
		if (!stretcher) {
			rate = chunk.sampleRate
			channels = chunk.planes.length
			stretcher = new TimeStretcher(channels, rate, 1 / speed)
			firstTimestamp = chunk.timestamp / speed
			availableDuration = Math.max(0, duration - Math.max(0, chunk.timestamp - start))
		}
		inputFrames += chunk.planes[0].length
		const output = makeSample(stretcher.append(chunk.planes))
		if (output) yield output
	}
	if (stretcher) {
		frameLimit = Math.round(inputFrames / speed)
		const padding = Array.from({length: channels}, () => new Float32Array(Math.ceil(rate / 5)))
		const tail = makeSample(stretcher.append(padding))
		if (tail) yield tail
		const last = makeSample(stretcher.finalize())
		if (last) yield last
	}
}

// Mix timestamped chunks from the source before stretching, preserving gaps and overlaps.
async function* mixedChunks(source: AsyncGenerator<AudioSample>) {
	let origin = 0
	async function* planes() {
		let first = true
		for await (const sample of source) {
			try {
				if (first) {origin = sample.timestamp; first = false}
				const planes = Array.from({length: sample.numberOfChannels}, (_, planeIndex) => {
					const plane = new Float32Array(sample.numberOfFrames)
					sample.copyTo(plane, {planeIndex, format: 'f32-planar'})
					return plane
				})
				yield {planes, sampleRate: sample.sampleRate, timestamp: sample.timestamp - origin}
			} finally { sample.close() }
		}
	}
	const mixer = new AudioMix({chunkFrames: 4096, clamp: false})
	for await (const chunk of mixer.mix(planes())) {
		yield {
			sampleRate: chunk.sampleRate,
			timestamp: origin + chunk.startFrame / chunk.sampleRate,
			planes: Array.from({length: chunk.channels}, (_, channel) =>
				chunk.planar.subarray(channel * chunk.frames, (channel + 1) * chunk.frames))
		}
	}
}

