import React, { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { HomePage } from '@/features/home/HomePage';
import { ModulesPage } from '@/features/lessons/ModulesPage';
import { ModulePathPage } from '@/features/lessons/ModulePathPage';
import { ReviewPage } from '@/features/review/ReviewPage';
import { ReviewSessionPage } from '@/features/review/ReviewSessionPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { LearnPage } from '@/features/learn/LearnPage';
import { FlashcardsPage } from '@/features/flashcards/FlashcardsPage';
import { PracticePage } from '@/features/practice/PracticePage';
import { useAppStore } from '@/store/useAppStore';

export default function App() {
  const hydrate = useAppStore((s) => s.hydrate);
  const hydrated = useAppStore((s) => s.hydrated);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  if (!hydrated) {
    return (
      <div
        className="min-h-dvh flex items-center justify-center text-sm"
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
      >
        Đang tải dữ liệu học tập…
      </div>
    );
  }

  return (
    <Routes>
      {/* Main pages with Floating Bottom Dock */}
      <Route element={<AppShell />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/lessons" element={<ModulesPage />} />
        <Route path="/lessons/:moduleId" element={<ModulePathPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      {/* Distraction-free 100dvh fullscreen study modes (Floating Bottom Dock hidden) */}
      <Route path="/unit/:unitNumber/learn" element={<LearnPage />} />
      <Route path="/unit/:unitNumber/flashcards" element={<FlashcardsPage />} />
      <Route path="/unit/:unitNumber/practice" element={<PracticePage />} />
      <Route path="/review/session" element={<ReviewSessionPage />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
