import { useEffect, useRef, useState } from "react";

import { brand } from "./config/brand.ts";
import { DocumentList } from "./features/choice/DocumentList.tsx";
import { choiceOf, kindOfHash, type Kind } from "./features/choice/documents.ts";
import { CarePage, type CareWish } from "./features/care/CarePage.tsx";
import { DentalPage } from "./features/dental/DentalPage.tsx";
import { HearingPage } from "./features/hearing/HearingPage.tsx";
import { InvoicePage } from "./features/invoice/InvoicePage.tsx";
import { OpticalPage } from "./features/optical/OpticalPage.tsx";
import { ReceiptPage } from "./features/receipt/ReceiptPage.tsx";
import { ThemeSwitch } from "./features/theme/ThemeSwitch.tsx";

export function App()
{
	// The address says which document is open, so that a link can open one and Back returns to the list.
	const [kind, setKind] = useState<Kind | null>(() => kindOfHash(window.location.hash));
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

	useEffect(() =>
	{
		function follow()
		{
			const next = kindOfHash(window.location.hash);
			const { kind: current, busy: running } = now.current;
			// A camera or a reading runs on the open page: the back button must not leave it running out of sight.
			if (running && current !== null)
			{
				window.history.pushState(null, "", choiceOf(current).hash);
				return;
			}

			fromList.current = current === null && next !== null;
			moved.current = true;
			setKind(next);
			if (next !== null)
			{
				setOpened((before) => (before.has(next) ? before : new Set([...before, next])));
			}
		}

		window.addEventListener("hashchange", follow);

		return () => window.removeEventListener("hashchange", follow);
	}, []);

	useEffect(() =>
	{
		document.title = kind === null ? brand.name : `${choiceOf(kind).title} · ${brand.name}`;
		if (!moved.current)
		{
			return;
		}

		const heading = kind === null ? listHeading.current : pages.current[kind]?.querySelector("h2");
		if (heading instanceof HTMLElement)
		{
			heading.tabIndex = -1;
			heading.focus();
		}
	}, [kind]);

	const page = (shown: Kind) => (element: HTMLDivElement | null) =>
	{
		pages.current[shown] = element;
	};

	return (
		<main>
			<header>
				<div className="brand">
					<img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={28} height={28} />
					<h1>{brand.name}</h1>
					<span className="promise">{brand.promise}</span>
					<ThemeSwitch />
				</div>
			</header>
			{/* Not offered while a receipt is open or a quote is read, so that no camera or reading is left running out of sight. */}
			{kind !== null && !busy && (
				<a
					className="back"
					href="#"
					onClick={(event) =>
					{
						if (fromList.current)
						{
							event.preventDefault();
							window.history.back();
						}
					}}
				>
					Tous les documents
				</a>
			)}
			{kind === null && <DocumentList heading={listHeading} />}
			{opened.has("dental") && (
				<div ref={page("dental")} hidden={kind !== "dental"} data-document="dental">
					<DentalPage onBusyChange={setDentalBusy} onFindDentist={() => setCareWish({ kind: "dentist" })} />
				</div>
			)}
			{opened.has("optical") && (
				<div ref={page("optical")} hidden={kind !== "optical"} data-document="optical">
					<OpticalPage onFindOptician={() => setCareWish({ kind: "optician" })} />
				</div>
			)}
			{opened.has("hearing") && (
				<div ref={page("hearing")} hidden={kind !== "hearing"} data-document="hearing">
					<HearingPage onFindAudiologist={() => setCareWish({ kind: "audiologist" })} />
				</div>
			)}
			{opened.has("invoice") && (
				<div ref={page("invoice")} hidden={kind !== "invoice"} data-document="invoice">
					<InvoicePage />
				</div>
			)}
			{opened.has("care") && (
				<div ref={page("care")} hidden={kind !== "care"} data-document="care">
					<CarePage wish={careWish} />
				</div>
			)}
			{opened.has("receipt") && (
				<div ref={page("receipt")} hidden={kind !== "receipt"} data-document="receipt">
					<ReceiptPage onBusyChange={setReceiptBusy} />
				</div>
			)}
			<footer>
				<p>Version en cours de développement.</p>
			</footer>
		</main>
	);
}
