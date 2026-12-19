import type { FlowIcon } from '@credo/shared';
import {
  IconCheck,
  IconClipboardList,
  IconFileOff,
  IconPackage,
  IconPackageExport,
  IconTruckDelivery,
} from '@tabler/icons-react';
import type { ComponentType } from 'react';

/** The one map from a step's icon name (`FLOW_ICONS`) to the Tabler icon the app draws; a name this release does not know draws none. */
const ICONS: Record<FlowIcon, ComponentType<{ size?: number; 'aria-hidden'?: boolean }>> = {
  'clipboard-list': IconClipboardList,
  check: IconCheck,
  package: IconPackage,
  'truck-delivery': IconTruckDelivery,
  'package-export': IconPackageExport,
  'file-off': IconFileOff,
};

/** A step's icon as a badge draws it before its word: 12 px, hidden from a screen reader (the word says it). None where the name is not one of the six. */
export function flowIconNode(icon: FlowIcon | undefined) {
  if (icon === undefined || !Object.hasOwn(ICONS, icon)) return undefined;
  const Icon = ICONS[icon];
  return <Icon size={12} aria-hidden />;
}
