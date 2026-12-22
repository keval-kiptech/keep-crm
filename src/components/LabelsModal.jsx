import React, { useState } from 'react';
import { X, Plus, Trash2, Check, Tag } from 'lucide-react';
import { api } from '../api';
import { TAG_PALETTE } from '../utils';

export default function LabelsModal({ open, tags, isAdmin, onClose, onChanged, onToast }) {
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(TAG_PALETTE[3]);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');

  if (!open) return null;

  async function handleCreate(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      await api.createTag({ name: newName.trim(), color: newColor });
      setNewName('');
      onChanged();
      onToast({ type: 'success', message: 'Label created.' });
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  async function handleUpdate(id) {
    if (!editName.trim()) return;
    try {
      await api.updateTag(id, { name: editName.trim(), color: editColor });
      setEditingId(null);
      onChanged();
      onToast({ type: 'success', message: 'Label updated.' });
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  async function handleDelete(id, name) {
    try {
      await api.deleteTag(id);
      onChanged();
      onToast({ type: 'success', message: `Deleted label "${name}".` });
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[1px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in w-full max-w-md bg-white rounded-3xl border border-[#E0E2E6] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#ECEEF0] flex items-center justify-between">
          <h3 className="font-display font-bold text-base text-[#202124] flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#E37400]" />
            Edit labels
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-[#F1F3F4] cursor-pointer">
            <X className="w-4 h-4 text-[#5F6368]" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="p-4 border-b border-[#ECEEF0] bg-[#FAFAFA] space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Create new label..."
              className="flex-1 px-3 py-2 rounded-xl border border-[#DADCE0] bg-white text-sm focus:outline-none focus:border-[#1A73E8]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#202124] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            {TAG_PALETTE.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setNewColor(hex)}
                className={`w-5 h-5 rounded-full cursor-pointer transition ${
                  newColor === hex ? 'ring-2 ring-offset-1 ring-[#202124]' : 'hover:scale-110'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </form>

        <div className="max-h-72 overflow-y-auto divide-y divide-[#F1F3F4] px-2">
          {tags.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#5F6368]">No labels yet. Create your first tag above.</p>
          ) : (
            tags.map((t) => {
              const isEditing = editingId === t.id;
              return (
                <div key={t.id} className="py-2.5 px-2 flex items-center gap-2">
                  {isEditing ? (
                    <>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="flex-1 px-2.5 py-1 rounded-lg border border-[#1A73E8] text-xs focus:outline-none"
                      />
                      <div className="flex gap-1">
                        {TAG_PALETTE.slice(0, 5).map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setEditColor(hex)}
                            className={`w-4 h-4 rounded-full cursor-pointer ${
                              editColor === hex ? 'ring-2 ring-[#202124]' : ''
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <button
                        onClick={() => handleUpdate(t.id)}
                        className="p-1.5 rounded-lg bg-[#E6F4EA] text-[#137333] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(t.id);
                          setEditName(t.name);
                          setEditColor(t.color);
                        }}
                        className="flex-1 text-left text-sm font-medium text-[#202124] hover:underline truncate cursor-pointer"
                      >
                        {t.name}
                      </button>
                      <span className="text-[11px] text-[#5F6368] px-1.5">{t.lead_count}</span>
                      {isAdmin && (
                        <button
                          onClick={() => handleDelete(t.id, t.name)}
                          className="p-1.5 rounded-lg text-[#5F6368] hover:bg-[#FCE8E6] hover:text-[#C5221F] cursor-pointer"
                          title="Delete label (Admin only)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#ECEEF0] flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#F1F3F4] hover:bg-[#E8EAED] text-[#202124] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
