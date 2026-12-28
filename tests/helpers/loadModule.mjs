import { build } from 'esbuild';

export async function loadModule(entry, obsidian = 'export const getFrontMatterInfo = () => ({ contentStart: 0 });') {
	const result = await build({
		entryPoints: [entry],
		platform: 'node',
		format: 'esm',
		bundle: true,
		write: false,
		plugins: [{
			name: 'obsidian-stub',
			setup(api) {
				api.onResolve({ filter: /^obsidian$/ }, () => ({ path: 'obsidian', namespace: 'stub' }));
				api.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
					contents: obsidian,
				}));
			},
		}],
	});
	const source = Buffer.from(result.outputFiles[0].contents).toString('base64');
	// eslint-disable-next-line no-unsanitized/method -- Only local test entry points are bundled.
	return import('data:text/javascript;base64,' + source);
}
