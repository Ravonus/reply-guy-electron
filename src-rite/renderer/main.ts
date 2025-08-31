import './styles/tailwind.css';
import { renderLayout } from './components/Layout';
import { mountSidebar } from './components/Sidebar';
import { registerRoute, startRouter, registerNotFound } from './router';
import { pageDashboard } from './pages/dashboard';
import { pageAutomations } from './pages/automations';
import { pageTasks } from './pages/tasks';
import { pageProviders } from './pages/providers';
import { pageSettings } from './pages/settings';

const app = document.getElementById('app')!;
const layout = renderLayout();
app.appendChild(layout);

mountSidebar(document.getElementById('sidebar')!);

// Routes
registerRoute('/', pageDashboard);
registerRoute('/automations', pageAutomations);
registerRoute('/tasks', pageTasks);
registerRoute('/providers', pageProviders);
registerRoute('/settings', pageSettings);

registerNotFound((root)=> {
  root.innerHTML = '<div class="text-sm text-neutral-500">Page not found.</div>';
});

startRouter(document.getElementById('content')!);
