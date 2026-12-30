import {deepEqual} from "@e280/stz"
import {Text, type TextStyleOptions} from "pixi.js"

import type {Id} from "../../../../../parts/basics.js"

type Size = [number, number]
type Measurement = {content: string, style?: TextStyleOptions, size: Size}

export class TextBounds {
	#items = new Map<Id, Measurement>()

	measure(id: Id, content: string, style?: TextStyleOptions): Size {
		let snapshot: TextStyleOptions | undefined
		try {
			const cached = this.#items.get(id)
			if (cached?.content === content && deepEqual(style, cached.style))
				return cached.size
			snapshot = structuredClone(style)
		} catch {
			this.#items.delete(id)
		}

		const text = new Text({text: content, style})
		const {width, height} = text.getLocalBounds()
		text.destroy()

		const size: Size = [width, height]
		if (!style || snapshot)
			this.#items.set(id, {content, style: snapshot, size})
		return size
	}
}
