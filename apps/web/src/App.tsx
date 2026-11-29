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
					Version en cours de développement&nbsp;: seul le ticket de caisse est pris en charge, et le texte des photos
					n’est pas encore reconnu.
				</p>
			</header>
			<ReceiptPage />
		</main>
	);
}
