import { useState } from "react";

import { brand } from "./config/brand.ts";
import { DentalPage } from "./features/dental/DentalPage.tsx";
import { ReceiptPage } from "./features/receipt/ReceiptPage.tsx";

type Kind = "receipt" | "dental";

const KINDS: readonly (readonly [Kind, string])[] = [
	["receipt", "Ticket de caisse"],
	["dental", "Devis dentaire"],
];

export function App()
{
	const [kind, setKind] = useState<Kind>("receipt");
	const [receiptBusy, setReceiptBusy] = useState(false);
	const [dentalBusy, setDentalBusy] = useState(false);
	// Mounted when first chosen, then only hidden, so that what was typed stays.
	const [dentalOpened, setDentalOpened] = useState(false);

	return (
		<main>
			<header>
				<div className="brand">
					<img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={32} height={32} />
					<h1>{brand.name}</h1>
				</div>
				{/* One paragraph: every way to start a receipt has to fit the first screen of a small phone. */}
				<p>
					{brand.lead} <span className="promise">{brand.promise}</span>
				</p>
				{/* Not offered while a receipt is open or a quote is read, so that no camera or reading is left running out of sight. */}
				{!(kind === "receipt" ? receiptBusy : dentalBusy) && (
					<div className="kinds" role="group" aria-label="Type de document">
						{KINDS.map(([value, label]) => (
							<button
								key={value}
								type="button"
								aria-pressed={kind === value}
								onClick={() =>
								{
									setKind(value);
									setDentalOpened((opened) => opened || value === "dental");
								}}
							>
								{label}
							</button>
						))}
					</div>
				)}
			</header>
			<div hidden={kind !== "receipt"}>
				<ReceiptPage onBusyChange={setReceiptBusy} />
			</div>
			{dentalOpened && (
				<div hidden={kind !== "dental"}>
					<DentalPage onBusyChange={setDentalBusy} />
				</div>
			)}
			<footer>
				<p>Version en cours de développement.</p>
			</footer>
		</main>
	);
}
