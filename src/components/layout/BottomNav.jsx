import React from 'react';
import { NavLink } from 'react-router-dom';
import { Home, LayoutGrid, Settings } from 'lucide-react';
import './BottomNav.css';

export function BottomNav() {
  const navItems = [
    { path: '/', label: 'Tổng quan', icon: Home },
    { path: '/features', label: 'Tính năng', icon: LayoutGrid },
    { path: '/settings', label: 'Cài đặt', icon: Settings }
  ];

  return (
    <nav className="bottom-nav glass" aria-label="Điều hướng chính">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <span className="nav-icon-wrap">
              <Icon size={20} strokeWidth={2.1} className="nav-icon" />
            </span>
            <span className="nav-label">{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
