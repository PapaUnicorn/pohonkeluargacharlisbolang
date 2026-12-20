interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  danger = false,
  loading = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1F1B18]/50 backdrop-blur-[2px] p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="bg-white border border-[#E0D8CC] rounded-xl w-full max-w-sm p-6 shadow-[0_20px_50px_rgba(31,27,24,0.22)] animate-panel-enter">
        <h3 id="confirm-dialog-title" className="font-serif text-lg font-semibold text-[#1F1B18]">
          {title}
        </h3>
        <p className="text-sm text-[#5C5349] leading-relaxed mt-2">
          {description}
        </p>
        <div className="flex items-center justify-end gap-2.5 mt-6">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="px-4 py-2 rounded-lg border border-[#D4CBBF] bg-white text-sm font-medium text-[#1F1B18] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors cursor-pointer disabled:opacity-60 ${
              danger ? 'bg-[#8F2D1E] hover:bg-[#732317]' : 'bg-[#1B4D3E] hover:bg-[#143B30]'
            }`}
          >
            {loading ? 'Memproses...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
