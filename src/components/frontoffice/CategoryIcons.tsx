import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Backpack,
  Bath,
  BedDouble,
  Briefcase,
  Check,
  Clock,
  Coffee,
  Compass,
  ExternalLink,
  Globe,
  HeartPulse,
  Info,
  LayoutGrid,
  Link2,
  List,
  Mail,
  Map as MapLucide,
  MapPin,
  PawPrint,
  Phone,
  Printer,
  Scale,
  Search,
  Shield,
  ShieldPlus,
  SlidersHorizontal,
  TrainFront,
  Users,
  Utensils,
  WifiOff,
  X,
} from 'lucide-react';
import type { ServiceCategory } from '@/backend/shared/domain/value-objects/Policies';

interface IconProps {
  className?: string;
}

export function CategoryIcon({
  category,
  className = 'h-5 w-5',
}: {
  category: ServiceCategory | 'all';
  className?: string;
}) {
  const props = { className, strokeWidth: 1.8, 'aria-hidden': true as const };

  switch (category) {
    case 'all':
      return <LayoutGrid {...props} />;
    case 'dormir':
      return <BedDouble {...props} />;
    case 'descansar':
      return <Coffee {...props} />;
    case 'alimentacion':
      return <Utensils {...props} />;
    case 'higiene':
      return <Bath {...props} />;
    case 'consigna':
      return <Backpack {...props} />;
    case 'asesoramiento':
      return <Scale {...props} />;
    case 'insercion_laboral':
      return <Briefcase {...props} />;
    case 'drogodependencias':
      return <ShieldPlus {...props} />;
    case 'atencion_sanitaria':
      return <HeartPulse {...props} />;
    case 'otros':
    default:
      return <Info {...props} />;
  }
}

export function SearchIcon({ className = 'h-4 w-4' }: IconProps) {
  return <Search className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function MapPinIcon({ className = 'h-4 w-4' }: IconProps) {
  return <MapPin className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function ClockIcon({ className = 'h-4 w-4' }: IconProps) {
  return <Clock className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function WomenIcon({ className = 'h-4 w-4' }: IconProps) {
  return <Users className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function PetIcon({ className = 'h-4 w-4' }: IconProps) {
  return <PawPrint className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function SlidersIcon({ className = 'h-4 w-4' }: IconProps) {
  return <SlidersHorizontal className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function PhoneIcon({ className = 'h-4 w-4' }: IconProps) {
  return <Phone className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function MapIcon({ className = 'h-4 w-4' }: IconProps) {
  return <MapLucide className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function ListIcon({ className = 'h-4 w-4' }: IconProps) {
  return <List className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function PrinterIcon({ className = 'h-4 w-4' }: IconProps) {
  return <Printer className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function LinkIcon({ className = 'h-4 w-4' }: IconProps) {
  return <Link2 className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function ShieldIcon({ className = 'h-4 w-4' }: IconProps) {
  return <Shield className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function XIcon({ className = 'h-4 w-4' }: IconProps) {
  return <X className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function ArrowLeftIcon({ className = 'h-4 w-4' }: IconProps) {
  return <ArrowLeft className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function WifiOffIcon({ className = 'h-4 w-4' }: IconProps) {
  return <WifiOff className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function ExternalLinkIcon({ className = 'h-4 w-4' }: IconProps) {
  return <ExternalLink className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function TrainIcon({ className = 'h-4 w-4' }: IconProps) {
  return <TrainFront className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function AlertTriangleIcon({ className = 'h-4 w-4' }: IconProps) {
  return <AlertTriangle className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function MailIcon({ className = 'h-4 w-4' }: IconProps) {
  return <Mail className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function GlobeIcon({ className = 'h-4 w-4' }: IconProps) {
  return <Globe className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function CompassIcon({ className = 'h-4 w-4' }: IconProps) {
  return <Compass className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export function CheckIcon({ className = 'h-4 w-4' }: IconProps) {
  return <Check className={className} strokeWidth={2} aria-hidden="true" />;
}
