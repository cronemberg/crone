<script lang="ts">
	import { page } from '$app/stores';
	import { type Content, isFilled } from '@prismicio/client';
	import NavBarLink from './NavBarLink.svelte';
	import Button from './Button.svelte';
	import LanguageSwitcher from './LanguageSwitcher.svelte';

	import IconMenu from '~icons/ic/baseline-menu';
	import IconClose from '~icons/ic/baseline-close';

	export let settings: Content.SetttingsDocument;

	let open = false;

	$: isPortfolioExperience = ['/', '/video-producer', '/customer-success'].includes(
		$page.url.pathname
	);

	function onLinkClick() {
		open = false;
	}
</script>

{#if isPortfolioExperience}
	<header class="portfolio-header absolute z-50">
		<nav aria-label="Portfolio navigation">
			<div class="flex items-center justify-end gap-3 rounded-xl bg-slate-50 px-4 py-2">
				<LanguageSwitcher />
				{#if isFilled.link(settings.data.cta_link)}
					<Button linkField={settings.data.cta_link} label={settings.data.cta_label} class="ml-1" />
				{/if}
			</div>
		</nav>
	</header>
{:else}
	<header class="top-0 relative z-50 mx-auto max-w-7xl md:sticky md:top-4">
		<nav>
			<div
				class="flex flex-col justify-between rounded-b-lg bg-slate-50 px-4 py-2 md:m4 md:flex-row md:items-center md:rounded-xl"
			>
				<div class="flex items-center justify-between">
					<a
						href="/"
						aria-label="Homepage"
						class="text-xl font-extrabold tracking-tighter text-slate-900">{settings.data.name}</a
					>
					<button
						aria-expanded={open}
						aria-label="Open Menu"
						class="block p-2 text-2xl text-slate-800 md:hidden"
						on:click={() => (open = true)}
					>
						<IconMenu />
					</button>
				</div>

				<ul
					class={`fixed inset-0 z-50 flex flex-col items-end gap-4 bg-slate-50 pr-4 pt-14 transition-transform duration-300 ease-in-out md:hidden ${open ? 'translate-x-0' : 'translate-x-[100%]'}`}
				>
					<li>
						<button
							aria-expanded={open}
							aria-label="Close Menu"
							class="fixed right-4 top-3 block p-2 text-2xl text-slate-800 md:hidden"
							on:click={() => (open = false)}
						>
							<IconClose />
						</button>
					</li>
					{#each settings.data.nav_item as { label, link }}
						<li class="first:mt-8">
							<NavBarLink field={link} {label} {onLinkClick} type="mobile" />
						</li>
					{/each}

					<li class="mt-4 border-t border-slate-200 pt-4">
						<LanguageSwitcher />
					</li>

					{#if isFilled.link(settings.data.cta_link)}
						<li>
							<Button linkField={settings.data.cta_link} label={settings.data.cta_label} />
						</li>
					{/if}
				</ul>

				<ul class="relative z-50 hidden flex-row items-center gap-1 bg-transparent py-0 md:flex">
					{#each settings.data.nav_item as { label, link }}
						<li>
							<NavBarLink field={link} {label} {onLinkClick} type="desktop" />
						</li>
					{/each}

					<li class="mx-2 h-6 w-[1px] bg-slate-300" aria-hidden="true"></li>
					<li>
						<LanguageSwitcher />
					</li>

					{#if isFilled.link(settings.data.cta_link)}
						<li>
							<Button
								linkField={settings.data.cta_link}
								label={settings.data.cta_label}
								class="ml-3"
							/>
						</li>
					{/if}
				</ul>
			</div>
		</nav>
	</header>
{/if}

<style>
	.portfolio-header {
		top: 2.5rem;
		right: max(1rem, calc((100vw - 80rem) / 2));
	}

	@media (max-width: 640px) {
		.portfolio-header {
			position: relative;
			top: auto;
			right: auto;
			width: 100%;
			padding: 0.5rem;
		}

		.portfolio-header nav > div {
			width: fit-content;
			max-width: 100%;
			justify-content: center;
			flex-wrap: nowrap;
			margin: 0 auto;
		}
	}
</style>
