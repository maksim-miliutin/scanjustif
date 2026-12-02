type Props = {
	onFile: (file: File) => void;
	/** Defaults suit a receipt. Two screens can be on the page, so each needs its own id. */
	id?: string;
	label?: string;
	accept?: string;
	/** Null shows no hint. */
	hint?: string | null;
	/** Asks a phone to open its camera rather than its files. */
	capture?: "environment";
	disabled?: boolean;
};

export function FileImport(props: Props)
{
	const {
		onFile,
		id = "document-file",
		label = "Importer un fichier",
		accept = "application/pdf,image/jpeg,image/png,image/webp",
		hint = "Photo JPG, PNG, WebP ou PDF de 10 pages au plus, jusqu’à 20\u00a0Mio. Le fichier reste sur cet appareil.",
		capture,
		disabled = false,
	} = props;

	return (
		<div className="import">
			<label htmlFor={id}>{label}</label>
			<input
				id={id}
				className="file"
				type="file"
				accept={accept}
				capture={capture}
				disabled={disabled}
				aria-describedby={hint === null ? undefined : `${id}-hint`}
				onChange={(event) =>
				{
					const file = event.target.files?.[0];
					// Emptied so that choosing the same file again is still noticed.
					event.target.value = "";
					if (file !== undefined)
					{
						onFile(file);
					}
				}}
			/>
			{/*
				The browser writes its own button in the language of the device, so the field is
				hidden and this one, in French, opens it. A screen reader knows the field by the
				first label only.
			*/}
			<label htmlFor={id} className="choose" aria-hidden="true">
				Choisir un fichier
			</label>
			{hint !== null && <p id={`${id}-hint`}>{hint}</p>}
		</div>
	);
}
