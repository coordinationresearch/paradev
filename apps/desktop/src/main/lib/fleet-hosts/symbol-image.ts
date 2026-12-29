import { nativeImage } from "electron";
import { type FleetHost, readFleetHosts } from "./fleet-hosts";

/** A Mac in Fleet's list with its SF Symbol drawn as a PNG data URL. */
export interface DrawnFleetHost extends FleetHost {
	image: string | null;
}

const drawn = new Map<string, string | null>();

/** macOS draws the symbol; null when it has none by that name. */
function symbolImage(symbol: string): string | null {
	const known = drawn.get(symbol);
	if (known !== undefined) return known;
	const image = nativeImage.createFromNamedImage(symbol, {
		pointSize: 48,
		weight: "medium",
	});
	const url = image.isEmpty() ? null : image.toDataURL();
	drawn.set(symbol, url);
	return url;
}

/** Fleet's Mac list by ParaDev host id, each Mac with its picture. */
export async function drawFleetHosts(): Promise<
	Record<string, DrawnFleetHost>
> {
	return Object.fromEntries(
		Object.entries(await readFleetHosts()).map(([id, host]) => [
			id,
			{ ...host, image: host.symbol ? symbolImage(host.symbol) : null },
		]),
	);
}
