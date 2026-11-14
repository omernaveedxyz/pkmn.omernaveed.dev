<script lang="ts">
	interface Props {
		percent: number;
		size?: number;
		accent?: string;
		label?: string;
	}

	let { percent, size = 96, accent = '#ef4444', label }: Props = $props();

	const clipId = $props.id();
	const circumference = 2 * Math.PI * 46;

	let clamped = $derived(Math.max(0, Math.min(100, percent)));
	let fillHeight = $derived((86 * clamped) / 100);
	let dash = $derived((circumference * clamped) / 100);
	let display = $derived(
		Number.isInteger(clamped) ? String(clamped) : clamped.toFixed(1)
	);
</script>

<div class="flex flex-col items-center gap-1.5">
	<svg
		viewBox="0 0 100 100"
		width={size}
		height={size}
		role="img"
		aria-label={`${display}% complete`}
	>
		<defs>
			<clipPath id={clipId}>
				<circle cx="50" cy="50" r="40" />
			</clipPath>
		</defs>

		<!-- Track ring -->
		<circle
			cx="50"
			cy="50"
			r="44"
			fill="none"
			stroke="currentColor"
			stroke-width="3"
			class="text-slate-200 dark:text-slate-800"
		/>

		<!-- Progress arc -->
		{#if clamped > 0}
			<circle
				cx="50"
				cy="50"
				r="46"
				fill="none"
				stroke={accent}
				stroke-width="3"
				stroke-linecap="round"
				stroke-dasharray="{dash} {circumference}"
				transform="rotate(-90 50 50)"
			/>
		{/if}

		<!-- Ball body -->
		<g clip-path="url(#{clipId})">
			<rect
				x="0"
				y="0"
				width="100"
				height="100"
				fill="currentColor"
				class="text-slate-100 dark:text-slate-800"
			/>
			{#if fillHeight > 0}
				<rect x="0" y={90 - fillHeight} width="100" height={fillHeight + 10} fill={accent} opacity="0.85" />
			{/if}
			<line
				x1="0"
				y1="50"
				x2="100"
				y2="50"
				stroke="currentColor"
				stroke-width="7"
				class="text-slate-900/70 dark:text-slate-100/80"
			/>
			<circle
				cx="50"
				cy="50"
				r="13"
				fill="white"
				stroke="currentColor"
				stroke-width="6"
				class="text-slate-900/70 dark:text-slate-100/80"
			/>
			<circle cx="50" cy="50" r="5" fill="white" stroke="#0f172a" stroke-width="2.5" opacity="0.25" />
		</g>
		<circle
			cx="50"
			cy="50"
			r="40"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			class="text-slate-900/70 dark:text-slate-100/80"
		/>
	</svg>

	<div class="text-center leading-tight">
		<p class="text-sm font-extrabold tabular-nums">{display}%</p>
		{#if label}
			<p class="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
		{/if}
	</div>
</div>
