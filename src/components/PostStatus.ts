import type { StatusAppearance } from '../views/viewOptions';
import { Notice, setIcon } from 'obsidian';
import { EditError, type StatusTarget } from '../utils/propertyEditing';

export const NO_STATUS = 'No Status';

export interface StatusEditor {
	target: StatusTarget;
	save: (value: string | undefined) => Promise<void>;
}

export function applyStatusColor(pill: HTMLElement, value: string, appearance: StatusAppearance): void {
	const color = appearance.colors.get(value);
	if (color) {
		pill.dataset.statusColor = color;
		pill.dataset.statusStyle = appearance.style;
	} else {
		delete pill.dataset.statusColor;
		delete pill.dataset.statusStyle;
	}
}

export function renderStatus(footer: HTMLElement, { target, save }: StatusEditor, appearance: StatusAppearance): void {
	const { options, path } = target;
	const row = footer.createEl('label', { cls: 'post-bases-status post-bases-status-row' });

	if (!options.length) {
		row.createSpan({ cls: 'post-bases-status-pill', text: target.initial?.trim() || NO_STATUS });
		row.createSpan({ text: 'Add status options in view settings.' });
		return;
	}
	// The visible label sizes the control to the current value, even on older mobile browsers.
	const pill = row.createSpan({ cls: 'post-bases-status-pill has-status-editor' });
	const caption = pill.createSpan({ cls: 'post-bases-status-value', attr: { 'aria-hidden': 'true' } });
	const arrow = pill.createSpan({ attr: { 'aria-hidden': 'true' } });
	setIcon(arrow, 'chevron-down');
	const select = pill.createEl('select', {
		cls: 'dropdown post-bases-status-select',
		attr: { 'data-note-path': path, 'aria-label': `Status for ${path}` },
	});
	const initial = target.initial ?? '';
	if (initial && !options.includes(initial)) {
		select.createEl('option', { text: initial, attr: { value: initial, disabled: '' } });
	}
	for (const option of options) select.createEl('option', { text: option, attr: { value: option } });
	select.createEl('option', { text: NO_STATUS, attr: { value: '' } });
	select.value = initial;
	function display(value: string) {
		caption.setText(value || NO_STATUS);
		applyStatusColor(pill, value, appearance);
	}
	display(initial.trim());

	let saving = false;
	select.addEventListener('change', () => {
		const value = select.value;
		select.value = target.initial ?? '';
		if (saving || value === select.value) return;
		saving = true;
		select.setAttribute('aria-busy', 'true');
		void save(value || undefined).then(() => {
			// A second selection may precede the next Bases refresh.
			target.initial = value || undefined;
			select.value = value;
			display(value);
		}).catch(error => {
			new Notice(error instanceof EditError ? error.message : 'Could not save the status.');
		}).finally(() => {
			saving = false;
			select.removeAttribute('aria-busy');
		});
	});
}
