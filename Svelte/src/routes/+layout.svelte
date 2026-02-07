<script lang="ts">
	import favicon from '$lib/assets/favicon.svg';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<meta name="color-scheme" content="light" />
</svelte:head>

{@render children()}

<style>
	:global(html) {
		color-scheme: light;
	}
	:global(html),
	:global(body) {
		margin: 0;
		min-height: 100vh;
		background-color: #ffffff;
		color: #213547;
	}
</style>
