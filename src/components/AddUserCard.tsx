import { Plus } from "../lib/iconos";

interface AddUserCardProps {
  onClick: () => void;
}

export default function AddUserCard({ onClick }: AddUserCardProps) {
  return (
    <button
      onClick={onClick}
      className="group flex h-52 w-44 flex-col items-center justify-center gap-4 rounded-3xl border border-dashed border-line-strong px-4 text-center transition-[transform,border-color,background-color,box-shadow] duration-200 ease-out will-change-transform hover:-translate-y-1 hover:border-muted hover:bg-surface hover:shadow-soft"
    >
      <div className="flex h-[72px] w-[72px] items-center justify-center rounded-full border border-line text-muted transition-colors duration-200 group-hover:border-line-strong group-hover:text-fg">
        <Plus size={26} strokeWidth={1.5} />
      </div>

      <span className="text-[15px] font-medium leading-tight tracking-tight text-muted transition-colors duration-200 group-hover:text-fg">
        Agregar usuario
      </span>
    </button>
  );
}
