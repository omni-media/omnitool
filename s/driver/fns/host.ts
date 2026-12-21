
import {Machina} from "../parts/machina.js"
import {DriverSchematic} from "./schematic.js"

export const setupDriverHost = (machina: Machina): DriverSchematic["host"] => ({
	async world() {
		machina.count++
	},
})

