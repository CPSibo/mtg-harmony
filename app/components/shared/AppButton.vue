<template>
  <component
    :is="to ? 'a' : 'button'"
    v-bind="element"
    :class="classes"
  >
    <slot name="leading">
      <AppIcon
        v-if="leading"
        :name="leading"
        :class="[iconSize, 'shrink-0', loading && 'animate-spin']"
      />
    </slot>
    <slot>
      <span
        v-if="label != null"
        class="truncate"
        >{{ label }}</span
      >
    </slot>
    <slot name="trailing">
      <AppIcon
        v-if="trailingIcon"
        :name="trailingIcon"
        :class="[iconSize, 'shrink-0', block && 'ms-auto']"
      />
    </slot>
  </component>
</template>

<script setup lang="ts">
import { computed, useSlots, type Component } from 'vue';
import AppIcon from '~/components/shared/AppIcon';

/**
 * The app's button (#304): one `<button>`, where a `UButton` was about five
 * component instances. Its classes are what `UButton` rendered for the same
 * props in Nuxt UI 4, less the light theme. With `to` it's a link that opens
 * in a new tab. Other attributes land on the button.
 */

export type ButtonColor =
  | 'primary'
  | 'secondary'
  | 'success'
  | 'info'
  | 'warning'
  | 'error'
  | 'neutral';
export type ButtonVariant = 'solid' | 'outline' | 'soft' | 'subtle' | 'ghost';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const props = withDefaults(
  defineProps<{
    label?: string;
    /** A Lucide class, e.g. `i-lucide-copy`, or a component to draw. */
    icon?: string | Component;
    trailingIcon?: string | Component;
    color?: ButtonColor;
    variant?: ButtonVariant;
    size?: ButtonSize;
    /** Spins in place of the icon, and disables the button. */
    loading?: boolean;
    disabled?: boolean;
    /** Fills its width, with the content centered. */
    block?: boolean;
    /** A pill, or a circle with only an icon. */
    round?: boolean;
    /** An external URL: renders a link that opens in a new tab. */
    to?: string;
    type?: 'button' | 'submit' | 'reset';
  }>(),
  {
    label: undefined,
    icon: undefined,
    trailingIcon: undefined,
    color: 'primary',
    variant: 'solid',
    size: 'md',
    to: undefined,
    type: 'button',
  },
);

const slots = useSlots();

const BASE =
  'font-medium inline-flex items-center transition-colors focus-visible:outline-3 disabled:cursor-not-allowed aria-disabled:cursor-not-allowed disabled:opacity-75 aria-disabled:opacity-75';

/** Padding, text and gap; and the padding of an icon-only button. */
const SIZE: Record<ButtonSize, [string, string, string]> = {
  xs: ['px-2 py-1 text-xs gap-1', 'p-1 text-xs gap-1', 'size-4'],
  sm: ['px-2.5 py-1.5 text-xs gap-1.5', 'p-1.5 text-xs gap-1.5', 'size-4'],
  md: ['px-2.5 py-1.5 text-sm gap-1.5', 'p-1.5 text-sm gap-1.5', 'size-5'],
  lg: ['px-3 py-2 text-sm gap-2', 'p-2 text-sm gap-2', 'size-5'],
  xl: ['px-3 py-2 text-base gap-2', 'p-2 text-base gap-2', 'size-6'],
};

/**
 * Each color sets `--btn`, and the variants paint with it. Spelled out in
 * full so Tailwind finds the classes.
 */
const COLOR: Record<Exclude<ButtonColor, 'neutral'>, string> = {
  primary: '[--btn:var(--ui-primary)]',
  secondary: '[--btn:var(--ui-secondary)]',
  success: '[--btn:var(--ui-success)]',
  info: '[--btn:var(--ui-info)]',
  warning: '[--btn:var(--ui-warning)]',
  error: '[--btn:var(--ui-error)]',
};

const VARIANT: Record<ButtonVariant, string> = {
  solid:
    'text-inverted bg-(--btn) hover:bg-(--btn)/75 active:bg-(--btn)/75 disabled:bg-(--btn) aria-disabled:bg-(--btn) outline-(--btn)/25',
  outline:
    'ring ring-inset ring-(--btn)/50 text-(--btn) hover:bg-(--btn)/10 active:bg-(--btn)/10 disabled:bg-transparent aria-disabled:bg-transparent outline-(--btn)/25 focus-visible:ring-(--btn)',
  soft: 'text-(--btn) bg-(--btn)/10 hover:bg-(--btn)/15 active:bg-(--btn)/15 disabled:bg-(--btn)/10 aria-disabled:bg-(--btn)/10 outline-(--btn)/25',
  subtle:
    'ring ring-inset ring-(--btn)/25 text-(--btn) bg-(--btn)/10 hover:bg-(--btn)/15 active:bg-(--btn)/15 disabled:bg-(--btn)/10 aria-disabled:bg-(--btn)/10 outline-(--btn)/25 focus-visible:ring-(--btn)',
  ghost:
    'text-(--btn) hover:bg-(--btn)/10 active:bg-(--btn)/10 disabled:bg-transparent aria-disabled:bg-transparent outline-(--btn)/25',
};

/** Neutral uses the theme's grays rather than one color. */
const NEUTRAL: Record<ButtonVariant, string> = {
  solid:
    'text-inverted bg-inverted hover:bg-inverted/90 active:bg-inverted/90 disabled:bg-inverted aria-disabled:bg-inverted outline-inverted/25',
  outline:
    'ring ring-inset ring-accented text-default bg-default hover:bg-elevated active:bg-elevated disabled:bg-default aria-disabled:bg-default outline-inverted/25 focus-visible:ring-inverted',
  soft: 'text-default bg-elevated hover:bg-accented/75 active:bg-accented/75 disabled:bg-elevated aria-disabled:bg-elevated outline-inverted/25',
  subtle:
    'ring ring-inset ring-accented text-default bg-elevated hover:bg-accented/75 active:bg-accented/75 disabled:bg-elevated aria-disabled:bg-elevated outline-inverted/25 focus-visible:ring-inverted',
  ghost:
    'text-default hover:bg-elevated active:bg-elevated hover:disabled:bg-transparent hover:aria-disabled:bg-transparent outline-inverted/25',
};

const square = computed(() => !slots.default && props.label == null);

const classes = computed(() => [
  BASE,
  props.round ? 'rounded-full' : 'rounded-md',
  props.block && 'w-full justify-center',
  SIZE[props.size][square.value ? 1 : 0],
  props.color === 'neutral'
    ? NEUTRAL[props.variant]
    : `${COLOR[props.color]} ${VARIANT[props.variant]}`,
]);

const iconSize = computed(() => SIZE[props.size][2]);

/** The link's or the button's own attributes. */
const element = computed(() =>
  props.to
    ? {
        href: props.disabled ? undefined : props.to,
        'aria-disabled': props.disabled ? 'true' : undefined,
        target: '_blank',
        rel: 'noopener noreferrer',
      }
    : { type: props.type, disabled: props.disabled || props.loading },
);

const leading = computed(() =>
  props.loading ? 'i-lucide-loader-circle' : props.icon,
);
</script>
