type Click = { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean };

/**
 * A click the page handles itself, without loading the address again: the main button, no
 * key held. With a key, the browser opens the link in a new tab or window, as it should.
 */
export function isPlainClick(event: Click): boolean
{
	return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
