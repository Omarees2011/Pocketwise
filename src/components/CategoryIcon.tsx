import React from 'react';
import {
  Briefcase,
  Car,
  Coffee,
  Film,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  Home,
  Layers,
  Repeat,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { CategoryIconKey } from '../types/finance';

export const CATEGORY_ICON_OPTIONS: { key: CategoryIconKey; label: string }[] = [
  { key: 'utensils', label: 'Food' },
  { key: 'coffee', label: 'Coffee' },
  { key: 'car', label: 'Transport' },
  { key: 'film', label: 'Entertainment' },
  { key: 'shopping-bag', label: 'Shopping' },
  { key: 'gamepad', label: 'Games' },
  { key: 'repeat', label: 'Subscriptions' },
  { key: 'graduation-cap', label: 'School' },
  { key: 'home', label: 'Home' },
  { key: 'smartphone', label: 'Tech' },
  { key: 'gift', label: 'Gifts' },
  { key: 'heart', label: 'Health' },
  { key: 'briefcase', label: 'Work' },
  { key: 'sparkles', label: 'Goals' },
  { key: 'layers', label: 'Other' },
];

export const CATEGORY_COLOR_OPTIONS = [
  '#16A34A',
  '#0EA5E9',
  '#8B5CF6',
  '#F59E0B',
  '#EC4899',
  '#6366F1',
  '#14B8A6',
  '#64748B',
  '#E11D48',
  '#059669',
];

export const CategoryIcon: React.FC<{
  icon: CategoryIconKey;
  color?: string;
  size?: number;
  className?: string;
}> = ({ icon, color, size = 18, className = '' }) => {
  const style = color ? { color } : undefined;
  switch (icon) {
    case 'utensils':
      return <Utensils size={size} style={style} className={className} />;
    case 'car':
      return <Car size={size} style={style} className={className} />;
    case 'film':
      return <Film size={size} style={style} className={className} />;
    case 'shopping-bag':
      return <ShoppingBag size={size} style={style} className={className} />;
    case 'gamepad':
      return <Gamepad2 size={size} style={style} className={className} />;
    case 'repeat':
      return <Repeat size={size} style={style} className={className} />;
    case 'graduation-cap':
      return <GraduationCap size={size} style={style} className={className} />;
    case 'coffee':
      return <Coffee size={size} style={style} className={className} />;
    case 'heart':
      return <Heart size={size} style={style} className={className} />;
    case 'home':
      return <Home size={size} style={style} className={className} />;
    case 'gift':
      return <Gift size={size} style={style} className={className} />;
    case 'sparkles':
      return <Sparkles size={size} style={style} className={className} />;
    case 'briefcase':
      return <Briefcase size={size} style={style} className={className} />;
    case 'smartphone':
      return <Smartphone size={size} style={style} className={className} />;
    case 'layers':
    default:
      return <Layers size={size} style={style} className={className} />;
  }
};
