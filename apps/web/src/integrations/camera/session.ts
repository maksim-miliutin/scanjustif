export type CameraProblem = "insecure" | "unsupported" | "denied" | "missing" | "busy" | "ended" | "failed";

/** The part of a MediaStream the session needs. */
export type Stoppable = {
	getTracks: () => readonly {
		stop: () => void;
		addEventListener: (type: "ended", listener: () => void) => void;
	}[];
};

export type CameraState<Stream> =
	| { status: "requesting" }
	| { status: "live"; stream: Stream }
	| { status: "failed"; problem: CameraProblem };

export type CameraConstraints = {
	video: {
		width: { ideal: number };
		height: { ideal: number };
		facingMode?: { ideal: string };
		deviceId?: { exact: string };
	};
	audio: false;
};

/** The chosen camera, or else the rear one where a device has it. */
function constraintsFor(deviceId: string | undefined): CameraConstraints
{
	const which = deviceId === undefined ? { facingMode: { ideal: "environment" } } : { deviceId: { exact: deviceId } };

	// "ideal" never makes the request fail. A larger picture is easier to read.
	return { video: { ...which, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false };
}

export type Camera = { id: string; label: string };

/** The cameras a browser lists. It gives their names only after the user has allowed access. */
export function listCameras(devices: readonly { kind: string; deviceId: string; label: string }[]): Camera[]
{
	return devices
		.filter((device) => device.kind === "videoinput" && device.deviceId !== "")
		.map((device, index) => ({ id: device.deviceId, label: device.label.trim() || `Caméra ${index + 1}` }));
}

/** The camera to ask for after a problem. Undefined when the chosen one is gone. */
export function cameraToRetry(chosen: string | undefined, problem: CameraProblem, cameras: readonly Camera[]): string | undefined
{
	return problem !== "missing" && cameras.some((camera) => camera.id === chosen) ? chosen : undefined;
}

export type CameraEnvironment<Stream> = {
	secure: boolean;
	getUserMedia: ((constraints: CameraConstraints) => Promise<Stream>) | undefined;
};

const PROBLEMS: Record<string, CameraProblem> = {
	NotAllowedError: "denied",
	SecurityError: "denied",
	NotFoundError: "missing",
	OverconstrainedError: "missing",
	NotReadableError: "busy",
	AbortError: "busy",
};

/**
 * Asks for a camera and reports what happens. The returned function turns it off.
 * After it has run nothing more is reported, and a stream that arrives late is stopped.
 */
export function startCamera<Stream extends Stoppable>(
	{ secure, getUserMedia }: CameraEnvironment<Stream>,
	report: (state: CameraState<Stream>) => void,
	deviceId?: string,
): () => void
{
	if (!secure || getUserMedia === undefined)
	{
		report({ status: "failed", problem: secure ? "unsupported" : "insecure" });

		return () => undefined;
	}

	let stream: Stream | null = null;
	let over = false;

	function stop()
	{
		over = true;
		stream?.getTracks().forEach((track) => track.stop());
		stream = null;
	}

	function fail(problem: CameraProblem)
	{
		if (!over)
		{
			stop();
			report({ status: "failed", problem });
		}
	}

	report({ status: "requesting" });
	getUserMedia(constraintsFor(deviceId)).then(
		(granted) =>
		{
			if (over)
			{
				granted.getTracks().forEach((track) => track.stop());

				return;
			}

			stream = granted;
			granted.getTracks().forEach((track) => track.addEventListener("ended", () => fail("ended")));
			report({ status: "live", stream: granted });
		},
		(error: unknown) => fail(PROBLEMS[error instanceof Error ? error.name : ""] ?? "failed"),
	);

	return stop;
}
