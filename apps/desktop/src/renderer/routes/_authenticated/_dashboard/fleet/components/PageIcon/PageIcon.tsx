/** A page's emoji, the size of a tab's icon. Its name is beside it, so nothing reads it out. */
export function PageIcon({ icon }: { icon: string }) {
	return (
		<span
			aria-hidden
			data-page-icon=""
			className="flex size-3.5 shrink-0 items-center justify-center text-[11px] leading-none"
		>
			{icon}
		</span>
	);
}
