export type NewRequestType =
	| "concern"
	| "correction"
	| "placement"
	| "privacy";

export type RequestActionIntent =
	| "correction"
	| "concern"
	| "placement"
	| "withdraw";

export interface RequestActionData {
	error?: string;
	fieldErrors?: Record<string, string>;
	intent?: string;
	values?: Record<string, string | boolean>;
}
