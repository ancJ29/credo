// The entry the build reads the app's stylesheet from: the font, Mantine's styles and every CSS
// module the screens draw with, reached through the words reader.
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/400-italic.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@mantine/core/styles.css';

export { readWords } from '../src/words';
