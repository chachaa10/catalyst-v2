<script lang="ts">
	interface Props {
		large?: boolean;
		name: string;
	}

	let { large = false, name }: Props = $props();

	const initials = $derived.by(() => {
		const words = name.trim().split(/\s+/u).filter(Boolean);

		if (words.length === 0) {
			return "?";
		}

		if (words.length === 1) {
			return words[0]!.slice(0, 2).toUpperCase();
		}

		return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
	});

	const palette = [
		["var(--state-info-soft)", "var(--state-info-ink)"],
		["var(--state-success-soft)", "var(--state-success-ink)"],
		["var(--state-warning-soft)", "var(--state-warning-ink)"],
		["var(--program-bsis-soft)", "var(--program-bsis-ink)"],
		["var(--role-adviser-soft)", "var(--role-adviser-ink)"],
		["var(--program-bsba-soft)", "var(--program-bsba-ink)"]
	] as const;

	const hash = $derived(
		[...name.toLowerCase()].reduce(
			(total, character) => (total * 31 + character.charCodeAt(0)) % 9973,
			7
		)
	);

	const tone = $derived(palette[hash % palette.length]!);
	const size = $derived(large ? 54 : 44);
</script>

<span
	aria-hidden="true"
	class="grid shrink-0 place-items-center rounded-[10px] font-semibold"
	style:width={`${size}px`}
	style:height={`${size}px`}
	style:background-color={tone[0]}
	style:color={tone[1]}
	style:font-size={large ? "16px" : "13px"}
>
	{initials}
</span>
