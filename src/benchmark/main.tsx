import { createRoot } from 'react-dom/client';
import SeedAuditionView from './SeedAuditionView';
import '../index.css';

const root = document.getElementById('root');
if (!root) throw new Error('Seed Lab root element is missing.');

createRoot(root).render(<SeedAuditionView />);
