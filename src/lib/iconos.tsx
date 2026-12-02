import type { ComponentType, CSSProperties } from "react";
import {
  Warning,
  ArrowLeft as PhArrowLeft,
  ArrowRight as PhArrowRight,
  ArrowUp as PhArrowUp,
  Prohibit,
  Fire,
  Motorcycle,
  Buildings,
  CalendarDots,
  CarProfile,
  Car as PhCar,
  Check as PhCheck,
  CaretLeft,
  CaretRight,
  CurrencyCircleDollar,
  Question,
  Clock as PhClock,
  Code,
  Database as PhDatabase,
  DoorOpen as PhDoorOpen,
  DownloadSimple,
  Hash as PhHash,
  ClockCounterClockwise,
  House,
  Key,
  SquaresFour,
  CircleNotch,
  Lock as PhLock,
  SignIn,
  SignOut,
  EnvelopeSimple,
  MapPin as PhMapPin,
  ChatCircle,
  ChatsCircle,
  Moon as PhMoon,
  DotsThree,
  PencilSimple,
  Phone as PhPhone,
  Plus as PhPlus,
  Receipt as PhReceipt,
  Repeat as PhRepeat,
  MagnifyingGlass,
  GearSix,
  ShieldWarning,
  Note,
  Sun as PhSun,
  Tag as PhTag,
  Trash,
  User as PhUser,
  UserCircle,
  Users as PhUsers,
  Wallet as PhWallet,
  Wrench as PhWrench,
  X as PhX,
  Lightning,
  type Icon as PhosphorIcon,
  type IconWeight,
} from "@phosphor-icons/react";

// Íconos de la app: Phosphor en estilo fino ("light"), expuestos con los
// mismos nombres y props que usábamos de Lucide (size, strokeWidth,
// className). Así los componentes no cambian, solo de dónde importan.
//
// strokeWidth se traduce a un peso de Phosphor: lo normal queda "light"
// (más fino que Lucide); si un componente pide trazo grueso (>= 2.25) se
// usa "regular". También se puede pasar `weight` directo, por ejemplo
// "fill" o "duotone" para un ícono activo.

export interface IconoProps {
  size?: number | string;
  strokeWidth?: number | string;
  className?: string;
  style?: CSSProperties;
  color?: string;
  weight?: IconWeight;
  "aria-hidden"?: boolean;
}

export type Icono = ComponentType<IconoProps>;

function crear(Base: PhosphorIcon): Icono {
  function IconoApp({ size = 24, strokeWidth, weight, ...resto }: IconoProps) {
    const peso: IconWeight = weight ?? (Number(strokeWidth ?? 0) >= 2.25 ? "regular" : "light");
    return <Base size={size} weight={peso} {...resto} />;
  }
  IconoApp.displayName = `Icono(${Base.displayName ?? "phosphor"})`;
  return IconoApp;
}

export const AlertTriangle = crear(Warning);
export const TriangleAlert = crear(Warning);
export const ArrowLeft = crear(PhArrowLeft);
export const ArrowRight = crear(PhArrowRight);
export const ArrowUp = crear(PhArrowUp);
export const Ban = crear(Prohibit);
export const Beef = crear(Fire); // Parrilleros
export const Bike = crear(Motorcycle); // se usa para "moto"
export const Building2 = crear(Buildings);
export const CalendarDays = crear(CalendarDots);
export const Car = crear(CarProfile);
export const CarFront = crear(PhCar);
export const Check = crear(PhCheck);
export const ChevronLeft = crear(CaretLeft);
export const ChevronRight = crear(CaretRight);
export const CircleDollarSign = crear(CurrencyCircleDollar);
export const CircleHelp = crear(Question);
export const Clock = crear(PhClock);
export const Code2 = crear(Code);
export const Database = crear(PhDatabase);
export const DoorOpen = crear(PhDoorOpen);
export const Download = crear(DownloadSimple);
export const Hash = crear(PhHash);
export const History = crear(ClockCounterClockwise);
export const Home = crear(House);
export const KeyRound = crear(Key);
export const LayoutGrid = crear(SquaresFour);
export const Loader2 = crear(CircleNotch);
export const Lock = crear(PhLock);
export const LogIn = crear(SignIn);
export const LogOut = crear(SignOut);
export const Mail = crear(EnvelopeSimple);
export const MapPin = crear(PhMapPin);
export const MessageCircle = crear(ChatCircle);
export const MessagesSquare = crear(ChatsCircle);
export const Moon = crear(PhMoon);
export const MoreHorizontal = crear(DotsThree);
export const Pencil = crear(PencilSimple);
export const Phone = crear(PhPhone);
export const Plus = crear(PhPlus);
export const Receipt = crear(PhReceipt);
export const Repeat = crear(PhRepeat);
export const Search = crear(MagnifyingGlass);
export const Settings = crear(GearSix);
export const ShieldAlert = crear(ShieldWarning);
export const StickyNote = crear(Note);
export const Sun = crear(PhSun);
export const Tag = crear(PhTag);
export const Trash2 = crear(Trash);
export const User = crear(PhUser);
export const UserRound = crear(UserCircle);
export const Users = crear(PhUsers);
export const Wallet = crear(PhWallet);
export const Wrench = crear(PhWrench);
export const X = crear(PhX);
export const Zap = crear(Lightning);
