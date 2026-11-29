type Props = {
	onFile: (file: File) => void;
};

export function FileImport({ onFile }: Props)
{
	return (
		<div className="import">
			<label htmlFor="document-file">Importer un fichier</label>
			<input
				id="document-file"
				type="file"
				accept="application/pdf,image/jpeg,image/png,image/webp"
				aria-describedby="document-file-hint"
				onChange={(event) =>
				{
					const file = event.target.files?.[0];
					if (file !== undefined)
					{
						onFile(file);
					}
				}}
			/>
			<p id="document-file-hint">
				Photo JPG, PNG, WebP ou PDF de 10 pages au plus, jusqu’à 20&nbsp;Mio. Le fichier reste sur cet appareil.
			</p>
		</div>
	);
}
