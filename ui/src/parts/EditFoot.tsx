import { IconPencil } from '@tabler/icons-react';
import { ActionButton } from '../components/atoms/ActionButton';
import type { EditAct } from '../components/molecules/RecordActs';
import { PageFoot } from '../components/organisms/PageFoot';
import { ICON_SIZES } from '../design-system/tokens';

/** A phone's foot of a record that is edited: "Sửa", with its pencil. */
export function EditFoot({ edit }: { edit: EditAct }) {
  return (
    <PageFoot
      main={
        <ActionButton
          meaning="main"
          wide
          tall
          icon={<IconPencil size={ICON_SIZES.button} />}
          onClick={edit.onEdit}
        >
          {edit.edit}
        </ActionButton>
      }
    />
  );
}
