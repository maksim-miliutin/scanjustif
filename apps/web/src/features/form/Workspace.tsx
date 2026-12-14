import { type ReactNode, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

/** From this width, the form and the answer stand side by side. */
const WIDE = "(min-width: 64rem)";

function watchWidth(change: () => void): () => void
{
	const query = window.matchMedia(WIDE);
	query.addEventListener("change", change);

	return () => query.removeEventListener("change", change);
}

/**
 * Whether the screen is wide. Null in the page drawn at build, which knows no screen: it
 * holds both the answer and the bar, and the style shows the one that fits until the page runs.
 */
function useWide(): boolean | null
{
	return useSyncExternalStore(watchWidth, () => window.matchMedia(WIDE).matches, () => null);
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
	const asSheet = wide === false && open;
	// Which of the answer and the bar the style keeps, while the width is not known yet.
	const unsure = wide === null ? " unsure" : "";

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
				className={asSheet ? "answer sheet" : `answer${unsure}`}
				aria-labelledby={titleId}
				hidden={wide === false && !open}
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
			{wide !== true && !open && (
				<div className={`live-bar${unsure}`}>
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
