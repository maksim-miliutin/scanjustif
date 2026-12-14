import { useEffect, useRef, useState } from "react";

import { brand } from "./config/brand.ts";
import { DocumentList } from "./features/choice/DocumentList.tsx";
import { addressOf, kindOfPath, type Kind } from "./features/choice/documents.ts";
import { isPlainClick } from "./features/choice/click.ts";
import { applyHead } from "./features/choice/head.ts";
import { CarePage, type CareWish } from "./features/care/CarePage.tsx";
import { DentalPage } from "./features/dental/DentalPage.tsx";
import { HearingPage } from "./features/hearing/HearingPage.tsx";
import { InvoicePage } from "./features/invoice/InvoicePage.tsx";
import { OpticalPage } from "./features/optical/OpticalPage.tsx";
import { ReceiptPage } from "./features/receipt/ReceiptPage.tsx";
import { ThemeSwitch } from "./features/theme/ThemeSwitch.tsx";

type Props = {
	/** The page the address opened: main.tsx reads it, so that the app can also be drawn at build, without a browser. */
	initialKind: Kind | null;
};

/** Where the site is served from, ending with a slash: / on scanjustif.org. */
const BASE = import.meta.env.BASE_URL;

export function App({ initialKind }: Props)
{
	// The address says which document is open, so that a link can open one and Back returns to the list.
	const [kind, setKind] = useState<Kind | null>(initialKind);
	const [receiptBusy, setReceiptBusy] = useState(false);
	const [dentalBusy, setDentalBusy] = useState(false);
	// What a link of another page asked the care list for: it opens on that kind, in all of Paris.
	const [careWish, setCareWish] = useState<CareWish | null>(null);
	// Mounted when first opened, then only hidden, so that what was typed stays.
	const [opened, setOpened] = useState<ReadonlySet<Kind>>(() => new Set(kind === null ? [] : [kind]));
	// The invoice, the optical and hearing aid quotes and the care list are only typed or read: nothing runs while they are open.
	const busy = kind === "receipt" ? receiptBusy : kind === "dental" ? dentalBusy : false;

	const listHeading = useRef<HTMLHeadingElement>(null);
	const pages = useRef<Partial<Record<Kind, HTMLDivElement | null>>>({});
	const now = useRef({ kind, busy });
	useEffect(() =>
	{
		now.current = { kind, busy };
	});
	// Whether the open document was reached from the list: going back then leaves no extra step in the history.
	const fromList = useRef(false);
	// Focus follows a move of the person, not the first load.
	const moved = useRef(false);

	function show(next: Kind | null)
	{
		fromList.current = now.current.kind === null && next !== null;
		moved.current = true;
		setKind(next);
		if (next !== null)
		{
			setOpened((before) => (before.has(next) ? before : new Set([...before, next])));
		}
	}

	/** Opens a page from a link of the site, as a new step of the history, without loading it. */
	function go(next: Kind | null)
	{
		window.history.pushState(null, "", addressOf(next, BASE));
		show(next);
	}

	useEffect(() =>
	{
		function follow()
		{
			const { kind: current, busy: running } = now.current;
			// A camera or a reading runs on the open page: the back button must not leave it running out of sight.
			if (running && current !== null)
			{
				window.history.pushState(null, "", addressOf(current, BASE));
				return;
			}

			show(kindOfPath(window.location.pathname, BASE));
		}

		window.addEventListener("popstate", follow);

		return () => window.removeEventListener("popstate", follow);
	}, []);

	useEffect(() =>
	{
		applyHead(document, kind, BASE);
		if (!moved.current)
		{
			return;
		}

		const heading = kind === null ? listHeading.current : pages.current[kind]?.querySelector("h1");
		if (heading instanceof HTMLElement)
		{
			heading.tabIndex = -1;
			heading.focus();
		}
	}, [kind]);

	/** A quote that asks something links to the care list, opened on the profession of the quote. */
	function findCare(wanted: CareWish["kind"])
	{
		setCareWish({ kind: wanted });
		go("care");
	}

	const page = (shown: Kind) => (element: HTMLDivElement | null) =>
	{
		pages.current[shown] = element;
	};

	return (
		<main>
			<header>
				<div className="brand">
					<img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={28} height={28} />
					<p className="name">{brand.name}</p>
					<span className="promise">{brand.promise}</span>
					<ThemeSwitch />
				</div>
			</header>
			{/* Not offered while a receipt is open or a quote is read, so that no camera or reading is left running out of sight. */}
			{kind !== null && !busy && (
				<a
					className="back"
					href={addressOf(null, BASE)}
					onClick={(event) =>
					{
						if (!isPlainClick(event))
						{
							return;
						}

						event.preventDefault();
						if (fromList.current)
						{
							window.history.back();
						}
						else
						{
							go(null);
						}
					}}
				>
					Tous les documents
				</a>
			)}
			{kind === null && <DocumentList heading={listHeading} onOpen={go} />}
			{opened.has("dental") && (
				<div ref={page("dental")} hidden={kind !== "dental"}>
					<DentalPage onBusyChange={setDentalBusy} onFindDentist={() => findCare("dentist")} />
				</div>
			)}
			{opened.has("optical") && (
				<div ref={page("optical")} hidden={kind !== "optical"}>
					<OpticalPage onFindOptician={() => findCare("optician")} />
				</div>
			)}
			{opened.has("hearing") && (
				<div ref={page("hearing")} hidden={kind !== "hearing"}>
					<HearingPage onFindAudiologist={() => findCare("audiologist")} />
				</div>
			)}
			{opened.has("invoice") && (
				<div ref={page("invoice")} hidden={kind !== "invoice"}>
					<InvoicePage />
				</div>
			)}
			{opened.has("care") && (
				<div ref={page("care")} hidden={kind !== "care"}>
					<CarePage wish={careWish} />
				</div>
			)}
			{opened.has("receipt") && (
				<div ref={page("receipt")} hidden={kind !== "receipt"}>
					<ReceiptPage onBusyChange={setReceiptBusy} />
				</div>
			)}
			<footer>
				<p>Version en cours de développement.</p>
			</footer>
		</main>
	);
}
