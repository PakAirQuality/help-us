<script lang="ts">
	import { onMount } from 'svelte';

	let { trigger = 0 }: { trigger: number } = $props();
	let canvasEl = $state<HTMLCanvasElement | null>(null);
	let rafId = 0;

	interface Particle {
		x: number;
		y: number;
		vx: number;
		vy: number;
		size: number;
		rot: number;
		vrot: number;
		color: string;
		alpha: number;
	}

	const COLORS = ['#00e400', '#98c379', '#61afef', '#38bdf8', '#a7f3d0', '#e5c07b'];

	function launchBurst() {
		const canvas = canvasEl;
		if (!canvas) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		if (rafId) cancelAnimationFrame(rafId);
		const dpr = window.devicePixelRatio || 1;
		const w = window.innerWidth;
		const h = window.innerHeight;
		canvas.width = w * dpr;
		canvas.height = h * dpr;
		canvas.style.width = `${w}px`;
		canvas.style.height = `${h}px`;
		ctx.scale(dpr, dpr);

		const particles: Particle[] = Array.from({ length: 84 }, (_, i) => {
			const fromLeft = i % 2 === 0;
			return {
				x: fromLeft ? w * 0.18 + Math.random() * w * 0.25 : w * 0.55 + Math.random() * w * 0.25,
				y: 52 + Math.random() * 60,
				vx: (Math.random() - 0.32) * 8.5,
				vy: -2.5 - Math.random() * 5.5,
				size: 4 + Math.random() * 5,
				rot: Math.random() * Math.PI * 2,
				vrot: (Math.random() - 0.5) * 0.22,
				color: COLORS[i % COLORS.length],
				alpha: 1
			};
		});

		const start = performance.now();
		function frame(now: number) {
			if (!ctx || !canvas) return;
			const elapsed = now - start;
			ctx.clearRect(0, 0, w, h);

			let alive = false;
			for (const p of particles) {
				p.x += p.vx;
				p.y += p.vy;
				p.vy += 0.17; // gentle gravity
				p.vx *= 0.992;
				p.rot += p.vrot;
				if (elapsed > 1500) {
					p.alpha = Math.max(0, 1 - (elapsed - 1500) / 1100);
				}
				if (p.alpha > 0.01 && p.y < h + 24) {
					alive = true;
					ctx.save();
					ctx.globalAlpha = p.alpha;
					ctx.translate(p.x, p.y);
					ctx.rotate(p.rot);
					ctx.fillStyle = p.color;
					ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
					ctx.restore();
				}
			}

			if (alive && elapsed < 2700) {
				rafId = requestAnimationFrame(frame);
			} else {
				rafId = 0;
				ctx.clearRect(0, 0, w, h);
			}
		}

		rafId = requestAnimationFrame(frame);
	}

	let lastTrigger = 0;
	$effect(() => {
		if (trigger > 0 && trigger !== lastTrigger) {
			lastTrigger = trigger;
			launchBurst();
		}
	});

	onMount(() => {
		if (trigger > 0) launchBurst();
		return () => {
			if (rafId) cancelAnimationFrame(rafId);
		};
	});
</script>

<canvas
	bind:this={canvasEl}
	aria-hidden="true"
	class="pointer-events-none fixed inset-0 z-50"
></canvas>
