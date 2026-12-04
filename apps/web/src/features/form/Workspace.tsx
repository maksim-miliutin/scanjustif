import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

/** From this width, the form and the answer stand side by side. */
const WIDE = "(min-width: 64rem)";

function useWide(): boolean
{
	const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
	useEffect(() =>
	{
		const query = window.matchMedia(WIDE);
		const follow = () => setWide(query.matches);
		query.addEventListener("change", follow);

		return () => query.removeEventListener("change", follow);
	}, []);

	return wide;
}

type Props = {
	/** The form. */
	children: ReactNode;
	/** What the person learns from the form as it is now. */
	answer: ReactNode;
	/** The answer in one line, for the bar of a phone and for screen readers. */
	summary: string;
	/** A second, quieter line under the summary on the bar. */
	detail: string;
	/** Something is to be asked: the mark of the bar says so. */
	asking: boolean;
};

/**
 * The form and its answer. On a wide screen the answer stays beside the form. On a phone
 * a bar at the bottom tells the answer in one line, and opens it over the form.
 */
export function Workspace({ children, answer, summary, detail, asking }: Props)
{
	const wide = useWide();
	const [open, setOpen] = useState(false);
	const titleId = useId();
	const sheet = useRef<HTMLElement>(null);
	const opener = useRef<HTMLButtonElement>(null);
	const wasOpen = useRef(false);
	const asSheet = !wide && open;

	// Opening moves the focus to the answer, closing brings it back to the bar. Before the
	// screen is drawn, so that no one meets the page without its focus.
	useLayoutEffect(() =>
	{
		if (asSheet)
		{
			sheet.current?.querySelector<HTMLElement>("h2")?.focus();
		}
		else if (wasOpen.current)
		{
			opener.current?.focus();
		}

		wasOpen.current = asSheet;
	}, [asSheet]);

	return (
		<div className="workspace">
			{/* While the answer covers the form, the form cannot be reached behind it. */}
			<div className="entry" inert={asSheet}>
				{children}
			</div>
			<aside
				ref={sheet}
				className={asSheet ? "answer sheet" : "answer"}
				aria-labelledby={titleId}
				hidden={!wide && !open}
				{...(asSheet ? { role: "dialog", "aria-modal": true } : {})}
				onKeyDown={(event) =>
				{
					if (asSheet && event.key === "Escape")
					{
						setOpen(false);
					}
				}}
			>
				{asSheet && (
					<button type="button" className="close" onClick={() => setOpen(false)}>
						Revenir à la saisie
					</button>
				)}
				<h2 id={titleId} tabIndex={-1}>
					Points à vérifier
				</h2>
				{answer}
			</aside>
			{asSheet && <div className="scrim" aria-hidden="true" onClick={() => setOpen(false)} />}
			{!wide && !open && (
				<div className="live-bar">
					<p>
						<span className={asking ? "sign asking" : "sign"} aria-hidden="true" />
						<span>
							<strong>{summary}</strong>
							<span>{detail}</span>
						</span>
					</p>
					<button ref={opener} type="button" onClick={() => setOpen(true)}>
						Voir
					</button>
				</div>
			)}
			{/* Said once each time the answer changes, not at each key. */}
			<p className="visually-hidden" aria-live="polite">
				{summary}
			</p>
		</div>
	);
}
