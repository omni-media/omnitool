import {makeEndpoint, makePortal, Messenger, type Fns} from "@e280/renraku"
import {acceptWorkerPort, autoTransfer, offerWorkerPort} from "@e280/renraku/web"

export async function connectWorker<Remote extends Fns>(workerUrl: URL | string, name: string, host: Fns) {
	const worker = new Worker(workerUrl, {type: "module", name})
	const portal = makePortal({
		port: await acceptWorkerPort(worker),
		messenger: new Messenger<Remote>(makeEndpoint(host, {exposeAllErrors: true}), Infinity),
		autoTransfer,
	})

	return {
		remote: portal.remote,
		dispose() {
			portal.dispose()
			portal.port.close()
			worker.terminate()
		},
	}
}

export async function serveWorker<Remote extends Fns>(setup: (host: Remote) => Fns) {
	const messenger: Messenger<Remote> = new Messenger<Remote>(call => endpoint(call), Infinity)
	const endpoint = makeEndpoint(setup(messenger.remote), {exposeAllErrors: true})
	return makePortal({port: await offerWorkerPort(), messenger, autoTransfer})
}
