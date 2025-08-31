import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import Dashboard from '../views/Dashboard';
import Tasks from '../views/Tasks';
import Automations from '../views/Automations';
import Aliases from '../views/Aliases';
import Agents from '../views/Agents';
import Providers from '../views/Providers';
import Settings from '../views/Settings';

export default function App() {
  return (
    <div className="h-full grid grid-cols-[240px_1fr] grid-rows-[56px_1fr] bg-neutral-100 text-neutral-900">
      <aside className="col-span-1 row-span-2 bg-white border-r border-neutral-200">
        <Sidebar />
      </aside>
      <header className="col-start-2 row-start-1 bg-white border-b border-neutral-200 flex items-center justify-between px-4">
        <Topbar />
      </header>
      <main className="col-start-2 row-start-2 p-6 overflow-auto">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/automations" element={<Automations />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/aliases" element={<Aliases />} />
          <Route path="/agents" element={<Agents />} />
          <Route path="/providers" element={<Providers />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
