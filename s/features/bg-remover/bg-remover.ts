import {queue} from "@e280/stz"
import {connectWorker} from "../parts/worker-portal.js"

import {BgRemoverOptions, BgRemoverSchematic, RemoverOptions} from "./types.js"


export async function makeBgRemover({spec, workerUrl, onLoading}: BgRemoverOptions) {
	const thread = await connectWorker<BgRemoverSchematic["work"]>(
		workerUrl, "OmnitoolBgRemover", {
			loading: async loading => onLoading(loading),
		},
	)

	await thread.remote.prepare(spec)

	return {
		remove: queue(async(input: RemoverOptions) =>
			await thread.remote.remove(input.frame)
		),
		dispose: () => thread.dispose()
	}
}

