/**
 * Draws the pictures for the example template's memories at load time, so the
 * site ships no photos or game screenshots.
 */
import type { AppData } from '../types';
import { saveImage } from './media';

export type ExampleArt = 'ball' | 'badge' | 'trophy' | 'star' | 'wave' | 'egg';

const WIDTH = 160;
const HEIGHT = 144;

const SKIES: Record<ExampleArt, string> = {
	ball: '#bfdbfe',
	badge: '#fde68a',
	trophy: '#c7d2fe',
	star: '#1e293b',
	wave: '#bae6fd',
	egg: '#fbcfe8'
};

function polygon(context: CanvasRenderingContext2D, points: number, outer: number, inner: number) {
	context.beginPath();
	for (let index = 0; index < points * 2; index += 1) {
		const angle = (Math.PI * index) / points - Math.PI / 2;
		const radius = index % 2 === 0 ? outer : inner;
		context.lineTo(80 + Math.cos(angle) * radius, 60 + Math.sin(angle) * radius);
	}
	context.closePath();
	context.fill();
	context.stroke();
}

function circle(context: CanvasRenderingContext2D, radius: number, from = 0, to = Math.PI * 2) {
	context.beginPath();
	context.arc(80, 60, radius, from, to);
	context.fill();
	context.stroke();
}

const DRAW: Record<ExampleArt, (context: CanvasRenderingContext2D) => void> = {
	ball(context) {
		context.fillStyle = '#f8fafc';
		circle(context, 34);
		context.fillStyle = '#ef4444';
		circle(context, 34, Math.PI, Math.PI * 2);
		context.fillStyle = '#f8fafc';
		circle(context, 9);
	},
	badge(context) {
		context.fillStyle = '#94a3b8';
		polygon(context, 8, 38, 30);
		context.fillStyle = '#f59e0b';
		circle(context, 16);
	},
	trophy(context) {
		context.fillStyle = '#facc15';
		context.beginPath();
		context.moveTo(52, 28);
		context.lineTo(108, 28);
		context.lineTo(94, 66);
		context.lineTo(66, 66);
		context.closePath();
		context.fill();
		context.stroke();
		context.fillRect(74, 66, 12, 18);
		context.fillRect(60, 84, 40, 12);
		context.strokeRect(60, 84, 40, 12);
	},
	star(context) {
		context.fillStyle = '#fde047';
		polygon(context, 5, 40, 17);
	},
	wave(context) {
		context.fillStyle = '#3b82f6';
		for (const x of [20, 60, 100, 140]) {
			context.beginPath();
			context.arc(x, 88, 22, Math.PI, Math.PI * 2);
			context.fill();
			context.stroke();
		}
		context.fillStyle = '#facc15';
		polygon(context, 4, 22, 8);
	},
	egg(context) {
		context.fillStyle = '#fef9c3';
		context.beginPath();
		context.ellipse(80, 60, 28, 36, 0, 0, Math.PI * 2);
		context.fill();
		context.stroke();
		context.fillStyle = '#ef4444';
		context.fillRect(66, 44, 10, 10);
		context.fillStyle = '#3b82f6';
		context.fillRect(86, 68, 10, 10);
	}
};

function render(art: ExampleArt): Promise<Blob | null> {
	const canvas = document.createElement('canvas');
	canvas.width = WIDTH;
	canvas.height = HEIGHT;
	const context = canvas.getContext('2d');
	if (!context) return Promise.resolve(null);

	context.fillStyle = SKIES[art];
	context.fillRect(0, 0, WIDTH, HEIGHT);
	context.fillStyle = '#4ade80';
	context.fillRect(0, 94, WIDTH, HEIGHT - 94);
	context.strokeStyle = '#0f172a';
	context.lineWidth = 3;
	DRAW[art](context);

	return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9));
}

/**
 * Stores a picture for every memory in the template and records its details.
 * A memory whose picture cannot be drawn is left out rather than shown broken.
 */
export async function addExampleImages(
	data: AppData,
	art: Map<string, ExampleArt>
): Promise<void> {
	for (const game of data.generations.flatMap((generation) => generation.games)) {
		const kept = [];
		for (const memory of game.memories) {
			const kind = art.get(memory.id);
			const blob = kind ? await render(kind) : null;
			if (!blob) continue;
			await saveImage(memory.id, blob);
			// Browsers without WebP encoding hand back a PNG instead.
			kept.push({
				...memory,
				mimeType: blob.type,
				width: WIDTH,
				height: HEIGHT,
				sizeBytes: blob.size
			});
		}
		game.memories = kept;
	}
}
