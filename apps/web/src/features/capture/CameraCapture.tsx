import { useEffect, useRef, useState } from "react";

import { scaleWithinLimit } from "../../domain/documents/size.ts";
import { cameraToRetry, listCameras, startCamera, type Camera, type CameraState } from "../../integrations/camera/session.ts";
import { CAMERA_MESSAGES } from "./text.ts";

type Props = {
	onPhoto: (picture: HTMLCanvasElement) => void;
	/** A picture taken with the phone's own camera application. */
	onFile: (file: File) => void;
	onClose: () => void;
};

export function CameraCapture({ onPhoto, onFile, onClose }: Props)
{
	const title = useRef<HTMLHeadingElement>(null);
	const video = useRef<HTMLVideoElement>(null);
	const turnOff = useRef<() => void>(() => undefined);
	const [attempt, setAttempt] = useState(0);
	const [camera, setCamera] = useState<CameraState<MediaStream>>({ status: "requesting" });
	// The stream whose picture has arrived. The video can still report the one before it.
	const [shown, setShown] = useState<MediaProvider | null>(null);
	const [cameras, setCameras] = useState<readonly Camera[]>([]);
	// Undefined leaves the choice to the browser, which prefers the rear camera.
	const [chosen, setChosen] = useState<string | undefined>(undefined);
	const live = camera.status === "live";
	const ready = camera.status === "live" && shown === camera.stream;

	useEffect(() => title.current?.focus(), []);

	// Leaving this screen, in any way, runs the cleanup and turns the camera off.
	useEffect(() =>
	{
		turnOff.current = startCamera<MediaStream>(
			{
				secure: window.isSecureContext,
				getUserMedia: navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices),
			},
			setCamera,
			chosen,
		);

		return () => turnOff.current();
	}, [attempt, chosen]);

	// Listed again once access is allowed, and when a webcam is plugged in or removed.
	useEffect(() =>
	{
		const media = navigator.mediaDevices;
		if (media?.enumerateDevices === undefined)
		{
			return;
		}

		let over = false;
		function refresh()
		{
			media.enumerateDevices().then(
				(devices) =>
				{
					if (!over)
					{
						setCameras(listCameras(devices));
					}
				},
				// Without the list the camera still works, only the choice is not offered.
				() => undefined,
			);
		}

		refresh();
		media.addEventListener("devicechange", refresh);

		return () =>
		{
			over = true;
			media.removeEventListener("devicechange", refresh);
		};
	}, [live]);

	useEffect(() =>
	{
		function stopWhenHidden()
		{
			if (document.visibilityState === "hidden")
			{
				turnOff.current();
				setCamera((current) => (current.status === "failed" ? current : { status: "failed", problem: "ended" }));
			}
		}

		document.addEventListener("visibilitychange", stopWhenHidden);

		return () => document.removeEventListener("visibilitychange", stopWhenHidden);
	}, []);

	useEffect(() =>
	{
		if (camera.status === "live" && video.current !== null)
		{
			video.current.srcObject = camera.stream;
			// "autoPlay" covers a browser that refuses this call.
			video.current.play().catch(() => undefined);
		}
	}, [camera]);

	function restart(deviceId: string | undefined)
	{
		setCamera({ status: "requesting" });
		setChosen(deviceId);
		setAttempt((current) => current + 1);
	}

	function capture()
	{
		const source = video.current;
		if (source === null || source.videoWidth === 0)
		{
			return;
		}

		const scale = scaleWithinLimit(source.videoWidth, source.videoHeight, 1);
		const picture = document.createElement("canvas");
		picture.width = Math.floor(source.videoWidth * scale);
		picture.height = Math.floor(source.videoHeight * scale);
		picture.getContext("2d")?.drawImage(source, 0, 0, picture.width, picture.height);
		turnOff.current();
		onPhoto(picture);
	}

	const inUse = camera.status === "live" ? camera.stream.getVideoTracks()[0]?.getSettings().deviceId : undefined;

	return (
		<section aria-labelledby="camera-title">
			<h2 id="camera-title" ref={title} tabIndex={-1}>
				Photo du document
			</h2>
			{/* Before the first answer there is no camera to show as the current one. */}
			{cameras.length > 1 && (camera.status !== "requesting" || chosen !== undefined) && (
				<p>
					<label htmlFor="camera-choice">Caméra</label>
					<select
						id="camera-choice"
						value={chosen ?? inUse ?? ""}
						onChange={(event) => restart(event.target.value)}
					>
						{cameras.map((found) => (
							<option key={found.id} value={found.id}>
								{found.label}
							</option>
						))}
					</select>
				</p>
			)}
			{camera.status === "failed" ? (
				<>
					<p role="alert">{CAMERA_MESSAGES[camera.problem]}</p>
					<div className="import">
						<label htmlFor="camera-file">Choisir ou prendre une photo avec l’appareil</label>
						<input
							id="camera-file"
							type="file"
							accept="image/*"
							capture="environment"
							onChange={(event) =>
							{
								const file = event.target.files?.[0];
								if (file !== undefined)
								{
									onFile(file);
								}
							}}
						/>
					</div>
				</>
			) : (
				<>
					<p role="status">
						{camera.status === "requesting" ? "Demande d’accès à la caméra…" : ready ? "" : "Ouverture de la caméra…"}
					</p>
					{/* Some versions of Safari report a stream only once it plays. */}
					<video
						ref={video}
						playsInline
						muted
						autoPlay
						onLoadedData={(event) => setShown(event.currentTarget.srcObject)}
						onPlaying={(event) => setShown(event.currentTarget.srcObject)}
					/>
				</>
			)}
			<div className="actions sticky">
				{camera.status !== "failed" && (
					<button type="button" disabled={!ready} onClick={capture}>
						Photographier
					</button>
				)}
				{camera.status === "failed" && camera.problem !== "insecure" && camera.problem !== "unsupported" && (
					<button type="button" onClick={() => restart(cameraToRetry(chosen, camera.problem, cameras))}>
						Réessayer
					</button>
				)}
				<button type="button" onClick={onClose}>
					Fermer la caméra
				</button>
			</div>
		</section>
	);
}
