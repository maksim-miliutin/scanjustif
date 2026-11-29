import { brand } from "./config/brand.ts";
import { ReceiptPage } from "./features/receipt/ReceiptPage.tsx";

export function App()
{
	return (
		<main>
			<header>
				<h1>{brand.name}</h1>
				<p>{brand.tagline}</p>
				<p>
					Version en cours de développement&nbsp;: seul le contrôle d’un ticket de caisse à partir de son texte est
					disponible.
				</p>
			</header>
			<ReceiptPage />
		</main>
	);
}
