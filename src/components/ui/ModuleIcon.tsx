import React from 'react';
import {
  Award,
  BookOpen,
  Compass,
  Earth,
  Globe,
  Handshake,
  Landmark,
  Megaphone,
  PenTool,
  ShieldCheck,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface ModuleIconProps {
  name: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

const ICON_MAP: Record<string, LucideIcon> = {
  Users,
  Award,
  Compass,
  Megaphone,
  Truck,
  Globe,
  Landmark,
  TrendingUp,
  ShieldCheck,
  Earth,
  Handshake,
  PenTool,
  BookOpen,
};

export function ModuleIcon({
  name,
  size = 20,
  strokeWidth = 1.5,
  className,
}: ModuleIconProps) {
  const IconComponent = ICON_MAP[name] ?? BookOpen;
  return (
    <IconComponent
      size={size}
      strokeWidth={strokeWidth}
      className={className}
      aria-hidden="true"
    />
  );
}
