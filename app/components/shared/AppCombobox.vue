<template>
  <div :class="['app-combobox', `app-combobox-${size}`]">
    <div class="app-combobox-field">
      <!-- Nuxt UI's link button: no box, only the icon. -->
      <button
        v-if="page"
        type="button"
        aria-label="Back"
        class="app-combobox-back"
        @click="back"
      >
        <span
          class="app-combobox-field-icon i-lucide-arrow-left"
          aria-hidden="true"
        />
      </button>
      <span
        v-else
        :class="[
          'app-combobox-field-icon',
          loading ? 'i-lucide-loader-circle animate-spin' : 'i-lucide-search',
        ]"
        aria-hidden="true"
      />
      <!-- The ARIA combobox pattern: focus stays here, and the active option
           is named by `aria-activedescendant`. -->
      <input
        ref="input"
        :value="searchTerm"
        type="text"
        role="combobox"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        :autofocus="autofocus"
        :aria-label="label"
        aria-autocomplete="list"
        :aria-expanded="rows.length > 0"
        :aria-controls="listId"
        :aria-activedescendant="
          activeIndex >= 0 ? optionId(activeIndex) : undefined
        "
        :aria-busy="loading || undefined"
        :placeholder="page?.placeholder ?? placeholder"
        class="app-combobox-input"
        @input="onInput"
        @keydown="onKeydown"
      />
    </div>

    <div class="app-combobox-content">
      <div
        :id="listId"
        role="listbox"
        :aria-label="listLabel"
        :class="['app-combobox-list', ui?.list]"
        :hidden="!rows.length || undefined"
      >
        <div
          v-for="{ group, items } in view"
          :key="group.id"
          role="group"
          :aria-labelledby="group.label ? groupId(group.id) : undefined"
          :class="['app-combobox-group', ui?.group]"
        >
          <div
            v-if="group.label"
            :id="groupId(group.id)"
            role="presentation"
            class="app-combobox-label"
          >
            {{ group.label }}
          </div>
          <!-- A press doesn't take focus from the box, as a listbox option
               only ever shows as active. -->
          <div
            v-for="row in items"
            :id="optionId(row.index)"
            :key="row.key"
            role="option"
            :aria-selected="row.index === activeIndex"
            :data-active="row.index === activeIndex || undefined"
            :class="['app-combobox-item', ui?.item]"
            @mousedown.prevent
            @pointermove="hover(row, $event)"
            @click="select(row.item)"
          >
            <slot
              name="item-leading"
              :item="row.item"
            >
              <AppIcon
                v-if="row.item.icon"
                :name="row.item.icon"
                class="app-combobox-icon"
              />
            </slot>
            <span class="app-combobox-wrapper">
              <span
                data-label
                :class="['app-combobox-item-label', ui?.label]"
                ><template
                  v-for="(run, r) in segments(
                    row.item.label,
                    row.match?.label ?? [],
                  )"
                  :key="r"
                  ><mark v-if="run.mark">{{ run.text }}</mark
                  ><template v-else>{{ run.text }}</template></template
                ></span
              >
              <span
                v-if="row.item.description"
                class="app-combobox-description"
                ><template
                  v-for="(run, r) in segments(
                    row.item.description,
                    row.match?.description ?? [],
                  )"
                  :key="r"
                  ><mark v-if="run.mark">{{ run.text }}</mark
                  ><template v-else>{{ run.text }}</template></template
                ></span
              >
            </span>
            <span
              v-if="row.item.children?.length"
              class="app-combobox-icon i-lucide-chevron-right ms-auto"
              aria-hidden="true"
            />
            <span
              v-else-if="row.item.kbds?.length"
              class="app-combobox-kbds"
            >
              <AppKbd
                v-for="kbd in row.item.kbds"
                :key="kbd"
                :value="kbd"
                :size="size === 'xl' ? 'lg' : 'md'"
              />
            </span>
          </div>
        </div>
      </div>

      <div
        v-if="!rows.length"
        class="app-combobox-empty"
      >
        <slot
          name="empty"
          :search-term="searchTerm"
        >
          {{ searchTerm ? `No matching data for “${searchTerm}”` : 'No data' }}
        </slot>
      </div>
    </div>

    <div
      v-if="$slots.footer"
      class="app-combobox-footer"
    >
      <slot name="footer" />
    </div>
  </div>
</template>

<script setup lang="ts" generic="T extends AppComboboxItem = AppComboboxItem">
import AppKbd from '~/components/shared/AppKbd';
import {
  computed,
  nextTick,
  onMounted,
  ref,
  shallowRef,
  useId,
  useTemplateRef,
  watch,
  type Component,
} from 'vue';
import AppIcon from '~/components/shared/AppIcon';
import {
  filterGroups,
  segments,
  type ItemMatch,
} from '~/components/shared/comboboxMatch';

/**
 * The command palette's search (#307), on the ARIA combobox-with-listbox
 * pattern: a text box that filters a listbox of grouped options. Focus stays
 * in the box; the arrow keys move the active option, Enter runs it, and
 * Escape clears the box, then backs out of a page of choices, then is left
 * to the window around it, which closes. An item with `children` opens them
 * as a page of their own, as Copy's modes. Props and slots follow the parts
 * of Nuxt UI's `UCommandPalette` the app used.
 */

export interface AppComboboxItem {
  /** Tells apart options with the same label, such as search results. */
  id?: string;
  label: string;
  description?: string;
  /** A Lucide class, e.g. `i-lucide-copy`, or a component to draw. */
  icon?: string | Component;
  /** Shortcut keys to show after the label, as `AppKbd` values. */
  kbds?: string[];
  /** Choices to open as a page of their own, instead of running it. */
  children?: AppComboboxItem[];
  /** The box's placeholder on its page of choices. */
  placeholder?: string;
  onSelect?: () => void;
}

export interface AppComboboxGroup<T extends AppComboboxItem = AppComboboxItem> {
  id: string;
  label?: string;
  items: T[];
  /** Searched elsewhere already (Add Card's are Scryfall's): never filtered. */
  ignoreFilter?: boolean;
}

const props = withDefaults(
  defineProps<{
    groups: AppComboboxGroup<T>[];
    /** The box's name. */
    label: string;
    /** The listbox's name. */
    listLabel?: string;
    placeholder?: string;
    loading?: boolean;
    autofocus?: boolean;
    size?: 'md' | 'xl';
    /** Classes for the parts, as `UCommandPalette`'s `ui`. */
    ui?: { list?: string; group?: string; item?: string; label?: string };
  }>(),
  {
    listLabel: 'Results',
    placeholder: 'Type a command or search...',
    autofocus: true,
    size: 'md',
    ui: undefined,
  },
);

const emit = defineEmits<{ select: [item: T] }>();

defineSlots<{
  'item-leading'?: (props: { item: T }) => unknown;
  empty?: (props: { searchTerm: string }) => unknown;
  footer?: () => unknown;
}>();

const searchTerm = defineModel<string>('searchTerm', { default: '' });

const listId = useId();
const optionId = (index: number) => `${listId}-option-${index}`;
const groupId = (id: string) => `${listId}-group-${id}`;
const input = useTemplateRef('input');

/** The pages of choices opened, the last one showing. */
const pages = shallowRef<
  { label: string; placeholder?: string; items: AppComboboxItem[] }[]
>([]);
const page = computed(() => pages.value.at(-1));

/** What's listed: the page of choices, or the groups. */
const current = computed<AppComboboxGroup<T>[]>(() =>
  page.value
    ? [
        {
          id: `page-${pages.value.length}`,
          label: page.value.label,
          // Choices are plain items; only the top level has the slot's type.
          items: page.value.items as T[],
        },
      ]
    : props.groups,
);

interface Row {
  item: T;
  match: ItemMatch | undefined;
  /** Its place among all the options. */
  index: number;
  key: string;
}

const view = computed(() => {
  let index = 0;
  return filterGroups(current.value, searchTerm.value).map(
    ({ group, items }) => ({
      group,
      items: items.map(({ item, match }): Row => ({
        item,
        match,
        index: index++,
        key: `${group.id}\u0000${item.id ?? item.label}`,
      })),
    }),
  );
});
const rows = computed(() => view.value.flatMap((g) => g.items));

/**
 * The active option, by key, so it stays put while its list is rebuilt (a
 * result stepping to its back). Unset, or gone, it's the first: the best
 * match, which Enter runs.
 */
const activeKey = ref<string>();
const activeIndex = computed(() => {
  if (!rows.value.length) return -1;
  const at = rows.value.findIndex((r) => r.key === activeKey.value);
  return at < 0 ? 0 : at;
});

watch(activeIndex, async (index) => {
  if (index < 0) return;
  await nextTick();
  document
    .getElementById(optionId(index))
    ?.scrollIntoView?.({ block: 'nearest' });
});

function setTerm(term: string) {
  searchTerm.value = term;
  activeKey.value = undefined;
}

function onInput(e: Event) {
  setTerm((e.target as HTMLInputElement).value);
}

function move(by: number) {
  const list = rows.value;
  if (!list.length) return;
  const to = Math.min(Math.max(activeIndex.value + by, 0), list.length - 1);
  activeKey.value = list[to]!.key;
}

function hover(row: Row, e: PointerEvent) {
  if (e.pointerType !== 'touch') activeKey.value = row.key;
}

function select(item: T) {
  if (item.children?.length) {
    pages.value = [
      ...pages.value,
      {
        label: item.label,
        placeholder: item.placeholder,
        items: item.children,
      },
    ];
    setTerm('');
    input.value?.focus();
    return;
  }
  item.onSelect?.();
  emit('select', item);
}

function back() {
  if (!pages.value.length) return;
  pages.value = pages.value.slice(0, -1);
  setTerm('');
  input.value?.focus();
}

function onKeydown(e: KeyboardEvent) {
  if (e.isComposing) return;
  switch (e.key) {
    case 'ArrowDown':
      move(1);
      break;
    case 'ArrowUp':
      move(-1);
      break;
    case 'Enter': {
      const row = rows.value[activeIndex.value];
      if (!row) return;
      select(row.item);
      break;
    }
    case 'Escape':
      // Prevented, the window around it stays open (AppDialog).
      if (searchTerm.value) setTerm('');
      else if (pages.value.length) back();
      else return;
      break;
    case 'Backspace':
      if (searchTerm.value || !pages.value.length) return;
      back();
      break;
    default:
      return;
  }
  e.preventDefault();
}

// `autofocus` covers a window opening with it in; this covers the rest.
onMounted(() => {
  if (!props.autofocus) return;
  requestAnimationFrame(() => {
    const el = input.value;
    if (el?.isConnected && document.activeElement !== el)
      el.focus({ preventScroll: true });
  });
});
</script>
