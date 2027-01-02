import {AudioSample} from "mediabunny"

import {Item, Kind} from "../../../../../parts/item.js"
import {prepareAnimationTime, prepareScalarAnimation} from "../../../../../utils/anim.js"

/** Resolve gain animations once per stream. All tracks hold outside their keyframe range and multiply together. */
export function prepGainAnims(item: Item.Audio | Item.Clip, items: Map<string, Item.Any>) {
	const resolvers = (item.animationIds ?? []).flatMap(id => {
		const animation = items.get(id)
		if (animation?.kind !== Kind.Animation || animation.enabled === false || !animation.anims.gain?.track.length)
			return []
		const resolve = prepareScalarAnimation(animation.anims.gain)
		const timeFor = prepareAnimationTime(animation, item.duration)
		return [(time: number) => resolve(timeFor(time))]
	})
	if (!resolvers.length) return

	return (time: number) => {
		let value = 1
		for (const resolve of resolvers)
			value *= resolve(time)
		return value
	}
}

/** Apply gain in item-local timeline time; samples may play at a different source rate. */
export function applyAnimatedGain(sample: AudioSample, localTime: number, speed: number, gainAt: (time: number) => number) {
	const {numberOfFrames: frames, numberOfChannels: channels, sampleRate} = sample
	const data = new Float32Array(frames * channels)
	for (let channel = 0; channel < channels; channel++)
		sample.copyTo(data.subarray(channel * frames, (channel + 1) * frames), {planeIndex: channel, format: "f32-planar"})

	for (let frame = 0; frame < frames; frame++) {
		const gain = gainAt(localTime + frame * 1000 / (sampleRate * speed))
		for (let channel = 0; channel < channels; channel++)
			data[channel * frames + frame] *= gain
	}

	return new AudioSample({format: "f32-planar", sampleRate, numberOfChannels: channels, timestamp: sample.timestamp, data})
}
