import { getSiteSettings } from '#lib/server/public-api.ts';
import type { LayoutServerLoad } from './$types';

/** The admin's site switches, for the chrome (the footer's "ask a question" link) and the pages under it. */
export const load: LayoutServerLoad = async () => {
	const { askQuestion } = await getSiteSettings();
	return { askQuestion };
};
