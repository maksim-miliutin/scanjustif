import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cameraToRetry, listCameras, startCamera, type CameraState } from "../../src/integrations/camera/session.ts";

class Track
{
	stopped = false;
	#ended: (() => void)[] = [];

	stop()
	{
		this.stopped = true;
	}

	addEventListener(_: "ended", listener: () => void)
	{
		this.#ended.push(listener);
	}

	endByItself()
	{
		this.#ended.forEach((listener) => listener());
	}
}

function camera(deviceId?: string)
{
	const tracks = [new Track(), new Track()];
	let grant: (stream: { getTracks: () => Track[] }) => void = () => undefined;
	let deny: (error: Error) => void = () => undefined;
	const answer = new Promise<{ getTracks: () => Track[] }>((resolve, reject) =>
	{
		grant = resolve;
		deny = reject;
	});
	const asked: unknown[] = [];
	const states: CameraState<{ getTracks: () => Track[] }>[] = [];
	const environment = {
		secure: true,
		getUserMedia: (constraints: unknown) =>
		{
			asked.push(constraints);

			return answer;
		},
	};
	const stream = { getTracks: () => tracks };
	const stop = startCamera(environment, (state) => states.push(state), deviceId);

	return {
		tracks,
		stream,
		asked,
		states,
		stop,
		async allow()
		{
			grant(stream);
			await answer;
		},
		async refuse(name: string)
		{
			deny(Object.assign(new Error("refused"), { name }));
			await answer.catch(() => undefined);
		},
	};
}

const stopped = (tracks: readonly Track[]) => tracks.map((track) => track.stopped);

describe("startCamera", () =>
{
	it("asks for the rear camera without sound, then reports the stream", async () =>
	{
		const session = camera();
		await session.allow();

		assert.deepEqual(session.asked, [
			{
				video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
				audio: false,
			},
		]);
		assert.deepEqual(session.states, [{ status: "requesting" }, { status: "live", stream: session.stream }]);
		assert.deepEqual(stopped(session.tracks), [false, false]);
	});

	it("asks for exactly the camera the user chose", async () =>
	{
		const session = camera("usb-webcam");
		await session.allow();

		assert.deepEqual(session.asked, [
			{
				video: { deviceId: { exact: "usb-webcam" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
				audio: false,
			},
		]);
	});

	it("stops every track on request", async () =>
	{
		const session = camera();
		await session.allow();
		session.stop();

		assert.deepEqual(stopped(session.tracks), [true, true]);
	});

	it("turns off a camera allowed after the user has left", async () =>
	{
		const session = camera();
		session.stop();
		await session.allow();

		assert.deepEqual(stopped(session.tracks), [true, true]);
		assert.deepEqual(session.states, [{ status: "requesting" }]);
	});

	it("says nothing about a refusal that arrives after the user has left", async () =>
	{
		const session = camera();
		session.stop();
		await session.refuse("NotAllowedError");

		assert.deepEqual(session.states, [{ status: "requesting" }]);
	});

	it("stops the rest when one track ends by itself", async () =>
	{
		const session = camera();
		await session.allow();
		session.tracks[0]?.endByItself();

		assert.deepEqual(stopped(session.tracks), [true, true]);
		assert.deepEqual(session.states.at(-1), { status: "failed", problem: "ended" });
	});

	for (const [name, problem] of [
		["NotAllowedError", "denied"],
		["SecurityError", "denied"],
		["NotFoundError", "missing"],
		["OverconstrainedError", "missing"],
		["NotReadableError", "busy"],
		["AbortError", "busy"],
		["TypeError", "failed"],
	] as const)
	{
		it(`names ${name} as ${problem}`, async () =>
		{
			const session = camera();
			await session.refuse(name);

			assert.deepEqual(session.states.at(-1), { status: "failed", problem });
		});
	}

	it("asks nothing on an insecure address or without the browser function", () =>
	{
		const states: unknown[] = [];
		let asked = 0;
		const getUserMedia = () =>
		{
			asked += 1;

			return new Promise<never>(() => undefined);
		};
		startCamera({ secure: false, getUserMedia }, (state) => states.push(state));
		startCamera({ secure: true, getUserMedia: undefined }, (state) => states.push(state));

		assert.equal(asked, 0);
		assert.deepEqual(states, [
			{ status: "failed", problem: "insecure" },
			{ status: "failed", problem: "unsupported" },
		]);
	});
});

describe("listCameras", () =>
{
	it("keeps the cameras and drops microphones and speakers", () =>
	{
		const cameras = listCameras([
			{ kind: "audioinput", deviceId: "mic", label: "Micro" },
			{ kind: "videoinput", deviceId: "built-in", label: "Caméra intégrée" },
			{ kind: "audiooutput", deviceId: "speaker", label: "Haut-parleur" },
			{ kind: "videoinput", deviceId: "usb", label: "USB Webcam" },
		]);

		assert.deepEqual(cameras, [
			{ id: "built-in", label: "Caméra intégrée" },
			{ id: "usb", label: "USB Webcam" },
		]);
	});

	it("numbers cameras the browser does not name", () =>
	{
		const cameras = listCameras([
			{ kind: "videoinput", deviceId: "a", label: "" },
			{ kind: "videoinput", deviceId: "b", label: " " },
		]);

		assert.deepEqual(cameras.map((found) => found.label), ["Caméra 1", "Caméra 2"]);
	});

	it("offers nothing while the browser hides which cameras exist", () =>
	{
		assert.deepEqual(listCameras([{ kind: "videoinput", deviceId: "", label: "" }]), []);
	});
});

describe("cameraToRetry", () =>
{
	const cameras = [{ id: "built-in", label: "Caméra intégrée" }, { id: "usb", label: "USB Webcam" }];

	it("asks again for the chosen camera while it is there", () =>
	{
		assert.equal(cameraToRetry("usb", "busy", cameras), "usb");
	});

	it("leaves the choice to the browser once the chosen camera is unplugged", () =>
	{
		assert.equal(cameraToRetry("usb", "ended", cameras.slice(0, 1)), undefined);
	});

	it("leaves the choice to the browser when the chosen camera was not found", () =>
	{
		assert.equal(cameraToRetry("usb", "missing", cameras), undefined);
	});
});
