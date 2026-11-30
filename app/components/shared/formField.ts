import {
  inject,
  onBeforeUnmount,
  useId,
  type InjectionKey,
  type Ref,
} from 'vue';

/** What an `AppFormField` tells the control inside it (#309). */
export interface FormFieldContext {
  /** The control's id, which the field's label points at. */
  id: string;
  /** The description's id, for `aria-describedby`. */
  descriptionId?: string;
  /** How many controls have claimed the label: it's a `<label>` while one has. */
  controls: Ref<number>;
}

export const formFieldKey: InjectionKey<FormFieldContext> = Symbol('formField');

/**
 * For a control: its id and `aria-describedby`, from the field it's in, if
 * any. The first control in a field claims its label.
 */
export function useFormFieldControl() {
  const field = inject(formFieldKey, undefined);
  const ownId = useId();
  if (!field || field.controls.value > 0)
    return { id: ownId, describedBy: undefined };
  field.controls.value++;
  onBeforeUnmount(() => field.controls.value--);
  return { id: field.id, describedBy: field.descriptionId };
}
