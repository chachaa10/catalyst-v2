import { getContext, setContext } from "svelte";

import { IsMobile } from "#lib/hooks/is-mobile.svelte.js";

import { SIDEBAR_KEYBOARD_SHORTCUT } from "./constants.js";

type Getter<T> = () => T;

export interface SidebarStateProps {
  open: Getter<boolean>;

  setOpen: (open: boolean) => void;
}

class SidebarState {
  readonly props: SidebarStateProps;
  open = $derived.by(() => this.props.open());
  openMobile = $state(false);
  setOpen: SidebarStateProps["setOpen"];
  readonly #isMobile: IsMobile;
  state = $derived.by(() => (this.open ? "expanded" : "collapsed"));

  constructor(props: SidebarStateProps) {
    this.setOpen = props.setOpen;
    this.#isMobile = new IsMobile();
    this.props = props;
  }

  get isMobile() {
    return this.#isMobile.current;
  }

  handleShortcutKeydown = (e: KeyboardEvent) => {
    if (e.key === SIDEBAR_KEYBOARD_SHORTCUT && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      this.toggle();
    }
  };

  setOpenMobile = (value: boolean) => {
    this.openMobile = value;
  };

  toggle = () => {
    if (this.#isMobile.current) {
      this.openMobile = !this.openMobile;

      return;
    }

    this.setOpen(!this.open);
  };
}

const SYMBOL_KEY = "scn-sidebar";

export const setSidebar = (props: SidebarStateProps) =>
  setContext(Symbol.for(SYMBOL_KEY), new SidebarState(props));

export const useSidebar = () =>
  getContext<SidebarState>(Symbol.for(SYMBOL_KEY));
