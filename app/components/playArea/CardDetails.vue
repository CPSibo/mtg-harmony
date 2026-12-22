<template>
  <AppDialog
    v-if="!!card"
    v-model:open="open"
    :ui="{
      content: [
        // On small screens the window fills the screen, the image sits above
        // the buttons, full width, and the whole window scrolls (#176).
        'flex flex-col gap-3 p-6 max-md:overflow-y-auto md:flex-row',
        // Wide enough for the image to be bigger than on the board (#176).
        // A sideways card fills what the buttons leave; a portrait one sets
        // its own width, and the window fits it.
        showImage && landscape && 'md:max-w-4xl',
        // w-max, not w-auto: centered with left: 50%, auto would cap it at 50vw.
        showImage && !landscape && 'md:w-max md:max-w-[calc(100vw-2rem)]',
        // Text-only cards otherwise get squeezed by the buttons.
        !showImage && 'md:max-w-2xl',
      ],
    }"
    title="Card details"
    :fullscreen="smallScreen"
    description="Actions and info about this card"
  >
    <template #content>
      <!-- A sideways image fills what the buttons leave, giving way so they
           always fit. -->
      <div
        :class="[
          'flex flex-col gap-3 md:max-h-[90svh] md:overflow-y-auto',
          { 'min-w-0 flex-1': landscape || !showImage },
        ]"
      >
        <SharedCardImage
          v-if="showImage"
          :landscape="landscape"
          frame-class="w-full"
          :src="shownImageUri(card)"
          :alt="card.scryfallInfo.name"
          class="mtg-card-display"
          :class="landscape ? 'max-h-[80svh]' : 'details-portrait'"
        />
        <!-- As wide as the image, never wider. -->
        <SharedOracleText
          v-if="showImage && faces.length"
          :faces="faces"
          class="w-0 min-w-full"
        />
        <!-- Not beside the image: a face-down card has no faces to read, and
             its text stays hidden (#342). -->
        <SharedCardText
          v-else-if="!showImage"
          :card="card.scryfallInfo"
          :face="textFace"
          role="img"
          :aria-label="card.scryfallInfo.name"
          class="w-72 max-w-full shrink-0"
        />
      </div>

      <div class="flex flex-col gap-3">
        <AppButton
          color="neutral"
          variant="soft"
          size="xl"
          :disabled="!!offBattlefield"
          :title="offBattlefield"
          @click="toggleTap"
        >
          <span
            :class="['ms', `ms-${card.tapped ? 'untap' : 'tap'}`, 'ms-2x']"
          />
          {{ card.tapped ? 'Untap' : 'Tap' }}
        </AppButton>

        <!-- An adventure card goes on its adventure, off the battlefield, and
             comes back as its creature (#270). -->
        <AppButton
          v-if="card.presence === 'adventure'"
          icon="i-lucide-swords"
          color="primary"
          variant="soft"
          size="xl"
          @click="castCreature"
        >
          Cast creature
        </AppButton>
        <AppButton
          v-else-if="hasAdventure(card.scryfallInfo)"
          icon="i-lucide-map"
          color="neutral"
          variant="soft"
          size="xl"
          @click="sendOnAdventure"
        >
          Go on an adventure
        </AppButton>

        <AppButton
          icon="i-lucide-flip-horizontal-2"
          color="neutral"
          variant="soft"
          size="xl"
          @click="flipOver"
        >
          Flip over
        </AppButton>

        <!-- A Room's doors lock and unlock one at a time (#145). -->
        <AppButton
          v-for="(door, i) in doorNames(card)"
          :key="door"
          :icon="isLocked(i) ? 'i-lucide-lock-open' : 'i-lucide-lock'"
          color="neutral"
          variant="soft"
          size="xl"
          @click="toggleDoor(i)"
        >
          {{ isLocked(i) ? 'Unlock' : 'Lock' }} {{ door }}
        </AppButton>

        <AppButton
          :icon="showImage ? 'i-lucide-text' : 'i-lucide-image'"
          color="neutral"
          variant="soft"
          size="xl"
          @click="toggleShownAs"
        >
          {{ showImage ? 'Show text' : 'Show art' }}
        </AppButton>

        <AppButton
          v-if="canTurn(card)"
          icon="i-lucide-rotate-cw"
          color="neutral"
          variant="soft"
          size="xl"
          @click="turn"
        >
          Flip 180°
        </AppButton>

        <!-- Only with both halves on the board (#143). The melded card comes
             from Scryfall, so it needs a connection. -->
        <AppButton
          v-if="canMeld"
          icon="i-lucide-merge"
          color="neutral"
          variant="soft"
          size="xl"
          :loading="melding"
          :disabled="!online || meldsToken"
          :title="
            meldsToken
              ? 'Tokens can\'t meld'
              : online
                ? undefined
                : 'Melding needs a connection'
          "
          @click="meld"
        >
          Meld
        </AppButton>

        <AppButton
          v-if="card.meldedFrom"
          icon="i-lucide-split"
          color="neutral"
          variant="soft"
          size="xl"
          @click="unmeld"
        >
          Unmeld
        </AppButton>

        <!-- Tokens the card makes, from Scryfall (#203): one is created at
             once, several open a picker. -->
        <AppButton
          v-if="tokens.length"
          icon="i-lucide-circle-plus"
          color="neutral"
          variant="soft"
          size="xl"
          :loading="!!creatingToken"
          :disabled="!online"
          :title="online ? undefined : 'Creating tokens needs a connection'"
          @click="createToken"
        >
          {{
            tokens.length === 1 ? `Create ${tokens[0]!.name}` : 'Create token…'
          }}
        </AppButton>

        <AppButton
          color="primary"
          variant="soft"
          size="xl"
          :disabled="!!offBattlefield"
          :title="offBattlefield"
          data-tour="counters"
          @click="() => emit('showCardModifiers', card!)"
        >
          <span class="ms ms-ability-first-strike ms-2x" />
          Counters
        </AppButton>

        <!-- Power and toughness set by hand, over the card's own. Clicks on
             the card's box change them; the pencil sets them in a window. -->
        <!-- One bar: the buttons share their inner edges. -->
        <div
          role="group"
          class="w-full relative inline-flex -space-x-px *:not-only:first:rounded-e-none *:not-only:last:rounded-s-none *:not-last:not-first:rounded-none *:focus-visible:z-[1]"
        >
          <AppButton
            icon="i-lucide-swords"
            :color="card.customPt ? 'secondary' : 'neutral'"
            variant="soft"
            size="xl"
            class="flex-1"
            :aria-pressed="!!card.customPt"
            :disabled="!!offBattlefield"
            :title="offBattlefield"
            @click="toggleCustomPt"
          >
            {{ card.customPt ? 'Turn off P/T' : 'Custom P/T' }}
          </AppButton>
          <AppButton
            v-if="card.customPt"
            icon="i-lucide-pencil"
            color="primary"
            variant="soft"
            size="xl"
            aria-label="Set power and toughness"
            title="Set power and toughness"
            @click="editCustomPt"
          />
        </div>

        <AppInputNumber
          :model-value="card.faceNumber"
          :min="0"
          title="Number"
          @update:model-value="
            (value) => battlefield.setFaceNumber(card!, value)
          "
        />

        <!-- A token stops existing when it leaves the battlefield and can't
             meld (#269). Cards the app made are tokens for good. -->
        <AppButton
          icon="i-lucide-circle-dashed"
          :color="cardIsToken ? 'secondary' : 'neutral'"
          variant="soft"
          size="xl"
          :aria-pressed="cardIsToken"
          :disabled="card.alwaysToken"
          :title="tokenTitle"
          @click="toggleToken"
        >
          Token
        </AppButton>

        <hr class="w-full border-default" />

        <AppButton
          v-if="hasAttachments"
          icon="i-lucide-unlink"
          color="neutral"
          variant="ghost"
          size="xl"
          @click="explodeStack"
        >
          Detach all
        </AppButton>
        <AppButton
          v-else-if="!isAttached && !isUnder"
          icon="i-lucide-link"
          color="neutral"
          variant="ghost"
          size="xl"
          :disabled="!!offBattlefield"
          :title="offBattlefield"
          data-tour="attach-to"
          @click="startAttaching"
        >
          Attach to...
        </AppButton>
        <AppButton
          v-else-if="isAttached"
          icon="i-lucide-unlink"
          color="neutral"
          variant="ghost"
          size="xl"
          @click="tryDetach"
        >
          Detach
        </AppButton>
        <AppButton
          v-if="isUnder"
          icon="i-lucide-arrow-up-from-line"
          color="neutral"
          variant="ghost"
          size="xl"
          @click="tryDetach"
        >
          Take out
        </AppButton>
        <AppButton
          v-else
          icon="i-lucide-layers"
          color="neutral"
          variant="ghost"
          size="xl"
          :disabled="!!offBattlefield"
          :title="offBattlefield"
          @click="startPuttingUnder"
        >
          Put under...
        </AppButton>

        <AppMenu
          :groups="[copyItems]"
          size="xl"
        >
          <AppButton
            icon="i-lucide-copy"
            trailing-icon="i-lucide-chevron-down"
            color="neutral"
            variant="ghost"
            size="xl"
          >
            Copy
          </AppButton>
        </AppMenu>

        <AppButton
          icon="i-lucide-images"
          color="neutral"
          variant="ghost"
          size="xl"
          :disabled="!online"
          :title="online ? undefined : 'Swap art needs a connection'"
          @click="openSwapArt"
        >
          Swap art
        </AppButton>

        <AppButton
          icon="i-lucide-trash"
          color="neutral"
          variant="ghost"
          size="xl"
          @click="confirmRemoval"
        >
          Remove
        </AppButton>

        <hr class="w-full border-default" />

        <AppButton
          v-if="scryfallUrl"
          icon="i-lucide-external-link"
          color="info"
          variant="ghost"
          size="xl"
          :to="scryfallUrl"
        >
          Scryfall
        </AppButton>
      </div>
    </template>
  </AppDialog>

  <PlayAreaRemoveCardsModal
    v-model:open="showConfirmRemove"
    :cards="props.card ? [props.card] : []"
    @canceled="confirmRemovedCanceled"
  />

  <SwapArtModal
    v-if="swapArtLoaded && props.card"
    v-model:open="showSwapArt"
    :card="props.card"
  />

  <TokenPickerModal
    v-if="tokenSource"
    v-model:open="showTokenPicker"
    :source="tokenSource"
  />
</template>

<script setup lang="ts">
import AppButton from '~/components/shared/AppButton.vue';
import AppMenu, { type AppMenuItem } from '~/components/shared/AppMenu.vue';
import AppInputNumber from '~/components/shared/AppInputNumber.vue';
import AppDialog from '~/components/shared/AppDialog.vue';
import { useSmallScreen } from '~/composables/useSmallScreen';
import { useToast } from '~/composables/useToast';
import { cardsLabel, useActionToast } from '~/composables/useActionToast';
import { fetchCardById } from '~/composables/useScryfall';
import { meldResult } from '~/features/battlefield/meld';
import {
  hasAdventure,
  offBattlefieldReason,
} from '~/features/battlefield/presence';
import { tokenParts } from '~/features/battlefield/tokens';
import { useCreateToken } from '~/composables/useCreateToken';
import PlayAreaRemoveCardsModal from '~/components/playArea/RemoveCardsModal.vue';
import SharedCardText from '~/components/shared/CardText.vue';
import SharedOracleText from '~/components/shared/OracleText.vue';
import { useSettingsStore } from '~/stores/settings';
import { useOnline } from '@vueuse/core';
import { computed, defineAsyncComponent, inject, ref } from 'vue';
import { EDIT_CUSTOM_PT } from '~/components/playArea/customPtEditor';
import {
  isToken,
  useBattlefieldStore,
  type CopyMode,
} from '~/features/battlefield';
import SharedCardImage from '~/components/shared/CardImage.vue';
import {
  aspectFace,
  canTurn,
  doorNames,
  isLandscape,
  shownFaces,
  shownImageUri,
  showsImage,
} from '~/features/battlefield/cardFaces';
import {
  useCopyAnimation,
  useMeldAnimation,
  useMoveAnimation,
} from '~/features/castAnimation';
import type { BoardCard } from '~/types/PlayArea';
import { scryfallLink } from '~/utils/scryfallLink';

const smallScreen = useSmallScreen();
const open = defineModel<boolean>('open', { default: false });

// Swap art lists printings and Meld fetches the melded card from Scryfall
// (#169, #143).
const online = useOnline();

/** Whether door `i` of the Room shown is locked (#145). */
const isLocked = (i: number) => !!props.card?.lockedDoors?.includes(i);

const props = defineProps<{
  card: BoardCard | undefined;
}>();

const emit = defineEmits<{
  showCardModifiers: [BoardCard];
}>();

const battlefield = useBattlefieldStore();
const settings = useSettingsStore();

const showConfirmRemove = ref(false);

// Loads on first use: most games never swap art.
const SwapArtModal = defineAsyncComponent(
  () => import('~/features/swapArt/components/SwapArtModal.vue'),
);
const swapArtLoaded = ref(false);
const showSwapArt = ref(false);

const openSwapArt = () => {
  swapArtLoaded.value = true;
  showSwapArt.value = true;
  open.value = false;
};

// Loads on first use, like Swap art (#203).
const TokenPickerModal = defineAsyncComponent(
  () => import('~/components/playArea/TokenPickerModal.vue'),
);
// Kept apart from `card`, so the picker stays on the card it opened for.
const tokenSource = ref<BoardCard>();
const showTokenPicker = ref(false);

const tokens = computed(() =>
  props.card ? tokenParts(props.card.scryfallInfo) : [],
);
const { create: createOneToken, creating: creatingToken } = useCreateToken();

const createToken = async () => {
  const card = props.card;
  const [only, ...more] = tokens.value;
  if (!card || !only) return;
  if (more.length) {
    tokenSource.value = card;
    showTokenPicker.value = true;
    open.value = false;
    return;
  }
  if (await createOneToken(card, only)) open.value = false;
};

// Canceling the removal goes back to the details.
const confirmRemovedCanceled = () => {
  open.value = true;
};

// What each action did, in the same toasts as the palette's commands (#237).
// Names shared with a command (`selection.tap`) share its toast.
const actionToast = useActionToast();
const name = (card: BoardCard) => cardsLabel([card]);

const toggleTap = () => {
  const card = props.card;
  if (!card) return;

  // One card turning needs no toast (#237).
  battlefield.toggleTapped(card);

  open.value = false;
};

const flipOver = () => {
  if (!props.card) return;
  battlefield.toggleFlipped(props.card);
  actionToast(
    'selection.flip',
    `Flipped ${name(props.card)}`,
    'i-lucide-flip-horizontal-2',
  );
};

const toggleShownAs = () => {
  const card = props.card;
  if (!card) return;
  const asText = showImage.value;
  battlefield.toggleShownAs(card, settings.imagesEnabled);
  actionToast(
    'selection.artOrText',
    `Showing ${name(card)} as ${asText ? 'text' : 'art'}`,
    asText ? 'i-lucide-text' : 'i-lucide-image',
  );
};

// Turning it on goes straight to setting the values.
const toggleCustomPt = () => {
  const card = props.card;
  if (!card) return;
  battlefield.toggleCustomPt(card);
  actionToast(
    'card.customPt',
    `Custom P/T ${card.customPt ? 'on' : 'off'} for ${name(card)}`,
    'i-lucide-swords',
  );
  if (card.customPt) editCustomPt();
};

const editPt = inject(EDIT_CUSTOM_PT, null);
function editCustomPt() {
  if (!props.card || !editPt) return;
  editPt(props.card);
  open.value = false;
}

const copy = (mode: CopyMode) => {
  if (!props.card) return;
  copyCard(props.card, mode);
  actionToast(
    'selection.copy',
    `Copied ${name(props.card)}`,
    'i-lucide-copy',
    true,
  );
};

// The same for every card, so built once.
const copyItems: AppMenuItem[] = [
  {
    label: 'Copy card',
    icon: 'i-lucide-copy',
    onSelect: () => copy('card'),
    color: 'primary',
  },
  {
    label: 'Copy card + counters',
    icon: 'i-lucide-copy-plus',
    onSelect: () => copy('counters'),
  },
  {
    label: 'Copy everything',
    icon: 'i-lucide-square-stack',
    onSelect: () => copy('stack'),
  },
];

// Like tapping, locking a door is done with the card, so the window closes
// (#205).
const toggleDoor = (i: number) => {
  if (!props.card) return;
  const lock = !isLocked(i);
  battlefield.setDoorLocked(props.card, i, lock);
  actionToast(
    'card.door',
    `${lock ? 'Locked' : 'Unlocked'} ${doorNames(props.card)[i]}`,
    lock ? 'i-lucide-lock' : 'i-lucide-lock-open',
  );
  open.value = false;
};

const turn = () => {
  if (!props.card) return;
  battlefield.toggleTurned(props.card);
  actionToast(
    'card.turn',
    `Turned ${name(props.card)} 180°`,
    'i-lucide-rotate-cw',
  );
  open.value = false;
};

const cardIsToken = computed(() => !!props.card && isToken(props.card));
const tokenTitle = computed(() => {
  if (props.card?.alwaysToken)
    return 'Made by the app (cast, created or copied), so always a token';
  return cardIsToken.value
    ? 'A token: it stops existing when it leaves the battlefield'
    : 'Mirrors a physical card on the table';
});

const toggleToken = () => {
  const card = props.card;
  if (!card) return;
  battlefield.setPhysical(card, cardIsToken.value);
  actionToast(
    'card.token',
    cardIsToken.value
      ? `${name(card)} is a token`
      : `${name(card)} mirrors a physical card`,
    'i-lucide-circle-dashed',
  );
};

/** Why battlefield actions are off for the card, if they are (#270). */
const offBattlefield = computed(
  () => props.card && offBattlefieldReason(props.card),
);

// Done with the card, like tapping, so the window closes.
const sendOnAdventure = () => {
  if (!props.card) return;
  battlefield.sendOnAdventure(props.card);
  actionToast(
    'card.adventure',
    `Sent ${name(props.card)} on an adventure`,
    'i-lucide-map',
    true,
  );
  open.value = false;
};

const castCreature = () => {
  if (!props.card) return;
  battlefield.castCreature(props.card);
  actionToast(
    'card.adventure',
    `Cast ${name(props.card)} as a creature`,
    'i-lucide-swords',
    true,
  );
  open.value = false;
};

const toast = useToast();

// What the card melds into comes first, so cards that don't meld never walk
// the board for a partner.
const canMeld = computed(
  () =>
    !!props.card &&
    !!meldResult(props.card.scryfallInfo) &&
    !!battlefield.meldPartner(props.card),
);
// Tokens can't meld (#269). The button stays, disabled, to say so.
const meldsToken = computed(() => {
  const partner = canMeld.value && battlefield.meldPartner(props.card!);
  return !!partner && (isToken(props.card!) || isToken(partner));
});
const melding = ref(false);
const melder = useMeldAnimation();

const meld = async () => {
  const card = props.card;
  const result = card && meldResult(card.scryfallInfo);
  if (!result || melding.value) return;
  melding.value = true;
  try {
    const data = await fetchCardById(result.id);
    if (melder.meld(card, data)) {
      actionToast(
        'card.meld',
        `Melded into ${result.name}`,
        'i-lucide-merge',
        true,
      );
      open.value = false;
    }
  } catch {
    toast.add({
      title: `Could not fetch ${result.name}`,
      description: 'Check your connection and try again.',
      color: 'error',
      icon: 'i-lucide-triangle-alert',
    });
  } finally {
    melding.value = false;
  }
};

const unmeld = () => {
  if (!props.card) return;
  actionToast(
    'card.meld',
    `Unmelded ${name(props.card)}`,
    'i-lucide-split',
    true,
  );
  melder.unmeld(props.card);
  open.value = false;
};

const faces = computed(() => (props.card ? shownFaces(props.card) : []));

// The face that's up, as on the board (#266).
const textFace = computed(
  () =>
    props.card &&
    aspectFace(props.card.scryfallInfo, {
      flipped: !!props.card.flipped,
      turned: false,
    }),
);

const showImage = computed(
  () => !!props.card && showsImage(props.card, settings.imagesEnabled),
);

const landscape = computed(() => !!props.card && isLandscape(props.card));

/** Only a scryfall.com page becomes a link (#157). */
const scryfallUrl = computed(() =>
  scryfallLink(props.card?.scryfallInfo.scryfall_uri),
);

const hasAttachments = computed(() => {
  if (!props.card || !props.card.stack?.primary) return false;

  if (props.card.stack.primary !== props.card) return false;

  if (!props.card.stack.attachments.size && !props.card.stack.unders.size)
    return false;

  return true;
});

const isAttached = computed(() => {
  if (!props.card?.stack?.attachments) return false;

  return props.card.stack.attachments.has(props.card);
});

const isUnder = computed(() => !!props.card?.stack?.unders.has(props.card));

const startPuttingUnder = () => {
  battlefield.startAttaching(props.card!, 'under');
  open.value = false;
};

const startAttaching = () => {
  battlefield.startAttaching(props.card!);
  open.value = false;
};

const animateMove = useMoveAnimation();
const copyCard = useCopyAnimation();

const tryDetach = () => {
  const card = props.card!;
  const play = animateMove([card.id]);
  const hostId = card.stack?.primary.id ?? null;
  const under = isUnder.value;
  battlefield.detach(card);
  play(hostId, false);
  actionToast(
    'card.detach',
    under ? `Took ${name(card)} out` : `Detached ${name(card)}`,
    under ? 'i-lucide-arrow-up-from-line' : 'i-lucide-unlink',
    true,
  );
  open.value = false;
};

const explodeStack = () => {
  const stack = props.card!.stack!;
  const play = animateMove(
    [...stack.attachments, ...stack.unders].map((c) => c.id),
  );
  battlefield.explodeStack(stack);
  play(stack.primary.id, false);
  actionToast(
    'selection.explode',
    'Split the stack into a card each',
    'i-lucide-unlink',
    true,
  );
  open.value = false;
};

const confirmRemoval = () => {
  showConfirmRemove.value = true;
  open.value = false;
};
</script>

<style scoped>
/* As tall as fits, leaving room beside it for the buttons. Full width below md,
   where the buttons go underneath. */
.details-portrait {
  width: 100%;
  height: auto;
  aspect-ratio: var(--card-ratio-vertical);
}
@media (width >= 48rem) {
  .details-portrait {
    width: min(30rem, 80svh * 12 / 17, 100vw - 17rem);
  }
}
</style>
