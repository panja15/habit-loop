import { getContext, setContext } from 'svelte';

export type ToastKind = 'info' | 'success' | 'error';

export interface ToastItem {
	id: string;
	kind: ToastKind;
	message: string;
}

const TOAST_CTX_KEY = Symbol('habitloop-toast-state');

export class ToastState {
	items = $state<ToastItem[]>([]);
	private seq = 0;

	push(kind: ToastKind, message: string): string {
		this.seq += 1;
		const id = `toast-${this.seq}`;
		this.items = [...this.items, { id, kind, message }];
		return id;
	}

	dismiss(id: string): void {
		this.items = this.items.filter((item) => item.id !== id);
	}

	clear(): void {
		this.items = [];
	}
}

export function createToastState(): ToastState {
	const state = new ToastState();
	setContext(TOAST_CTX_KEY, state);
	return state;
}

export function getToastState(): ToastState {
	return getContext<ToastState>(TOAST_CTX_KEY);
}
