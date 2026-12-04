/** The answer before anything is typed. */
export function Waiting()
{
	return (
		<p className="verdict-line">
			Commencez la saisie
			<span>Le résultat se met à jour pendant la saisie.</span>
		</p>
	);
}

/** Values that cannot be read are left out of the answer, and the answer says so. */
export function Unreadable({ count }: { count: number })
{
	if (count === 0)
	{
		return null;
	}

	return (
		<p className="error">
			{count === 1
				? "Une valeur illisible n’est pas prise en compte : corrigez le champ signalé."
				: `${count} valeurs illisibles ne sont pas prises en compte : corrigez les champs signalés.`}
		</p>
	);
}
