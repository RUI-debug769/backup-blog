import { siteConfig } from "@/config";

// The server and the reader can have different default locales. A button must
// still represent the same tag when its first tap reaches the hydrated list.
export const compareFilterTags: Intl.Collator["compare"] = new Intl.Collator(
	siteConfig.lang.replaceAll("_", "-"),
).compare;
