import React from 'react';
import { NavLink } from 'react-router-dom';

const items = [
  { to: '/', label: 'Dashboard', emoji: '🏠' },
  { to: '/automations', label: 'Automations', emoji: '⚙️' },
  { to: '/tasks', label: 'Tasks', emoji: '📋' },
  { to: '/aliases', label: 'Aliases', emoji: '👤' },
  { to: '/agents', label: 'Agents', emoji: '🤖' },
  { to: '/providers', label: 'Providers', emoji: '🔌' },
  { to: '/settings', label: 'Settings', emoji: '⚙︎' },
];

export default function Sidebar() {
  return (
    <div className="p-4">
      <div className="text-sm text-neutral-500 mb-2">Navigation</div>
      <nav className="space-y-1">
        {items.map(i => (
          <NavLink
            key={i.to}
            to={i.to}
            className={({ isActive }) =>
              `block rounded-md px-3 py-2 hover:bg-neutral-100 ${isActive ? 'bg-neutral-100' : ''}`
            }>
            <span className="mr-2">{i.emoji}</span>{i.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
