import {setupDriverWork} from "./fns/work.js"
import type {DriverSchematic} from "./fns/schematic.js"
import {serveWorker} from "../features/parts/worker-portal.js"

export async function driverWorker() {
	await serveWorker<DriverSchematic["host"]>(setupDriverWork)
}
