import React, { useState } from 'react';
import { X } from 'lucide-react';

export function NewChatModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string, phone: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await onCreate(name.trim(), phone.trim());
      setName('');
      setPhone('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="New chat"
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm bg-white dark:bg-[#202c33] rounded-xl shadow-xl overflow-hidden border border-[#e9edef] dark:border-[#2a3942]">
        <div className="px-5 py-4 bg-[#008069] text-white flex items-center justify-between">
          <h3 className="font-semibold text-[16px]">New Chat</h3>
          <button type="button" onClick={onClose} aria-label="Close modal">
            <X size={19} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-[13px] font-medium text-[#54656f] dark:text-[#aebac1] mb-1">
              Contact Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Tanvir Hasan"
              className="w-full px-3 py-2 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#111b21] text-[#111b21] dark:text-[#e9edef] text-[14px] outline-none focus:border-[#00a884]"
            />
          </div>
          <div>
            <label className="block text-[13px] font-medium text-[#54656f] dark:text-[#aebac1] mb-1">
              Phone Number (optional)
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+880 1700-123456"
              className="w-full px-3 py-2 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#111b21] text-[#111b21] dark:text-[#e9edef] text-[14px] outline-none focus:border-[#00a884]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-[13.5px] font-medium text-[#54656f] dark:text-[#aebac1] hover:bg-black/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="px-5 py-2 rounded-full bg-[#00a884] text-white text-[13.5px] font-medium hover:bg-[#008f6f] disabled:opacity-50"
            >
              {submitting ? 'Creating...' : 'Start Chat'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function NewStatusModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (text: string, color: string) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const [color, setColor] = useState('#008069');
  const colors = ['#008069', '#5c6bc0', '#0288d1', '#6a1b9a', '#2e7d32'];

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create status update"
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
    >
      <div
        style={{ backgroundColor: color }}
        className="w-full max-w-sm rounded-2xl shadow-2xl p-6 text-white space-y-5"
      >
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[15px]">My Status</span>
          <button type="button" onClick={onClose} aria-label="Close status editor">
            <X size={20} />
          </button>
        </div>

        <textarea
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a status..."
          className="w-full bg-transparent text-center text-[20px] font-medium placeholder:text-white/60 outline-none resize-none"
        />

        <div className="flex items-center justify-between pt-2">
          <div className="flex items-center gap-2">
            {colors.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                style={{ backgroundColor: c }}
                className={`w-6 h-6 rounded-full border-2 ${
                  color === c ? 'border-white scale-110' : 'border-white/40'
                }`}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>
          <button
            type="button"
            disabled={!text.trim()}
            onClick={async () => {
              await onCreate(text.trim(), color);
              setText('');
              onClose();
            }}
            className="px-4 py-1.5 rounded-full bg-white text-[#111b21] text-[13.5px] font-semibold disabled:opacity-50"
          >
            Post
          </button>
        </div>
      </div>
    </div>
  );
}
