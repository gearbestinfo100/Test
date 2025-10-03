import React from 'react';
import { Memory } from '../types';
import CloseIcon from './icons/CloseIcon';
import TrashIcon from './icons/TrashIcon';

interface MemoriesDashboardProps {
    memories: Memory[];
    onClose: () => void;
    onDelete: (memoryId: string) => void;
}

const MemoriesDashboard: React.FC<MemoriesDashboardProps> = ({ memories, onClose, onDelete }) => {
    return (
        <div 
            className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-labelledby="memories-title"
        >
            <div 
                className="bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col max-h-[80vh]"
                onClick={(e) => e.stopPropagation()} // Prevent closing when clicking inside
            >
                <header className="flex items-center justify-between p-4 border-b">
                    <h2 id="memories-title" className="text-xl font-bold text-slate-800">Aura's Memories</h2>
                    <button
                        onClick={onClose}
                        className="p-2 text-slate-500 rounded-full hover:bg-slate-100 hover:text-slate-700 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                        aria-label="Close memories dashboard"
                    >
                        <CloseIcon />
                    </button>
                </header>

                <div className="flex-grow overflow-y-auto p-6">
                    {memories.length > 0 ? (
                        <ul className="space-y-3">
                            {memories.map((memory) => (
                                <li key={memory.id} className="flex items-start justify-between gap-3 p-3 bg-slate-50 rounded-lg">
                                    <p className="text-slate-700 flex-grow">{memory.content}</p>
                                    <button
                                        onClick={() => onDelete(memory.id)}
                                        className="flex-shrink-0 p-2 text-slate-400 rounded-full hover:bg-red-100 hover:text-red-600 transition-colors"
                                        aria-label={`Delete memory: ${memory.content}`}
                                    >
                                        <TrashIcon />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className="text-center py-12">
                            <p className="text-slate-500">Aura hasn't stored any memories yet.</p>
                            <p className="text-sm text-slate-400 mt-1">Chat more to build a connection!</p>
                        </div>
                    )}
                </div>

                <footer className="p-4 text-xs text-slate-400 bg-slate-50 rounded-b-2xl border-t">
                    These memories are stored in a private file on your Google Drive. Only you and Aura can access them.
                </footer>
            </div>
        </div>
    );
};

export default MemoriesDashboard;
