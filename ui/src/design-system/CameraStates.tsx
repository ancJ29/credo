import { Box } from '@mantine/core';
import { CameraView } from '../components/organisms/CameraView';
import type { Camera } from '../photoTypes';
import { PICTURE } from './Photos';
import { NOTHING } from './samples';

/** What the camera is doing in a sample: the gallery's own cameras, none of them a device's. */
type Doing = 'opening' | 'live' | 'refused' | 'none';

const refusal = (name: string) => Object.assign(new Error('no camera for the sample'), { name });

/** A camera for each state: one that never answers, one that shows the gallery's own picture, and two that fail as a browser's do. */
const CAMERAS: Record<Doing, Camera> = {
  opening: () => new Promise(() => undefined),
  live: () => Promise.resolve({ show: NOTHING, stop: NOTHING, still: PICTURE }),
  refused: () => Promise.reject(refusal('NotAllowedError')),
  none: () => Promise.reject(refusal('NotFoundError')),
};

/** The camera view in its state, kept inside a phone-sized box so that it does not cover the gallery. */
function CameraSample({ doing, taken }: { doing: Doing; taken?: boolean }) {
  return (
    <Box pos="relative" w="100%" h={560}>
      <CameraView
        contained
        camera={CAMERAS[doing]}
        onShot={NOTHING}
        onClose={NOTHING}
        onFile={NOTHING}
        taken={taken ? { picture: PICTURE, onUse: NOTHING, onRetake: NOTHING } : undefined}
      />
    </Box>
  );
}

/** The camera view's five states, each at a phone's width. */
export const CameraViewStates = [
  ...(
    [
      ['Opening', 'opening'],
      ['Live', 'live'],
      ['Refused', 'refused'],
      ['No camera', 'none'],
    ] as const
  ).map(([name, doing]) => ({
    name,
    node: <CameraSample doing={doing} />,
    phone: true as const,
  })),
  { name: 'Taken', node: <CameraSample doing="live" taken />, phone: true as const },
];
