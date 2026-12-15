import type { CfPlatform, CfPlatformEnv } from '$lib/server/cf-types';

export interface AdminUserInfo {
	name: string;
	email: string;
	image: string | null;
}

export interface AdminAuthState {
	authenticated: boolean;
	method: 'google' | 'token' | null;
	user: AdminUserInfo | null;
	deniedEmail: string | null;
	googleConfigured: boolean;
}

// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			adminAuth?: AdminAuthState;
		}
		// interface PageData {}
		// interface PageState {}
		interface Platform extends CfPlatform {
			env?: CfPlatformEnv;
		}
	}

	interface Window {
		hawanama?: {
			inspect: () => Promise<unknown>;
			clearSky: () => void;
			repo: string;
		};
	}
}

export {};
