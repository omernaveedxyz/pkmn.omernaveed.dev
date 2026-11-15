<script lang="ts">
	import type { Memory } from '#lib/types';
	import { todayISO } from '#lib/data/dates';
	import { uid } from '#lib/data/ids';
	import { compressImage, deleteImages, saveImage } from '#lib/data/media';
	import { tracker } from '#lib/data/store.svelte';
	import { toast } from '#lib/ui/toast.svelte';
	import { btnPrimary, btnSecondary, input, label as labelClass } from '#lib/ui/classes';
	import Modal from './Modal.svelte';

	interface Props {
		genId: string;
		gameId: string;
		memory?: Memory;
		onclose: () => void;
	}

	let { genId, gameId, memory, onclose }: Props = $props();

	let caption = $state(memory?.caption ?? '');
	let date = $state(memory?.date ?? todayISO());
	let files = $state<File[]>([]);
	let busy = $state(false);

	function chooseFiles(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		files = Array.from(target.files ?? []);
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (memory) {
			tracker.updateMemory(genId, gameId, memory.id, { caption: caption.trim(), date });
			onclose();
			return;
		}
		if (files.length === 0) {
			toast.push('Choose at least one image.', 'error');
			return;
		}

		busy = true;
		const saved: string[] = [];
		let volatileCount = 0;
		try {
			const additions: Memory[] = [];
			for (const file of files) {
				const id = uid();
				const image = await compressImage(file);
				const storage = await saveImage(id, image.blob);
				if (storage === 'volatile') volatileCount += 1;
				saved.push(id);
				additions.push({
					id,
					caption: caption.trim(),
					date,
					createdAt: new Date().toISOString(),
					mimeType: image.mimeType,
					width: image.width || undefined,
					height: image.height || undefined,
					sizeBytes: image.blob.size
				});
			}
			tracker.addMemories(genId, gameId, additions);
			if (volatileCount > 0) {
				toast.push(
					'Memory added, but this browser blocked permanent image storage (private browsing does this). The image will disappear when you close this window.',
					'info',
					12000
				);
			} else {
				toast.push(additions.length === 1 ? 'Memory added.' : `${additions.length} memories added.`);
			}
			onclose();
		} catch {
			await deleteImages(saved);
			toast.push('Could not save the image(s). Try smaller files.', 'error');
		} finally {
			busy = false;
		}
	}
</script>

<Modal
	open={true}
	title={memory ? 'Edit memory' : 'Add memory'}
	{onclose}
	width="max-w-lg"
>
	<form id="memory-form" class="space-y-4" onsubmit={submit}>
		{#if !memory}
			<div>
				<label class={labelClass} for="memory-images">Images</label>
				<input
					id="memory-images"
					type="file"
					accept="image/*"
					multiple
					class="{input} mt-1 cursor-pointer file:mr-3 file:rounded-md file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white dark:file:bg-white dark:file:text-slate-900"
					onchange={chooseFiles}
				/>
				<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
					{files.length === 0
						? 'Pick one or more screenshots or photos. Large images are resized to 1600px.'
						: `${files.length} image${files.length === 1 ? '' : 's'} selected.`}
				</p>
			</div>
		{/if}
		<div>
			<label class={labelClass} for="memory-date">Date</label>
			<input id="memory-date" type="date" class="{input} mt-1" bind:value={date} />
		</div>
		<div>
			<label class={labelClass} for="memory-caption">Caption (optional)</label>
			<input
				id="memory-caption"
				class="{input} mt-1"
				bind:value={caption}
				placeholder="e.g. Elite Four team, diploma, 151st Pokémon…"
			/>
		</div>
		<p class="text-xs text-slate-500 dark:text-slate-400">
			Images are stored only in this browser and are included in exported backups.
		</p>
	</form>
	{#snippet footer()}
		<button type="button" class={btnSecondary} onclick={onclose} disabled={busy}>Cancel</button>
		<button type="submit" form="memory-form" class={btnPrimary} disabled={busy}>
			{busy
				? 'Saving…'
				: memory
					? 'Save changes'
					: files.length > 1
						? `Add ${files.length} memories`
						: 'Add memory'}
		</button>
	{/snippet}
</Modal>
