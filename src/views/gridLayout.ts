export interface GridMetrics {
	columns: number;
	columnWidths: number[];
	columnGap: number;
	rowGap: number;
}

const ESTIMATED_CARD_HEIGHT = 220;

function splitGridTracks(value: string): string[] {
	const tracks: string[] = [];
	let depth = 0;
	let start = 0;
	for (let index = 0; index < value.length; index++) {
		const character = value[index];
		if (character === '(') depth++;
		else if (character === ')') depth--;
		else if (/\s/.test(character ?? '') && depth === 0) {
			const track = value.slice(start, index).trim();
			if (track) tracks.push(track);
			start = index + 1;
		}
	}
	const lastTrack = value.slice(start).trim();
	if (lastTrack) tracks.push(lastTrack);
	return tracks;
}

export function readGridMetrics(list: HTMLUListElement, win: Window): GridMetrics {
	const style = win.getComputedStyle(list);
	const columnGap = Number.parseFloat(style.columnGap) || 0;
	const tracks = splitGridTracks(style.gridTemplateColumns);
	const columns = Math.max(1, tracks.length);
	const widths = tracks.map(track => Number.parseFloat(track));
	const validWidths = widths.length === columns && widths.every(width => Number.isFinite(width) && width > 0);
	const fallbackWidth = Math.max(0, (list.clientWidth - columnGap * (columns - 1)) / columns);
	return {
		columns,
		columnWidths: validWidths ? widths : Array.from({ length: columns }, () => fallbackWidth),
		columnGap,
		rowGap: Number.parseFloat(style.rowGap) || 0,
	};
}

export function sameGridMetrics(left: GridMetrics | undefined, right: GridMetrics): boolean {
	return !!left && left.columns === right.columns &&
		Math.abs(left.columnGap - right.columnGap) < 0.5 &&
		Math.abs(left.rowGap - right.rowGap) < 0.5 &&
		left.columnWidths.length === right.columnWidths.length &&
		left.columnWidths.every((width, index) => Math.abs(width - (right.columnWidths[index] ?? 0)) < 0.5);
}

export function calculateRowHeights(
	count: number,
	columns: number,
	measuredHeights: Map<number, number>,
	startIndex = 0,
): number[] {
	const heights = Array.from({ length: Math.ceil(count / columns) }, () => 0);
	for (let index = 0; index < count; index++) {
		const row = Math.floor(index / columns);
		heights[row] = Math.max(heights[row] ?? 0, measuredHeights.get(startIndex + index) ?? ESTIMATED_CARD_HEIGHT);
	}
	return heights;
}

export function calculateRowOffsets(rowHeights: number[], rowGap: number): number[] {
	const offsets = [0];
	for (const [row, height] of rowHeights.entries()) {
		offsets.push((offsets[row] ?? 0) + height + (row < rowHeights.length - 1 ? rowGap : 0));
	}
	return offsets;
}

export function findRowAtOffset(offsets: number[], rowCount: number, offset: number): number {
	let low = 0;
	let high = rowCount;
	while (low < high) {
		const middle = (low + high) >>> 1;
		if ((offsets[middle + 1] ?? 0) <= offset) low = middle + 1;
		else high = middle;
	}
	return low;
}

export function getColumnStart(metrics: GridMetrics, column: number): number {
	return metrics.columnWidths.slice(0, column).reduce((sum, width) => sum + width, 0)
		+ metrics.columnGap * column;
}
