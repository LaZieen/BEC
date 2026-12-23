import React from 'react';
import { Outlet } from 'react-router-dom';
import { FloatingBottomDock } from '@/components/layout/FloatingBottomDock';

export function AppShell() {
  return (
    <div
      className="min-h-dvh flex flex-col"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      <main
        className="flex-1 w-full"
        style={{
          paddingBottom: 'calc(104px + env(safe-area-inset-bottom))',
        }}
      >
        <Outlet />
      </main>
      <FloatingBottomDock />
    </div>
  );
}
