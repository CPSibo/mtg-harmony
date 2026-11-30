import { shallowRef } from 'vue';

/** What the tour (#110) needs of the app menu: to open and close it. */
export interface AppMenuHandle {
  open(): void;
  close(): void;
  isOpen(): boolean;
}

/** The app menu, while it's mounted. */
export const appMenu = shallowRef<AppMenuHandle | null>(null);
