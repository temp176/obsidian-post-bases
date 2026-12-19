import { loadExternalImage, type DownloadedImage, type ImageBudget } from '../utils/externalImages';

interface ImageRequest {
	url: URL;
	signal: AbortSignal;
	budget: ImageBudget;
	automatic: boolean;
	kind: 'avatar' | 'attachment';
	show: (label: string, icon: string, disabled?: boolean) => void;
	display: (item: DownloadedImage, onError: () => void) => void;
}

// The caller schedules automatic loads when the card becomes visible.
export function bindImageRequest(button: HTMLButtonElement, request: ImageRequest): () => void {
	const { url, signal, budget, automatic, kind, show, display } = request;
	const avatar = kind === 'avatar';
	function failed() {
		if (signal.aborted || !button.isConnected) return;
		button.removeAttribute('aria-busy');
		if (budget.remaining) {
			show(avatar ? 'Retry avatar' : 'Retry', 'refresh-cw');
			budget.exhausted.add(failed);
		} else {
			show(avatar ? 'External image download limit reached' : 'Limit reached', 'alert-circle', true);
		}
	}

	function load() {
		if (signal.aborted || !button.isConnected || button.hasAttribute('aria-busy')) return;
		budget.exhausted.delete(failed);
		if (!budget.remaining) return failed();
		button.setAttribute('aria-busy', 'true');
		show(avatar ? 'Loading avatar…' : 'Loading…', 'loader-circle', true);
		void loadExternalImage(button.win, url, signal, budget).then(item => {
			if (signal.aborted || !button.isConnected) return;
			if (!item) return failed();
			display(item, () => {
				item.release();
				failed();
			});
		});
	}

	button.addEventListener('click', () => {
		if (button.getAttribute('aria-disabled') !== 'true') load();
	});
	if (!budget.remaining) failed();
	else {
		budget.exhausted.add(failed);
		if (automatic) show(avatar ? 'Waiting to load avatar' : 'Waiting…', 'image-down', true);
		else show(avatar ? 'Load avatar once' : 'Load external image', 'image-down');
	}
	return load;
}
