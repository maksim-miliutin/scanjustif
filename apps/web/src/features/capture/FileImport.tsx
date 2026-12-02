type Props = {
	onFile: (file: File) => void;
	/** Defaults suit a receipt. Two screens can be on the page, so each needs its own id. */
	id?: string;
	label?: string;
	accept?: string;
	hint?: string;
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
		disabled = false,
	} = props;

	return (
		<div className="import">
			<label htmlFor={id}>{label}</label>
			<input
				id={id}
				type="file"
				accept={accept}
				disabled={disabled}
				aria-describedby={`${id}-hint`}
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
			<p id={`${id}-hint`}>{hint}</p>
		</div>
	);
}
