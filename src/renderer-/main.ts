import './styles/tailwind.css';
import { renderLayout } from './components/Layout';
import { mountSidebar } from './components/Sidebar';
import { registerRoute, startRouter, registerNotFound } from './router';
import { pageDashboard } from './pages/dashboard';
import { pageAutomations } from './pages/automations';
import { pageTasks } from './pages/tasks';
import { pageProviders } from './pages/providers';
import { pageSettings } from './pages/settings';
import { pageAliases } from './pages/aliases';
import { pageAgents } from './pages/agents';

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
registerRoute('/aliases', pageAliases);
registerRoute('/agents', pageAgents);

registerNotFound((root) => {
  root.innerHTML =
    '<div class="text-sm text-neutral-500">Page not found.</div>';
});

startRouter(document.getElementById('content')!);
