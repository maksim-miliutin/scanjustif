let known: boolean | undefined;

/** Whether this browser can draw the map, which needs WebGL 2. Asked once. */
export function hasWebGl2(): boolean
{
	known ??= document.createElement("canvas").getContext("webgl2") !== null;

	return known;
}
