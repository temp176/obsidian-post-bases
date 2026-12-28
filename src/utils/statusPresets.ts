export const statusColors = {
	default: 'Default', red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green',
	cyan: 'Cyan', blue: 'Blue', purple: 'Purple', pink: 'Pink', gray: 'Gray',
};

export interface StatusChoice {
	value: string;
	color: string;
}

export interface StatusPreset {
	id: string;
	name: string;
	statuses: StatusChoice[];
}

export function validColor(value: unknown): value is string {
	return typeof value === 'string' && Object.prototype.hasOwnProperty.call(statusColors, value);
}

function record(value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === 'object' && !Array.isArray(value);
}

function validId(id: unknown): id is string {
	return typeof id === 'string' && !!id.trim() && !['none', 'custom', '__proto__'].includes(id);
}

export function sameStatuses(original: StatusPreset, draft: StatusPreset): boolean {
	return original.statuses.length === draft.statuses.length &&
		original.statuses.every(({ value, color }, i) =>
			value === draft.statuses[i]?.value.trim() && color === draft.statuses[i]?.color);
}

export function presetError(preset: StatusPreset, others: readonly StatusPreset[]): string {
	const name = preset.name.trim();
	if (!name) return 'Enter a preset name.';
	if (others.some(p => p.id !== preset.id && p.name.toLowerCase() === name.toLowerCase())) return 'Preset name already in use.';
	if (!preset.statuses.length) return 'Add at least one status.';
	const seen = new Set<string>();
	for (const item of preset.statuses) {
		const value = item.value.trim();
		if (!value) return 'Enter a value for every status.';
		if (seen.has(value)) return 'Each status must have a unique value.';
		if (!validColor(item.color)) return 'Choose a valid color.';
		seen.add(value);
	}
	return '';
}

// Recover usable rows from stored data. Interactive edits use stricter validation.
function readStatuses(rows: unknown[]): StatusChoice[] {
	const statuses: StatusChoice[] = [];
	const seen = new Set<string>();
	for (const row of rows) {
		if (!record(row) || typeof row.value !== 'string') continue;
		const value = row.value.trim();
		if (!value || seen.has(value)) continue;
		seen.add(value);
		statuses.push({ value, color: validColor(row.color) ? row.color : 'default' });
	}
	return statuses;
}

export function readPresets(raw: unknown): StatusPreset[] {
	if (!Array.isArray(raw)) return [];
	const presets: StatusPreset[] = [];
	const ids = new Set<string>();
	const names = new Set<string>();
	for (const item of raw) {
		if (!record(item) || !validId(item.id) || typeof item.name !== 'string' || !Array.isArray(item.statuses)) continue;
		const name = item.name.trim();
		const key = name.toLowerCase();
		if (!name || ids.has(item.id) || names.has(key)) continue;
		const statuses = readStatuses(item.statuses);
		if (!statuses.length) continue;
		ids.add(item.id);
		names.add(key);
		presets.push({ id: item.id, name, statuses });
	}
	return presets;
}

// Serialize changes to the shared plugin data and publish only after saveData succeeds.
export class PresetStore {
	private data: Record<string, unknown>;
	private busy = false;
	presets: readonly StatusPreset[];

	constructor(raw: unknown, private write: (data: Record<string, unknown>) => Promise<void>) {
		this.data = record(raw) ? raw : {};
		this.presets = readPresets(this.data.statusPresets);
	}

	async update(patch: Record<string, unknown>): Promise<void> {
		if (this.busy) throw new Error('Save in progress');
		this.busy = true;
		try {
			const next = { ...this.data, ...patch };
			await this.write(next);
			this.data = next;
		} finally {
			this.busy = false;
		}
	}

	async change(original: StatusPreset | undefined, draft?: StatusPreset): Promise<void> {
		const next = [...this.presets];
		const index = original ? next.indexOf(original) : next.length;
		if (index < 0) throw new Error('Preset changed');
		if (draft) {
			const idConflict = original ? draft.id !== original.id : next.some(p => p.id === draft.id);
			if (!validId(draft.id) || idConflict || presetError(draft, next)) throw new Error('Invalid preset');
			next[index] = {
				id: draft.id, name: draft.name.trim(),
				statuses: draft.statuses.map(s => ({ value: s.value.trim(), color: s.color })),
			};
		} else if (original) next.splice(index, 1);
		else return;
		await this.update({ statusPresets: next });
		this.presets = next;
	}
}
