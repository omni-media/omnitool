
import {AudioSampleSink} from "mediabunny"

import {AudioSinkPool} from "./sink.js"
import {ActiveStream} from "./types.js"
import {stretchSamples} from "./stretch.js"
import {itemsFrom} from "../../../handy.js"
import {Kind} from "../../../../../parts/item.js"
import {seconds} from "../../../../../../units/seconds.js"
import {TimelineFile} from "../../../../../parts/basics.js"
import {applyAnimatedGain, prepGainAnims} from "./gain.js"

export async function initStreams(
	pool: AudioSinkPool,
	items: ReturnType<typeof itemsFrom>,
	timeline: TimelineFile
): Promise<ActiveStream[]> {
	const timelineItems = new Map(timeline.items.map(item => [item.id, item]))
	const streams = await Promise.all(
		items.map(async ({item, localTime, timelineStart, ancestors}) => {
			if (item.kind !== Kind.Audio && item.kind !== Kind.Clip)
				return
			if (item.enabled === false || ancestors.some(({item}) => item.enabled === false))
				return
			if (localTime >= item.duration)
				return

			const sink = await pool.getSink(item.mediaHash)
			if (!sink)
				return

			const speed = item.speed.rate
			const mediaTime = item.start + localTime * speed
			const mediaEnd = item.start + item.duration * speed
			const offset = seconds((timelineStart - item.start / speed) / 1000)
			const start = mediaTime / 1000
			const end = mediaEnd / 1000
			const source = trimmedSamples(sink, start, end)
			const preservePitch = item.speed.preservePitch && speed !== 1
			const iter = preservePitch ? stretchSamples(source, speed, start, (mediaEnd - mediaTime) / 1000) : source
			const outputSpeed = preservePitch ? 1 : speed
			const animatedGain = prepGainAnims(item, timelineItems)

			const first = await iter.next()
			if (first.done)
				return

			let currentSample = first.value
			const timestamp = () => offset + currentSample.timestamp / outputSpeed

			return {
				offset,
				gain: item.gain,
				speed: outputSpeed,
				get currentSample() {return currentSample},
				timelineTime: () => seconds(timestamp()),
				output: () => {
					const time = timestamp()
					const localTime = (time - timelineStart / 1000) * 1000
					return {
						itemId: item.id,
						sample: animatedGain
							? applyAnimatedGain(currentSample, localTime, outputSpeed, animatedGain)
							: currentSample,
						timestamp: time,
						gain: item.gain,
						speed: outputSpeed
					}
				},
				advance: async () => {
					if (animatedGain) currentSample.close()
					const result = await iter.next()
					if (result.done)
						return false

					currentSample = result.value

					return true
				},
				cancel: async () => {
					currentSample.close()
					await iter.return()
				}
			}
		})
	)

	return streams.filter((stream): stream is ActiveStream => !!stream)
}

async function* trimmedSamples(sink: AudioSampleSink, start: number, end: number) {
	for await (const sample of sink.samples(Math.max(0, start - 0.1), end)) {
		const frameAt = (time: number) => clamp(
			Math.round((time - sample.timestamp) * sample.sampleRate), 0, sample.numberOfFrames
		)

		const from = frameAt(start)
		const to = frameAt(end)

		if (!from && to === sample.numberOfFrames) {
			yield sample
			continue
		}

		const trimmed = to > from && sample.trim(from, to)
		sample.close()

		if (trimmed)
			yield trimmed
	}
}

function clamp(value: number, min: number, max: number) {
	return Math.min(max, Math.max(min, value))
}

