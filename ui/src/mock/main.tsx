import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/400-italic.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@mantine/core/styles.css';
import { createRoot } from 'react-dom/client';
import { MockPage } from './MockPage';

createRoot(document.getElementById('root')!).render(<MockPage />);
