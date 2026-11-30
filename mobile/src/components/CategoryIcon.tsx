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
} from 'lucide-react-native';
import { CategoryIconKey } from '../types/finance';

interface Props {
  name: CategoryIconKey;
  color: string;
  size?: number;
}

export const CATEGORY_ICON_OPTIONS: { key: CategoryIconKey; label: string }[] = [
  { key: 'utensils', label: 'Food' },
  { key: 'car', label: 'Transport' },
  { key: 'film', label: 'Cinema' },
  { key: 'shopping-bag', label: 'Shopping' },
  { key: 'gamepad', label: 'Games' },
  { key: 'repeat', label: 'Recurring' },
  { key: 'graduation-cap', label: 'School' },
  { key: 'coffee', label: 'Coffee' },
  { key: 'heart', label: 'Health' },
  { key: 'home', label: 'Home' },
  { key: 'gift', label: 'Gifts' },
  { key: 'sparkles', label: 'Goals' },
  { key: 'briefcase', label: 'Work' },
  { key: 'smartphone', label: 'Tech' },
  { key: 'layers', label: 'Other' },
];

export const CATEGORY_COLOR_OPTIONS: string[] = [
  '#16A34A',
  '#0EA5E9',
  '#8B5CF6',
  '#F59E0B',
  '#EC4899',
  '#6366F1',
  '#14B8A6',
  '#64748B',
  '#EF4444',
];

export const CategoryIcon: React.FC<Props> = ({ name, color, size = 18 }) => {
  switch (name) {
    case 'utensils':
      return <Utensils size={size} color={color} strokeWidth={2} />;
    case 'car':
      return <Car size={size} color={color} strokeWidth={2} />;
    case 'film':
      return <Film size={size} color={color} strokeWidth={2} />;
    case 'shopping-bag':
      return <ShoppingBag size={size} color={color} strokeWidth={2} />;
    case 'gamepad':
      return <Gamepad2 size={size} color={color} strokeWidth={2} />;
    case 'repeat':
      return <Repeat size={size} color={color} strokeWidth={2} />;
    case 'graduation-cap':
      return <GraduationCap size={size} color={color} strokeWidth={2} />;
    case 'coffee':
      return <Coffee size={size} color={color} strokeWidth={2} />;
    case 'heart':
      return <Heart size={size} color={color} strokeWidth={2} />;
    case 'home':
      return <Home size={size} color={color} strokeWidth={2} />;
    case 'gift':
      return <Gift size={size} color={color} strokeWidth={2} />;
    case 'sparkles':
      return <Sparkles size={size} color={color} strokeWidth={2} />;
    case 'briefcase':
      return <Briefcase size={size} color={color} strokeWidth={2} />;
    case 'smartphone':
      return <Smartphone size={size} color={color} strokeWidth={2} />;
    case 'layers':
    default:
      return <Layers size={size} color={color} strokeWidth={2} />;
  }
};
