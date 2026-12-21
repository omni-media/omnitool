import {defer, once} from "@e280/stz"
import type {AutomaticSpeechRecognitionPipeline} from "@huggingface/transformers"

import {loadPipe} from "../../parts/load-pipe.js"
import {transcribe} from "./parts/transcribe.js"
import {serveWorker} from "../../parts/worker-portal.js"
import {TranscriberSchematic, TranscriberSpec} from "./types.js"

export async function setupTranscriberWorker() {
	const deferred = defer<{pipe: AutomaticSpeechRecognitionPipeline, spec: TranscriberSpec}>()

	await serveWorker<TranscriberSchematic["host"]>(host => ({
		prepare: once(async(spec: TranscriberSpec) => {
			deferred.resolve({
				spec,
				pipe: await loadPipe({
					spec,
					task: "automatic-speech-recognition",
					onLoading: loading => host.loading(loading),
				}) as AutomaticSpeechRecognitionPipeline
			})
		}),
		transcribe: async(request) => {
			const {pipe, spec} = await deferred.promise
			return transcribe({
				pipe,
				spec,
				request,
				callbacks: {
					onReport: report => host.deliverReport(report),
					onTranscription: text => host.deliverTranscription(text),
				},
			})
		}
	}))
}
